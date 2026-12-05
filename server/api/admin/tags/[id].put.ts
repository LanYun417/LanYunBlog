interface TagInput {
  name?: string;
  slug?: string;
  color?: string;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '标签标识无效' });

  const body = await readJson<TagInput>(event);
  const name = toStr(body.name);
  if (!name) throw createError({ statusCode: 400, statusMessage: '标签名称不能为空' });

  const duplicate = useDb().prepare('SELECT id FROM tags WHERE name = ? AND id <> ?').get(name, id);
  if (duplicate) throw createError({ statusCode: 409, statusMessage: '标签名称已存在' });

  const slug = assertSlug(toStr(body.slug) || slugify(name, 'tag'));
  const result = useDb()
    .prepare('UPDATE tags SET name = ?, slug = ?, color = ? WHERE id = ?')
    .run(name, slug, toStr(body.color), id);

  if (result.changes === 0) notFound('标签不存在');
  return listTags().find((item) => item.id === id);
});
