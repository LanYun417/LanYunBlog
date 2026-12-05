export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '相册标识无效' });

  const db = useDb();
  const photos = db.prepare('SELECT path FROM files WHERE url IN (SELECT url FROM photos WHERE album_id = ?)').all(id);

  const result = db.prepare('DELETE FROM albums WHERE id = ?').run(id);
  if (result.changes === 0) notFound('相册不存在');

  // 相册删除后，照片记录随外键级联清除；物理文件保留，交由文件管理页统一清理
  return { ok: true, photos: photos.length };
});
