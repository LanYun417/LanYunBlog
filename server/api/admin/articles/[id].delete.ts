export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('文章标识无效', 400);

  const article = getArticleById(id);
  if (!article) throw apiError('文章不存在', 404);

  useDb().prepare('DELETE FROM articles WHERE id = ?').run(id);
  return ok({ ok: true });
});
