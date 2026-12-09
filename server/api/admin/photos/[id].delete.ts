export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('照片标识无效', 400);

  const result = useDb().prepare('DELETE FROM photos WHERE id = ?').run(id);
  if (result.changes === 0) throw apiError('照片不存在', 404);
  return ok({ ok: true });
});
