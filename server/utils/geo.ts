import { join } from 'node:path';
import { IPv4, IPv6, loadContentFromFile, newWithBuffer, type Searcher } from 'ip2region.js';

/**
 * ip2region 查询器：使用官方 JS 绑定 ip2region.js 3.x。
 *
 * 相比原先的 ip2region 4.x（Node 原生绑定，需平台编译产物）：
 * - 纯 JS 实现，无原生模块，跨平台/容器部署不用再关心 node-gyp
 * - 同时支持 IPv4 与 IPv6 两套库
 * - 用 newWithBuffer 把 xdb 全量载入内存，查询零 IO，长驻进程下最快
 *
 * 数据文件放在 data/geo/（随仓库外的部署目录走，不打包进产物）。
 */

const GEO_DIR = () => join(useDataDir(), 'geo');

interface GeoHolder {
  v4: Searcher | null;
  v6: Searcher | null;
  ready: Promise<void> | null;
}

const GEO_KEY = Symbol.for('lyblog.ip2region.js');

const holder: GeoHolder = ((globalThis as Record<symbol, unknown>)[GEO_KEY] as GeoHolder) ?? {
  v4: null,
  v6: null,
  ready: null,
};
(globalThis as Record<symbol, unknown>)[GEO_KEY] = holder;

/** 懒加载：首次查询时才把 xdb 读进内存（v4+v6 约 48MB） */
async function ensureSearchers(): Promise<void> {
  if (holder.v4) return;
  if (holder.ready) return holder.ready;

  holder.ready = (async () => {
    try {
      const v4Path = join(GEO_DIR(), 'ip2region_v4.xdb');
      holder.v4 = newWithBuffer(IPv4, loadContentFromFile(v4Path));
      // IPv6 库缺失不影响主流程，IPv4 已覆盖绝大多数访客
      try {
        holder.v6 = newWithBuffer(IPv6, loadContentFromFile(join(GEO_DIR(), 'ip2region_v6.xdb')));
      } catch {
        holder.v6 = null;
      }
    } catch (error) {
      console.error('[ip2region] 归属地库加载失败，公网 IP 将显示为未知:', error);
      holder.v4 = null;
    }
  })();

  return holder.ready;
}

/** 库返回 '中国|江苏省|南京市|0|CN'，转成「中国 江苏省 南京市」+ 运营商 */
function parseRegion(region: string): { location: string; isp: string } {
  const [country = '', province = '', city = '', isp = ''] = region.split('|');
  const clean = (value: string): string => (value === '0' ? '' : value);
  const parts = [...new Set([clean(country), clean(province), clean(city)].filter(Boolean))];
  return {
    location: parts.length ? parts.join(' ') : '未知',
    isp: clean(isp),
  };
}

/** 查询单个 IP；查询器不可用时返回 null */
async function queryIp(ip: string): Promise<{ location: string; isp: string } | null> {
  await ensureSearchers();
  if (!holder.v4) return null;

  try {
    const searcher = ip.includes(':') ? (holder.v6 ?? null) : holder.v4;
    if (!searcher) return null;
    const region = await searcher.search(ip);
    if (!region || region === '' || region === '0') return null;
    return parseRegion(region);
  } catch {
    return null;
  }
}

/* ---------------- 对外 API ---------------- */

export interface GeoInfo {
  location: string;
  isp: string;
}

/** 归属地 LRU 缓存：访客 IP 集中度高，命中率可观 */
const CACHE_MAX = 3000;
const cache = new Map<string, GeoInfo>();

export function isPrivateIp(ip: string): boolean {
  if (!ip || ip === 'unknown') return true;
  const normalized = ip.replace(/^::ffff:/i, '');
  return (
    /^127\./.test(normalized) ||
    /^10\./.test(normalized) ||
    /^192\.168\./.test(normalized) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(normalized) ||
    /^169\.254\./.test(normalized) ||
    normalized === '::1' ||
    /^fc00:/i.test(normalized) ||
    /^fe80:/i.test(normalized)
  );
}

/** 查询 IP 归属地；内网与查不到的地址返回空归属地 */
export async function lookupLocation(ip: string): Promise<GeoInfo> {
  if (isPrivateIp(ip)) return { location: '内网地址', isp: '' };

  const cached = cache.get(ip);
  if (cached) {
    // 命中后移到队尾，维持 LRU 顺序
    cache.delete(ip);
    cache.set(ip, cached);
    return cached;
  }

  const result = await queryIp(ip);
  const geo: GeoInfo = result ?? { location: '未知', isp: '' };

  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(ip, geo);
  return geo;
}

/** 预热：进程启动时先加载，避免首个公网请求等待读盘 */
export async function warmupGeo(): Promise<void> {
  await ensureSearchers();
}

/** 数据文件是否就绪（供健康检查/日志用） */
export function geoReady(): boolean {
  return holder.v4 !== null;
}

/** 仅用于测试与诊断：读取原始 region 字符串 */
export async function rawRegion(ip: string): Promise<string | null> {
  await ensureSearchers();
  if (!holder.v4) return null;
  try {
    const searcher = ip.includes(':') ? holder.v6 : holder.v4;
    return searcher ? await searcher.search(ip) : null;
  } catch {
    return null;
  }
}

/** 兜底：确保 data/geo 目录存在时可读到文件，否则提示缺失 */
export function geoDataPath(): string {
  return GEO_DIR();
}
