export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const query = readLogQuery(getQuery(event) as Record<string, unknown>);
  const db = useDb();

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (query.keyword) {
    where.push('(action LIKE ? OR target LIKE ? OR path LIKE ? OR ip LIKE ?)');
    const like = `%${query.keyword}%`;
    params.push(like, like, like, like);
  }
  if (query.ip) {
    where.push('ip LIKE ?');
    params.push(`%${query.ip}%`);
  }
  if (query.type) {
    where.push('action LIKE ?');
    params.push(`%${query.type}%`);
  }
  if (query.status) {
    const status = Number(query.status);
    if (Number.isFinite(status)) {
      where.push('status = ?');
      params.push(status);
    }
  }

  const time = buildTimeRange(query.startDate, query.endDate);
  const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';

  const total = (
    db.prepare(`SELECT COUNT(*) AS total FROM operation_logs${whereSql}${time.sql}`).get(...params, ...time.params) as {
      total: number;
    }
  ).total;

  const items = db
    .prepare(
      `SELECT id, action, target, method, path, status, ip, location, isp, ua, detail, created_at
       FROM operation_logs${whereSql}${time.sql}
       ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, ...time.params, query.pageSize, (query.page - 1) * query.pageSize) as Array<
    Record<string, unknown>
  >;

  const actionSummary = db
    .prepare(
      `SELECT action, COUNT(*) AS count FROM operation_logs${whereSql}${time.sql}
       GROUP BY action ORDER BY count DESC LIMIT 12`,
    )
    .all(...params, ...time.params) as Array<{ action: string; count: number }>;

  return ok({
    items: items.map((row) => ({
      id: row.id,
      action: row.action,
      target: row.target,
      method: row.method,
      path: row.path,
      status: row.status,
      ip: row.ip,
      location: row.location,
      isp: row.isp,
      ua: row.ua,
      detail: row.detail,
      time: row.created_at,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    actionSummary,
  });
});
