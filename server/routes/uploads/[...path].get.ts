export default defineEventHandler((event) => {
  const relative = getRouterParam(event, 'path') || '';
  const absolute = resolveUploadPath(relative);
  if (!absolute) notFound('文件不存在');

  setHeader(event, 'Content-Type', mimeOf(absolute));
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable');
  return sendStream(event, openUpload(absolute));
});
