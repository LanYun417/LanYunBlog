export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '文件标识无效' });

  const row = useDb().prepare('SELECT path FROM files WHERE id = ?').get(id) as { path: string } | undefined;
  if (!row) notFound('文件不存在');

  deleteUpload(row.path);
  useDb().prepare('DELETE FROM files WHERE id = ?').run(id);
  return { ok: true };
});
