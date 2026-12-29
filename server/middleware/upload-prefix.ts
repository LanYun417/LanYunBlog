/**
 * 自定义静态资源前缀的入口。
 *
 * 物理文件始终在 data/uploads，读取逻辑固定为 serveUpload（含沙箱 CSP 与下载侧防护）；
 * 当后台把前缀改成如 media 时，/media/xxx 直接由本中间件输出文件，
 * 旧 /uploads/xxx 仍由原路由继续可用。
 *
 * 注意：h3 在中间件执行前已缓存 _reqPath，改 req.url 不会影响路由匹配，
 * 因此这里直接输出响应而不是重写 URL。
 */
export default defineEventHandler((event) => {
  const prefix = getUploadPrefix();
  if (prefix === DEFAULT_UPLOAD_PREFIX) return;

  const raw = event.node.req.url || '';
  const queryIndex = raw.indexOf('?');
  const pathname = queryIndex < 0 ? raw : raw.slice(0, queryIndex);
  const head = `/${prefix}/`;
  if (!pathname.startsWith(head)) return;

  let relative: string;
  try {
    relative = decodeURIComponent(pathname.slice(head.length));
  } catch {
    return notFound('文件不存在');
  }
  return serveUpload(event, relative);
});
