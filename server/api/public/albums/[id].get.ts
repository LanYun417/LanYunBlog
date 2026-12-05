export default defineEventHandler((event) => {
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '相册标识无效' });

  const result = getAlbum(id);
  if (!result) notFound('相册不存在');
  return result;
});
