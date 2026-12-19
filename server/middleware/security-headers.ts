import type { H3Event } from 'h3';

/**
 * 基础安全响应头（全站）。
 * 不启用严格 CSP：站点使用 Element Plus / Tailwind 的内联样式与
 * 设置项里的自定义全局 JS/CSS，严格 CSP 会直接破站；其余头均为零风险加固。
 */

/** 判断请求是否走了 HTTPS（直连 TLS 或可信代理转发） */
function isHttps(event: H3Event): boolean {
  const trustProxy: unknown = useRuntimeConfig(event).trustProxy;
  // 运行时环境变量覆盖是字符串："false" 也是 truthy，必须显式判断 true / 'true'
  if (trustProxy === true || trustProxy === 'true') {
    if (getHeader(event, 'x-forwarded-proto') === 'https') return true;
  }
  return (event.node.req.socket as { encrypted?: boolean }).encrypted === true;
}

export default defineEventHandler((event) => {
  // 禁止浏览器猜测 MIME（防「上传 .txt 被当 HTML 执行」类攻击）
  setHeader(event, 'X-Content-Type-Options', 'nosniff');
  // 禁止被第三方站点 iframe 嵌套（防点击劫持）
  setHeader(event, 'X-Frame-Options', 'SAMEORIGIN');
  // 跨站跳转不泄露完整路径
  setHeader(event, 'Referrer-Policy', 'strict-origin-when-cross-origin');
  // 关闭不需要的浏览器能力
  setHeader(event, 'Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  // 隔离跨源窗口引用
  setHeader(event, 'Cross-Origin-Opener-Policy', 'same-origin');
  // HTTPS 部署时强制后续访问走 TLS（含子域），本地 http 不加以免破坏开发
  if (isHttps(event)) {
    setHeader(event, 'Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
});
