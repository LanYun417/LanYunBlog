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
  if (!/^https?:\/\//i.test(url)) throw createError({ statusCode: 400, statusMessage: '链接必须以 http(s):// 开头' });

  const result = useDb()
    .prepare('INSERT INTO links (name, url, avatar, description, sort, visible) VALUES (?, ?, ?, ?, ?, ?)')
    .run(name, url, toStr(body.avatar), toStr(body.description), toInt(body.sort), body.visible === false ? 0 : 1);

  return listLinks({ includeHidden: true }).find((item) => item.id === Number(result.lastInsertRowid));
});
