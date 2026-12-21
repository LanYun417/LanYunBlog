/** 日志设置：修改每张日志表最多保留的条数（保存后立即按新上限裁剪一次） */
export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readBody<{ maxRows?: unknown }>(event);
  const raw = Number(body?.maxRows);
  if (!Number.isInteger(raw) || raw < LOG_MAX_ROWS_MIN || raw > LOG_MAX_ROWS_MAX) {
    throw apiError(`每张日志表最多保留条数需为 ${LOG_MAX_ROWS_MIN} ~ ${LOG_MAX_ROWS_MAX} 之间的整数`, 400);
  }

  const settings = saveLogSettings({ maxRows: raw });
  const trimmed = trimLogRows(settings.maxRows);
  return ok({ maxRows: settings.maxRows, trimmed });
});
