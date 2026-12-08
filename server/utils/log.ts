import type { H3Event } from 'h3';
import { existsSync } from 'node:fs';

/** 日志类型：请求日志 / 登录日志 / 操作日志 */
export type LogType = 'request' | 'login' | 'operation';

export interface LogRecord {
  type: LogType;
  /** 请求方法，如 GET / POST */
  method: string;
  /** 请求路径（含 query） */
  path: string;
  /** 状态码 */
  status: number;
  /** 耗时（毫秒） */
  duration: number;
  ip: string;
  /** IP 归属地，如「江苏省 南京市」 */
  location: string;
  /** 运营商 */
  isp: string;
  /** User-Agent */
  ua: string;
  /** 操作人标识（登录用户或管理员） */
  actor: string;
  /** 动作描述，如「登录成功」「创建文章」 */
  action: string;
  /** 附加详情 */
  detail: string;
  /** 响应体大小 */
  size: number;
}

/** 内网与保留地址不做归属地查询，直接标记 */
const PRIVATE_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

export function isPrivateIp(ip: string): boolean {
  if (!ip || ip === 'unknown') return true;
  const normalized = ip.replace(/^::ffff:/i, '');
  return PRIVATE_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * 取真实客户端 IP。
 * 默认只信任 TCP 连接地址——X-Forwarded-For 可被客户端任意伪造，
 * 直接拿来限流/记日志会被绕过。仅当部署在可信反向代理之后
 * （设置 NUXT_TRUST_PROXY=true）时才采用代理头。
 */
export function getClientIp(event: H3Event): string {
  const config = useRuntimeConfig();
  if (config.trustProxy) {
    const forwarded = getHeader(event, 'x-forwarded-for');
    const first = forwarded?.split(',')[0]?.trim();
    if (first) return first;
    const real = getHeader(event, 'x-real-ip');
    if (real) return real.trim();
  }
  return (event.node.req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
}

const IP2REGION_KEY = Symbol.for('lyblog.ip2region');

interface Ip2Holder {
  lookup: ((ip: string) => { extensions?: { region?: string } } | null) | null;
  ready: Promise<void> | null;
}

const holder: Ip2Holder = ((globalThis as Record<symbol, unknown>)[IP2REGION_KEY] as Ip2Holder) ?? {
  lookup: null,
  ready: null,
};
(globalThis as Record<symbol, unknown>)[IP2REGION_KEY] = holder;

/**
 * 懒加载 ip2region 查询器。库自带 xdb 数据文件，无需额外下载；
 * 开发态热更新会反复重建模块，因此挂在 globalThis 上复用连接。
 */
async function ensureIp2Region(): Promise<void> {
  if (holder.lookup) return;
  if (!holder.ready) {
    holder.ready = (async () => {
      try {
        const { IP2Region } = await import('ip2region/node');
        const { createRequire } = await import('node:module');
        const { dirname, join } = await import('node:path');
        const require = createRequire(import.meta.url);
        // 包的 exports 未开放 ./data/* 子路径，require.resolve 会抛
        // ERR_PACKAGE_PATH_NOT_EXPORTED；借 ./package.json 子路径定位包目录再拼数据文件
        const pkgDir = dirname(require.resolve('ip2region/package.json'));
        const v4Path = join(pkgDir, 'data', 'ip2region_v4.xdb');
        if (!existsSync(v4Path)) throw new Error(`ip2region 数据文件不存在: ${v4Path}`);
        const client = await IP2Region.open({
          databases: { 4: { path: v4Path, format: 'xdb' } },
        });
        holder.lookup = (ip: string) => client.lookup(ip);
      } catch (error) {
        // 归属地查询失败不影响日志记录本身，但要留痕，避免「静默无归属地」
        console.error('[ip2region] 归属地查询器初始化失败，公网 IP 将显示为未知:', error);
        holder.lookup = () => null;
      }
    })();
  }
  await holder.ready;
}

export interface GeoInfo {
  location: string;
  isp: string;
}

/** 归属地 LRU 缓存：博客访客 IP 集中度高，命中率可观，省去重复的 xdb 查询与字符串处理 */
const GEO_CACHE_MAX = 3000;
const geoCache = new Map<string, GeoInfo>();

/** 查询 IP 归属地；内网与查不到的地址返回空归属地 */
export async function lookupLocation(ip: string): Promise<GeoInfo> {
  if (isPrivateIp(ip)) return { location: '内网地址', isp: '' };

  const cached = geoCache.get(ip);
  if (cached) {
    // 命中后移到队尾，维持 LRU 顺序
    geoCache.delete(ip);
    geoCache.set(ip, cached);
    return cached;
  }

  await ensureIp2Region();
  const result = holder.lookup?.(ip);
  const region = result?.extensions?.region;

  let geo: GeoInfo;
  if (!region) {
    geo = { location: '未知', isp: '' };
  } else {
    // xdb region 格式：国家|省份|城市|运营商|国家码
    const [country = '', province = '', city = '', isp = ''] = region.split('|');
    const parts = [country, province, city].filter(Boolean);
    const unique = [...new Set(parts)];
    geo = {
      location: unique.length ? unique.join(' ') : '未知',
      isp: isp && isp !== '0' ? isp : '',
    };
  }

  if (geoCache.size >= GEO_CACHE_MAX) {
    const oldest = geoCache.keys().next().value;
    if (oldest !== undefined) geoCache.delete(oldest);
  }
  geoCache.set(ip, geo);
  return geo;
}
