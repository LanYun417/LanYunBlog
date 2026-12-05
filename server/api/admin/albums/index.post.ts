interface AlbumInput {
  name?: string;
  description?: string;
  cover?: string;
  sort?: number;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readJson<AlbumInput>(event);
  const name = toStr(body.name);
  if (!name) throw createError({ statusCode: 400, statusMessage: '相册名称不能为空' });

  const result = useDb()
    .prepare('INSERT INTO albums (name, description, cover, sort) VALUES (?, ?, ?, ?)')
    .run(name, toStr(body.description), toStr(body.cover), toInt(body.sort));

  return listAlbums().find((item) => item.id === Number(result.lastInsertRowid));
});
