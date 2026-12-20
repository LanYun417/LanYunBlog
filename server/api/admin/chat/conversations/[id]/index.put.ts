/** 后台 AI 对话：重命名会话 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isInteger(id) || id <= 0) apiError('对话 ID 无效', 400);
  const body = await readJson<{ title?: unknown }>(event);
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) apiError('名称不能为空', 400);
  assertLength(title, 120, '对话名称');
  if (!renameConversation(id, title)) notFound('对话不存在或已被删除');
  return ok({ ok: true });
});
