export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('文章标识无效', 400);
  return ok(upsertArticle(event, id));
});
