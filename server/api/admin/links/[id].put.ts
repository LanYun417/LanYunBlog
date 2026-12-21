interface LinkInput {
  name?: string;
  url?: string;
  avatar?: string;
  description?: string;
  email?: string;
  sort?: number;
  visible?: boolean;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('友链标识无效', 400);

  const body = await readJson<LinkInput>(event);
  const name = toStr(body.name);
  const url = toStr(body.url);
  if (!name || !url) throw apiError('站点名称与链接必填', 400);
  assertLength(name, 40, '站点名称');
  assertLength(url, 300, '站点链接');
  const avatar = toStr(body.avatar);
  assertLength(avatar, 300, '头像地址');
  const description = toStr(body.description);
  assertLength(description, 120, '站点描述');
  const email = toStr(body.email);
  assertLength(email, 120, '联系邮箱');

  const result = useDb()
    .prepare(
      'UPDATE links SET name = ?, url = ?, avatar = ?, description = ?, email = ?, sort = ?, visible = ? WHERE id = ?',
    )
    .run(name, url, avatar, description, email, toInt(body.sort), body.visible === false ? 0 : 1, id);

  if (result.changes === 0) throw apiError('友链不存在', 404);
  return ok(listLinks({ includeHidden: true }).find((item) => item.id === id));
});
