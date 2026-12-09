export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug');
  if (!slug) throw apiError('缺少文章标识', 400);

  const article = getArticleBySlug(slug);
  if (!article) throw apiError('文章不存在或已被删除', 404);

  incrementViews(article.id);
  return ok({
    article: { ...article, views: article.views + 1 },
    ...getAdjacentArticles(article),
  });
});
