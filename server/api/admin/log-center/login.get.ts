export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const query = readLogQuery(getQuery(event) as Record<string, unknown>);
  const db = useDb();

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (query.keyword) {
    where.push('(ip LIKE ? OR ua LIKE ? OR reason LIKE ?)');
    const like = `%${query.keyword}%`;
    params.push(like, like, like);
  }
  if (query.ip) {
    where.push('ip LIKE ?');
    params.push(`%${query.ip}%`);
  }
  if (query.success === '1') {
    where.push('success = 1');
  } else if (query.success === '0') {
    where.push('success = 0');
  }

  const time = buildTimeRange(query.startDate, query.endDate);
  const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';

  const total = (
    db.prepare(`SELECT COUNT(*) AS total FROM login_logs${whereSql}${time.sql}`).get(...params, ...time.params) as {
      total: number;
    }
  ).total;

  const items = db
    .prepare(
      `SELECT id, success, ip, location, isp, ua, reason, created_at
       FROM login_logs${whereSql}${time.sql}
       ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, ...time.params, query.pageSize, (query.page - 1) * query.pageSize) as Array<
    Record<string, unknown>
  >;

  const summary = db
    .prepare(`SELECT success, COUNT(*) AS count FROM login_logs${whereSql}${time.sql} GROUP BY success`)
    .all(...params, ...time.params) as Array<{ success: number; count: number }>;

  return ok({
    items: items.map((row) => ({
      id: row.id,
      success: row.success === 1,
      ip: row.ip,
      location: row.location,
      isp: row.isp,
      ua: row.ua,
      reason: row.reason,
      time: row.created_at,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    summary,
  });
});
