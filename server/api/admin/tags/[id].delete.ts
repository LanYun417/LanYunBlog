export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '标签标识无效' });

  const result = useDb().prepare('DELETE FROM tags WHERE id = ?').run(id);
  if (result.changes === 0) notFound('标签不存在');
  return { ok: true };
});
