export default defineEventHandler((event) => {
  const relative = getRouterParam(event, 'path') || '';
  const absolute = resolveUploadPath(relative);
  if (!absolute) notFound('文件不存在');

  const mime = mimeOf(absolute);
  setHeader(event, 'Content-Type', mime);
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable');
  // SVG 可内嵌 <script>：直接访问 URL 时会在同源执行（存储型 XSS）。
  // 作为 <img> 引用不受影响，这里用沙箱 CSP 禁止脚本与外部资源。
  if (mime === 'image/svg+xml') {
    setHeader(event, 'Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
  }
  return sendStream(event, openUpload(absolute));
});
