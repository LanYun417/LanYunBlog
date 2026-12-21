export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const query = readLogQuery(getQuery(event) as Record<string, unknown>);
  const db = useDb();

  const where: string[] = [];
  const params: Array<string | number> = [];

  if (query.keyword) {
    where.push('(path LIKE ? OR ip LIKE ? OR ua LIKE ?)');
    const like = `%${query.keyword}%`;
    params.push(like, like, like);
  }
  if (query.ip) {
    where.push('ip LIKE ?');
    params.push(`%${query.ip}%`);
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
    db.prepare(`SELECT COUNT(*) AS total FROM request_logs${whereSql}${time.sql}`).get(...params, ...time.params) as {
      total: number;
    }
  ).total;

  const items = db
    .prepare(
      `SELECT id, method, path, status, duration, ip, location, isp, ua, size, created_at
       FROM request_logs${whereSql}${time.sql}
       ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, ...time.params, query.pageSize, (query.page - 1) * query.pageSize) as Array<
    Record<string, unknown>
  >;

  // 汇总当前筛选条件下的状态码分布，便于后台直接看到 4xx/5xx 占比
  const statusSummary = db
    .prepare(
      `SELECT status, COUNT(*) AS count FROM request_logs${whereSql}${time.sql}
       GROUP BY status ORDER BY count DESC`,
    )
    .all(...params, ...time.params) as Array<{ status: number; count: number }>;

  const averageDuration = (
    db
      .prepare(`SELECT AVG(duration) AS avg FROM request_logs${whereSql}${time.sql}`)
      .get(...params, ...time.params) as {
      avg: number | null;
    }
  ).avg;

  return ok({
    items: items.map((row) => ({
      id: row.id,
      method: row.method,
      path: row.path,
      status: row.status,
      duration: row.duration,
      ip: row.ip,
      location: row.location,
      isp: row.isp,
      ua: row.ua,
      size: row.size,
      time: row.created_at,
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    statusSummary,
    averageDuration: Math.round(averageDuration ?? 0),
  });
});
