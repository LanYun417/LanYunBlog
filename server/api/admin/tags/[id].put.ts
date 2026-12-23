import { autoTagColor } from '#shared/utils/tagColor';

interface TagInput {
  name?: string;
  slug?: string;
  color?: string;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('标签标识无效', 400);

  const body = await readJson<TagInput>(event);
  const name = toStr(body.name);
  if (!name) throw apiError('标签名称不能为空', 400);

  const duplicate = useDb().prepare('SELECT id FROM tags WHERE name = ? AND id <> ?').get(name, id);
  if (duplicate) throw apiError('标签名称已存在', 409);

  const slug = assertSlug(toStr(body.slug) || slugify(name, 'tag'));
  const color = toStr(body.color) || autoTagColor(name);
  const result = useDb()
    .prepare('UPDATE tags SET name = ?, slug = ?, color = ? WHERE id = ?')
    .run(name, slug, color, id);

  if (result.changes === 0) throw apiError('标签不存在', 404);
  return ok(listTags().find((item) => item.id === id));
});
