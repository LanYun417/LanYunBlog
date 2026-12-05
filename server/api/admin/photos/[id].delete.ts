export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '照片标识无效' });

  const result = useDb().prepare('DELETE FROM photos WHERE id = ?').run(id);
  if (result.changes === 0) notFound('照片不存在');
  return { ok: true };
});
