export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug');
  if (!slug) throw apiError('缺少文章标识', 400);

  const article = getArticleBySlug(slug);
  if (!article) throw apiError('文章不存在或已被删除', 404);

  const counted = incrementViews(article.id, event);
  return ok({
    article: { ...article, views: article.views + (counted ? 1 : 0) },
    ...getAdjacentArticles(article),
  });
});
