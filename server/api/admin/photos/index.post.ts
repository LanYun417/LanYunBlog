interface PhotoInput {
  albumId?: number;
  url?: string;
  name?: string;
  description?: string;
  sort?: number;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readJson<PhotoInput>(event);

  // 单相册模式：前端不再传 albumId，统一归入默认相册
  const requested = Number(body.albumId);
  const albumId = Number.isFinite(requested) && requested > 0 ? requested : defaultAlbumId();
  const url = toStr(body.url);
  if (!url) throw createError({ statusCode: 400, statusMessage: '图片地址不能为空' });
  assertLength(url, 300, '图片地址');
  const photoName = toStr(body.name);
  assertLength(photoName, 60, '照片名称');
  const photoDesc = toStr(body.description);
  assertLength(photoDesc, 200, '照片描述');

  const album = getAlbum(albumId);
  if (!album) notFound('相册不存在');

  const result = useDb()
    .prepare('INSERT INTO photos (album_id, url, name, description, sort) VALUES (?, ?, ?, ?, ?)')
    .run(albumId, url, photoName, photoDesc, toInt(body.sort));

  // 相册封面为空时，用第一张照片兜底，避免前台出现空图位
  const db = useDb();
  const current = db.prepare('SELECT cover FROM albums WHERE id = ?').get(albumId) as { cover: string };
  if (!current.cover) db.prepare('UPDATE albums SET cover = ? WHERE id = ?').run(url, albumId);

  return { id: Number(result.lastInsertRowid), albumId, url };
});
