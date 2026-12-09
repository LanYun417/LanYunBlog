export default defineEventHandler((event) => {
  requireAdmin(event);
  const query = getQuery(event);
  return ok(
    listArticles({
      page: Number(query.page) || 1,
      pageSize: Number(query.pageSize) || 10,
      q: toStr(query.q) || undefined,
      categoryId: query.categoryId ? Number(query.categoryId) : undefined,
      status: query.status === 'draft' ? 'draft' : query.status === 'published' ? 'published' : undefined,
      includeDraft: true,
    }),
  );
});
