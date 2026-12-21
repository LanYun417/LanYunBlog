/**
 * 清空全部日志（后台「日志管理 → 清空日志」调用）。
 * 需用户输入确认文本，前端校验 + 后端二次校对一致后才执行。
 * 只清 request_logs / login_logs / operation_logs 三张表，
 * 不触碰 visitor_locations（访客归属地独立保留）。
 */
import { CLEAR_LOGS_CONFIRM } from '#shared/types/logActions';

export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const { confirm } = await readJson<{ confirm?: unknown }>(event);
  if (typeof confirm !== 'string' || confirm.trim() !== CLEAR_LOGS_CONFIRM) {
    throw apiError(`确认文本不正确，请输入「${CLEAR_LOGS_CONFIRM}」`, 400);
  }

  const db = useDb();
  const tables = ['request_logs', 'login_logs', 'operation_logs'] as const;
  const removed: Record<string, number> = {};
  db.exec('BEGIN');
  try {
    for (const table of tables) {
      removed[table] = Number(db.prepare(`DELETE FROM ${table}`).run().changes ?? 0);
    }
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw error;
  }

  return ok({ removed, total: Object.values(removed).reduce((sum, n) => sum + n, 0) }, '日志已清空');
});
