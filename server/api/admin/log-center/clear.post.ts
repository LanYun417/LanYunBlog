/**
 * 手动清理日志（后台「日志管理」调用）：
 * - request_logs 按条数封顶（keepDays 传入时仍按天清理，便于管理员按时间清）
 * - login/operation_logs 按天数保留，默认取自动策略的 logRetainDays
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const { type, days } = await readJson<{ type?: string; days?: number }>(event);
  const config = useRuntimeConfig(event);
  const db = useDb();

  const defaultKeep = Number(config.logRetainDays) || 7;
  const keepDays = days ? Math.min(365, Math.max(1, Math.round(days))) : defaultKeep;
  const tables = ['request_logs', 'login_logs', 'operation_logs'];
  const targets = type && tables.includes(type) ? [type] : tables;

  let removed = 0;
  for (const table of targets) {
    const result = db
      .prepare(`DELETE FROM ${table} WHERE created_at < datetime('now', 'localtime', ?)`)
      .run(`-${keepDays} day`);
    removed += Number(result.changes ?? 0);
  }

  return ok({ ok: true, removed, keptDays: keepDays });
});
