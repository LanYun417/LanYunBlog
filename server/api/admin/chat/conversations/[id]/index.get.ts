/** 后台 AI 对话：单个会话详情 + 全部消息 */
export default defineEventHandler((event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isInteger(id) || id <= 0) apiError('对话 ID 无效', 400);
  const conversation = getConversation(id);
  if (!conversation) notFound('对话不存在或已被删除');
  return ok({ conversation, messages: listMessages(id) });
});
