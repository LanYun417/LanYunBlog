interface AlbumInput {
  name?: string;
  description?: string;
  cover?: string;
  sort?: number;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '相册标识无效' });

  const body = await readJson<AlbumInput>(event);
  const name = toStr(body.name);
  if (!name) throw createError({ statusCode: 400, statusMessage: '相册名称不能为空' });

  const result = useDb()
    .prepare('UPDATE albums SET name = ?, description = ?, cover = ?, sort = ? WHERE id = ?')
    .run(name, toStr(body.description), toStr(body.cover), toInt(body.sort), id);

  if (result.changes === 0) notFound('相册不存在');
  return listAlbums().find((item) => item.id === id);
});
