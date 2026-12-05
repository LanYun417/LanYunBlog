export default defineEventHandler((event) => {
  const slug = getRouterParam(event, 'slug');
  if (!slug) throw createError({ statusCode: 400, statusMessage: '缺少文章标识' });

  const article = getArticleBySlug(slug);
  if (!article) notFound('文章不存在或已被删除');

  incrementViews(article.id);
  return {
    article: { ...article, views: article.views + 1 },
    ...getAdjacentArticles(article),
  };
});
