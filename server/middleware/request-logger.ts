import { defineEventHandler, getRequestURL } from 'h3';
import { getClientIp } from '../utils/log';
import { writeRequestLog } from '../utils/logWriter';

/** 静态资源与开发期噪音不入库，避免日志表被无关请求淹没 */
const IGNORE_PATTERNS = [
  /^\/_nuxt\//,
  /^\/__nuxt_devtools__\//,
  /^\/api\/_/,
  /^\/favicon\.ico$/,
  /\.(?:css|js|mjs|map|png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?|ttf|eot)$/i,
];

function shouldIgnore(path: string): boolean {
  return IGNORE_PATTERNS.some((pattern) => pattern.test(path));
}

/**
 * HTTP 请求日志：记录方法、路径、状态码、耗时、响应大小与 IP 归属地。
 * 归属地查询是异步的，在响应结束时补写，不阻塞请求。
 */
export default defineEventHandler((event) => {
  if (shouldIgnore(event.path)) return;

  const started = Date.now();
  const ip = getClientIp(event);
  const ua = getHeader(event, 'user-agent') ?? '';
  const method = event.method.toUpperCase();
  const url = getRequestURL(event);
  const path = `${url.pathname}${url.search}`;

  event.node.res.once('finish', () => {
    const status = event.node.res.statusCode;
    const duration = Date.now() - started;
    const size = Number(event.node.res.getHeader('content-length') ?? 0) || 0;

    void import('../utils/log')
      .then(({ lookupLocation }) => lookupLocation(ip))
      .then((geo) => {
        writeRequestLog({
          method,
          path,
          status,
          duration,
          size,
          ua,
          ip,
          location: geo.location,
          isp: geo.isp,
        });
      })
      .catch(() => {
        writeRequestLog({ method, path, status, duration, size, ua, ip, location: '', isp: '' });
      });
  });
});
