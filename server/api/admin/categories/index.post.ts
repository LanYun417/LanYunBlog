interface CategoryInput {
  name?: string;
  slug?: string;
  parentId?: number | null;
  description?: string;
  sort?: number;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readJson<CategoryInput>(event);

  const name = toStr(body.name);
  if (!name) throw createError({ statusCode: 400, statusMessage: '分类名称不能为空' });
  assertLength(name, 60, '分类名称');

  const description = toStr(body.description);
  assertLength(description, 200, '分类描述');
  const slug = assertSlug(toStr(body.slug) || slugify(name, 'category'));
  assertUniqueSlug('categories', slug);

  const parentId = Number.isFinite(Number(body.parentId)) && Number(body.parentId) > 0 ? Number(body.parentId) : null;

  const result = useDb()
    .prepare('INSERT INTO categories (name, slug, parent_id, description, sort) VALUES (?, ?, ?, ?, ?)')
    .run(name, slug, parentId, description, toInt(body.sort));

  return listCategories().find((item) => item.id === Number(result.lastInsertRowid));
});
