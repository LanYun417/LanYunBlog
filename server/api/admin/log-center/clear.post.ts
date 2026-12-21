/**
 * 手动清理日志（后台「日志管理 → 清理」调用）：按天数删除早于 N 天的日志。
 * 自动保留策略（每表按条数封顶）由日志维护定时器执行，与这里的手动清理互补。
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const { type, days } = await readJson<{ type?: string; days?: number }>(event);
  const db = useDb();

  const defaultKeep = 7;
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
