export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('相册标识无效', 400);

  const result = getAlbum(id);
  if (!result) throw apiError('相册不存在', 404);
  return ok(result);
});
