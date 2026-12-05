export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '文章标识无效' });

  const article = getArticleById(id);
  if (!article) notFound('文章不存在');

  useDb().prepare('DELETE FROM articles WHERE id = ?').run(id);
  return { ok: true };
});
