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
  assertLength(name, 60, '相册名称');
  const description = toStr(body.description);
  assertLength(description, 200, '相册描述');
  const cover = toStr(body.cover);
  assertLength(cover, 300, '封面地址');

  const result = useDb()
    .prepare('INSERT INTO albums (name, description, cover, sort) VALUES (?, ?, ?, ?)')
    .run(name, description, cover, toInt(body.sort));

  return listAlbums().find((item) => item.id === Number(result.lastInsertRowid));
});
