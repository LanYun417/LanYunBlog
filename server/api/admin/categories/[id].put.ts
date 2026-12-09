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
  if (!Number.isFinite(id)) throw apiError('分类标识无效', 400);

  const body = await readJson<CategoryInput>(event);
  const name = toStr(body.name);
  if (!name) throw apiError('分类名称不能为空', 400);

  const description = toStr(body.description);
  assertLength(description, 200, '分类描述');
  const slug = assertSlug(toStr(body.slug) || slugify(name, 'category'));
  assertUniqueSlug('categories', slug, id);

  const parentId = Number.isFinite(Number(body.parentId)) && Number(body.parentId) > 0 ? Number(body.parentId) : null;
  if (parentId === id) throw apiError('不能把自己设为父分类', 400);

  const result = useDb()
    .prepare('UPDATE categories SET name = ?, slug = ?, parent_id = ?, description = ?, sort = ? WHERE id = ?')
    .run(name, slug, parentId, description, toInt(body.sort), id);

  if (result.changes === 0) throw apiError('分类不存在', 404);
  return ok(listCategories().find((item) => item.id === id));
});
