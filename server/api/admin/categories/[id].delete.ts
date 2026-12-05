export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '分类标识无效' });

  const db = useDb();
  const category = listCategories().find((item) => item.id === id);
  if (!category) notFound('分类不存在');

  const children = db.prepare('SELECT COUNT(*) AS total FROM categories WHERE parent_id = ?').get(id) as {
    total: number;
  };
  if (children.total > 0) {
    throw createError({ statusCode: 409, statusMessage: '该分类下还有子分类，请先删除子分类' });
  }

  const articles = db.prepare('SELECT COUNT(*) AS total FROM articles WHERE category_id = ?').get(id) as {
    total: number;
  };

  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  return { ok: true, detachedArticles: articles.total };
});
