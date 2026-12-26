import { getArchiveDays } from '../../utils/content';

export default defineEventHandler((event) => {
  const query = getQuery(event);
  const month = /^\d{4}-\d{2}$/.test(toStr(query.month)) ? toStr(query.month) : undefined;
  const result = listArticles({
    page: Number(query.page) || 1,
    pageSize: Number(query.pageSize) || 10,
    categorySlug: toStr(query.category) || undefined,
    tagSlug: toStr(query.tag) || undefined,
    q: toStr(query.q) || undefined,
    sort: query.sort === 'views' ? 'views' : undefined,
    month,
    day: toStr(query.day) || undefined,
  });
  return ok(month ? { ...result, days: getArchiveDays(month) } : result);
});
