/** 后台 AI 对话：会话列表 */
export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok(listConversations());
});
