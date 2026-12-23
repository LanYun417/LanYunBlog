import { autoTagColor } from '#shared/utils/tagColor';

interface TagInput {
  name?: string;
  slug?: string;
  color?: string;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readJson<TagInput>(event);
  const name = toStr(body.name);
  if (!name) throw apiError('标签名称不能为空', 400);
  assertLength(name, 40, '标签名称');

  const exists = useDb().prepare('SELECT id FROM tags WHERE name = ?').get(name);
  if (exists) throw apiError('标签名称已存在', 409);

  const slug = assertSlug(toStr(body.slug) || slugify(name, 'tag'));
  const color = toStr(body.color) || autoTagColor(name);
  const result = useDb().prepare('INSERT INTO tags (name, slug, color) VALUES (?, ?, ?)').run(name, slug, color);

  return ok(listTags().find((item) => item.id === Number(result.lastInsertRowid)));
});
