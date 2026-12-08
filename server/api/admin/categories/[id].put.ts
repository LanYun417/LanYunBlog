interface CategoryInput {
  name?: string;
  slug?: string;
  parentId?: number | null;
  description?: string;
  sort?: number;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '分类标识无效' });

  const body = await readJson<CategoryInput>(event);
  const name = toStr(body.name);
  if (!name) throw createError({ statusCode: 400, statusMessage: '分类名称不能为空' });

  const description = toStr(body.description);
  assertLength(description, 200, '分类描述');
  const slug = assertSlug(toStr(body.slug) || slugify(name, 'category'));
  assertUniqueSlug('categories', slug, id);

  const parentId = Number.isFinite(Number(body.parentId)) && Number(body.parentId) > 0 ? Number(body.parentId) : null;
  if (parentId === id) throw createError({ statusCode: 400, statusMessage: '不能把自己设为父分类' });

  const result = useDb()
    .prepare('UPDATE categories SET name = ?, slug = ?, parent_id = ?, description = ?, sort = ? WHERE id = ?')
    .run(name, slug, parentId, description, toInt(body.sort), id);

  if (result.changes === 0) notFound('分类不存在');
  return listCategories().find((item) => item.id === id);
});
