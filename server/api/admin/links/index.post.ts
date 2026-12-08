interface LinkInput {
  name?: string;
  url?: string;
  avatar?: string;
  description?: string;
  sort?: number;
  visible?: boolean;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readJson<LinkInput>(event);

  const name = toStr(body.name);
  const url = toStr(body.url);
  if (!name) throw createError({ statusCode: 400, statusMessage: '站点名称不能为空' });
  assertLength(name, 40, '站点名称');
  if (!/^https?:\/\//i.test(url)) throw createError({ statusCode: 400, statusMessage: '链接必须以 http(s):// 开头' });
  assertLength(url, 300, '站点链接');
  const avatar = toStr(body.avatar);
  assertLength(avatar, 300, '头像地址');
  const description = toStr(body.description);
  assertLength(description, 120, '站点描述');

  const result = useDb()
    .prepare('INSERT INTO links (name, url, avatar, description, sort, visible) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, url, avatar, description, toInt(body.sort), body.visible === false ? 0 : 1);

  return listLinks({ includeHidden: true }).find((item) => item.id === Number(result.lastInsertRowid));
});
