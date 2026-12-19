import type { H3Event } from 'h3';
import { isPrivateIp, lookupLocation } from './geo';

export { isPrivateIp, lookupLocation };
export type { GeoInfo } from './geo';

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
  /** IP 归属地，如「中国 江苏省 南京市」 */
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

/**
 * 取真实客户端 IP。
 * 默认只信任 TCP 连接地址——X-Forwarded-For 可被客户端任意伪造，
 * 直接拿来限流/记日志会被绕过。仅当部署在可信反向代理之后
 * （设置 NUXT_TRUST_PROXY=true）时才采用代理头。
 */
export function getClientIp(event: H3Event): string {
  const config = useRuntimeConfig();
  // 运行时环境变量覆盖是字符串："false" 也是 truthy，必须显式判断 true / 'true'
  const trustProxy: unknown = config.trustProxy;
  if (trustProxy === true || trustProxy === 'true') {
    const forwarded = getHeader(event, 'x-forwarded-for');
    const first = forwarded?.split(',')[0]?.trim();
    if (first) return first;
    const real = getHeader(event, 'x-real-ip');
    if (real) return real.trim();
  }
  return (event.node.req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
}
