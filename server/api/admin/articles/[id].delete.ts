export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('文章标识无效', 400);
  if (!getArticleById(id)) throw apiError('文章不存在', 404);

  const result = deleteArticlesWithAssets([id]);
  return ok({ ok: true, ...result });
});
