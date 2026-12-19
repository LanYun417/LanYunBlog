/** 更新 AI 配置（API Key 只写不读） */
interface AiSettingsInput {
  apiKey?: unknown;
  model?: unknown;
  baseUrl?: unknown;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readBody<AiSettingsInput>(event);
  try {
    updateAiSettings((body ?? {}) as Record<string, unknown>);
  } catch (error) {
    throw createError({ statusCode: 400, statusMessage: errorMessageOf(error) });
  }
  return ok(publicAiSettings());
});
