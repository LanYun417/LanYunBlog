export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const db = useDb();
  const today = new Date().toISOString().slice(0, 10);

  const requestTotal = (db.prepare('SELECT COUNT(*) AS total FROM request_logs').get() as { total: number }).total;
  const loginTotal = (db.prepare('SELECT COUNT(*) AS total FROM login_logs').get() as { total: number }).total;
  const operationTotal = (db.prepare('SELECT COUNT(*) AS total FROM operation_logs').get() as { total: number }).total;

  const todayCount = (
    db.prepare('SELECT COUNT(*) AS total FROM request_logs WHERE created_at >= ?').get(`${today} 00:00:00`) as {
      total: number;
    }
  ).total;

  const errorCount = (
    db.prepare('SELECT COUNT(*) AS total FROM request_logs WHERE status >= 400').get() as { total: number }
  ).total;

  const failedLoginCount = (
    db.prepare('SELECT COUNT(*) AS total FROM login_logs WHERE success = 0').get() as { total: number }
  ).total;

  const uniqueIps = (db.prepare('SELECT COUNT(DISTINCT ip) AS total FROM request_logs').get() as { total: number })
    .total;

  // 近 7 天请求量趋势
  const trend = db
    .prepare(
      `SELECT date(created_at) AS day, COUNT(*) AS count FROM request_logs
       WHERE created_at >= date('now', '-6 days')
       GROUP BY day ORDER BY day ASC`,
    )
    .all() as Array<{ day: string; count: number }>;

  // 访问量 TOP 路径
  const topPaths = db
    .prepare(
      `SELECT path, COUNT(*) AS count FROM request_logs
       GROUP BY path ORDER BY count DESC LIMIT 10`,
    )
    .all() as Array<{ path: string; count: number }>;

  // 访客归属地分布：按 IP 去重（一位访客多次请求只计 1）
  // 排除内网与未知，否则本机访问会挤掉真实地域数据
  const locations = db
    .prepare(
      `SELECT location, COUNT(DISTINCT ip) AS count FROM request_logs
       WHERE location <> '' AND location <> '内网地址' AND location <> '未知'
       GROUP BY location ORDER BY count DESC LIMIT 200`,
    )
    .all() as Array<{ location: string; count: number }>;

  // 状态码分布
  const statuses = db
    .prepare(`SELECT status, COUNT(*) AS count FROM request_logs GROUP BY status ORDER BY status ASC LIMIT 12`)
    .all() as Array<{ status: number; count: number }>;

  // 操作类型分布与平均响应耗时：跟当前标签页无关，切 tab 不应让图表变空
  const actionSummary = db
    .prepare(`SELECT action, COUNT(*) AS count FROM operation_logs GROUP BY action ORDER BY count DESC LIMIT 12`)
    .all() as Array<{ action: string; count: number }>;

  const averageDuration = (db.prepare('SELECT AVG(duration) AS avg FROM request_logs').get() as { avg: number | null })
    .avg;

  return ok({
    requestTotal,
    loginTotal,
    operationTotal,
    todayCount,
    errorCount,
    failedLoginCount,
    uniqueIps,
    trend,
    topPaths,
    locations,
    statuses,
    actionSummary,
    averageDuration: Math.round(averageDuration ?? 0),
  });
});
