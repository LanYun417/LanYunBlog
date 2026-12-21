/**
 * 清空访客归属地分布（后台「访客归属地分布」地图区调用）。
 * 需用户输入确认文本，前端校验 + 后端二次校对一致后才执行。
 * 只清 visitor_locations，不影响任何日志表。
 */
import { CLEAR_LOCATIONS_CONFIRM } from '#shared/types/logActions';

export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const { confirm } = await readJson<{ confirm?: unknown }>(event);
  if (typeof confirm !== 'string' || confirm.trim() !== CLEAR_LOCATIONS_CONFIRM) {
    throw apiError(`确认文本不正确，请输入「${CLEAR_LOCATIONS_CONFIRM}」`, 400);
  }

  const db = useDb();
  const removed = Number(db.prepare('DELETE FROM visitor_locations').run().changes ?? 0);
  return ok({ removed }, '访客归属地已清空');
});
