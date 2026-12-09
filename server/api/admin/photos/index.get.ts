export default defineEventHandler((event) => {
  requireAdmin(event);
  const albumId = Number(getQuery(event).albumId);
  // 单相册模式：不传 albumId 即返回全部照片
  if (Number.isFinite(albumId) && albumId > 0) {
    const result = getAlbum(albumId);
    if (!result) throw apiError('相册不存在', 404);
    return ok(result.photos);
  }
  return ok(listAllPhotos());
});
