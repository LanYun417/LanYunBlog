export default defineEventHandler((event) => {
  requireAdmin(event);
  const albumId = Number(getQuery(event).albumId);
  if (!Number.isFinite(albumId)) throw createError({ statusCode: 400, statusMessage: '缺少相册标识' });

  const result = getAlbum(albumId);
  if (!result) notFound('相册不存在');
  return result.photos;
});
