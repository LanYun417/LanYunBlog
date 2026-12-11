/** AI 配置（脱敏视图，不含 API Key 明文） */
export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok(publicAiSettings());
});
