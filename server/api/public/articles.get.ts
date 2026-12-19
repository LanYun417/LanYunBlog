export default defineEventHandler((event) => {
  const query = getQuery(event);
  return ok(listArticles({
    page: Number(query.page) || 1,
    pageSize: Number(query.pageSize) || 10,
    categorySlug: toStr(query.category) || undefined,
    tagSlug: toStr(query.tag) || undefined,
    q: toStr(query.q) || undefined,
    month: /^\d{4}-\d{2}$/.test(toStr(query.month)) ? toStr(query.month) : undefined,
  }));
});
