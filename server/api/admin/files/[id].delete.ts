export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('文件标识无效', 400);

  const row = useDb().prepare('SELECT path FROM files WHERE id = ?').get(id) as { path: string } | undefined;
  if (!row) throw apiError('文件不存在', 404);

  deleteUpload(row.path);
  useDb().prepare('DELETE FROM files WHERE id = ?').run(id);
  return ok({ ok: true });
});
