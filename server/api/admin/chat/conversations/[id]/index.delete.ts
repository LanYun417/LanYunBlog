/** 后台 AI 对话：删除会话（消息随外键级联删除） */
export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isInteger(id) || id <= 0) apiError('对话 ID 无效', 400);
  if (!deleteConversation(id)) notFound('对话不存在或已被删除');
  return ok({ ok: true });
});
