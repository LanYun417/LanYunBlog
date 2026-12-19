/**
 * 阅读行为分析：每个「文章 + 会话」只保留一行。
 *
 * 相比桌面版每 5 秒插入一条、页面卸载再异步补一条的做法，
 * 这里用 UPSERT 收敛为一条会话记录，进度取最大值、时长取最大值，
 * 重复上报天然幂等，既不会被刷新/重复点击污染，也不会把表撑爆。
 */
export interface BehaviorInput {
  articleId: number;
  sessionId: string;
  progress: number;
  duration: number;
  ip: string;
  ua: string;
}

export function upsertBehavior(input: BehaviorInput): void {
  const progress = Math.min(100, Math.max(0, Math.round(input.progress)));
  const duration = Math.min(86_400, Math.max(0, Math.round(input.duration)));
  useDb()
    .prepare(
      `INSERT INTO article_behaviors (article_id, session_id, ip, ua, progress, duration)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(article_id, session_id) DO UPDATE SET
         progress = MAX(article_behaviors.progress, excluded.progress),
         duration = MAX(article_behaviors.duration, excluded.duration),
         ip = excluded.ip,
         ua = excluded.ua,
         updated_at = datetime('now', 'localtime')`,
    )
    .run(input.articleId, input.sessionId, input.ip, input.ua.slice(0, 400), progress, duration);
}

interface OverviewRow {
  readers: number;
  visitors: number;
  avgProgress: number;
  avgDuration: number;
  totalDuration: number;
  completed: number;
}

export interface AnalyticsOverview {
  readers: number;
  visitors: number;
  avgProgress: number;
  avgDuration: number;
  totalDuration: number;
  completionRate: number;
}

export interface AnalyticsResult {
  overview: AnalyticsOverview;
  progress: Array<{ name: string; value: number }>;
  trend: Array<{ date: string; readers: number; duration: number }>;
  topArticles: Array<{
    id: number;
    title: string;
    slug: string;
    categoryName: string;
    readers: number;
    avgProgress: number;
    totalDuration: number;
    completionRate: number;
    score: number;
  }>;
  categories: Array<{ name: string; readers: number; duration: number }>;
}

/** 补齐最近 7 天中没有任何行为的日期，避免折线断档 */
function buildTrend(db: ReturnType<typeof useDb>): AnalyticsResult['trend'] {
  const rows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS readers, COALESCE(SUM(duration), 0) AS duration
       FROM article_behaviors
       WHERE created_at >= date('now', '-6 days')
       GROUP BY day ORDER BY day ASC`,
    )
    .all() as Array<{ day: string; readers: number; duration: number }>;
  const map = new Map(rows.map((row) => [row.day, row]));
  const result: AnalyticsResult['trend'] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const row = map.get(key);
    result.push({ date: key.slice(5), readers: row?.readers ?? 0, duration: row?.duration ?? 0 });
  }
  return result;
}

export function getAnalytics(): AnalyticsResult {
  const db = useDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) AS readers,
              COUNT(DISTINCT ip) AS visitors,
              COALESCE(AVG(progress), 0) AS avgProgress,
              COALESCE(AVG(duration), 0) AS avgDuration,
              COALESCE(SUM(duration), 0) AS totalDuration,
              SUM(CASE WHEN progress >= 90 THEN 1 ELSE 0 END) AS completed
       FROM article_behaviors`,
    )
    .get() as unknown as OverviewRow;

  const buckets = db
    .prepare(
      `SELECT SUM(CASE WHEN progress < 25 THEN 1 ELSE 0 END) AS p0,
              SUM(CASE WHEN progress >= 25 AND progress < 50 THEN 1 ELSE 0 END) AS p1,
              SUM(CASE WHEN progress >= 50 AND progress < 75 THEN 1 ELSE 0 END) AS p2,
              SUM(CASE WHEN progress >= 75 AND progress < 90 THEN 1 ELSE 0 END) AS p3,
              SUM(CASE WHEN progress >= 90 THEN 1 ELSE 0 END) AS p4
       FROM article_behaviors`,
    )
    .get() as Record<'p0' | 'p1' | 'p2' | 'p3' | 'p4', number | null>;

  const topArticles = db
    .prepare(
      `SELECT a.id, a.title, a.slug, COALESCE(c.name, '未分类') AS categoryName,
              COUNT(*) AS readers,
              ROUND(AVG(b.progress), 1) AS avgProgress,
              SUM(b.duration) AS totalDuration,
              SUM(CASE WHEN b.progress >= 90 THEN 1 ELSE 0 END) AS completed,
              (COUNT(*) + AVG(b.progress) / 25.0 + SUM(b.duration) / 60.0) AS score
       FROM article_behaviors b
       JOIN articles a ON a.id = b.article_id
       LEFT JOIN categories c ON c.id = a.category_id
       GROUP BY a.id
       ORDER BY score DESC
       LIMIT 10`,
    )
    .all() as Array<{
    id: number;
    title: string;
    slug: string;
    categoryName: string;
    readers: number;
    avgProgress: number;
    totalDuration: number;
    completed: number;
    score: number;
  }>;

  const categories = db
    .prepare(
      `SELECT COALESCE(c.name, '未分类') AS name, COUNT(*) AS readers, COALESCE(SUM(b.duration), 0) AS duration
       FROM article_behaviors b
       JOIN articles a ON a.id = b.article_id
       LEFT JOIN categories c ON c.id = a.category_id
       GROUP BY c.name
       ORDER BY readers DESC
       LIMIT 8`,
    )
    .all() as Array<{ name: string; readers: number; duration: number }>;

  return {
    overview: {
      readers: row.readers ?? 0,
      visitors: row.visitors ?? 0,
      avgProgress: Math.round(row.avgProgress ?? 0),
      avgDuration: Math.round(row.avgDuration ?? 0),
      totalDuration: row.totalDuration ?? 0,
      completionRate: row.readers ? Math.round(((row.completed ?? 0) / row.readers) * 100) : 0,
    },
    progress: [
      { name: '0-25%', value: buckets.p0 ?? 0 },
      { name: '25-50%', value: buckets.p1 ?? 0 },
      { name: '50-75%', value: buckets.p2 ?? 0 },
      { name: '75-90%', value: buckets.p3 ?? 0 },
      { name: '90-100%', value: buckets.p4 ?? 0 },
    ],
    trend: buildTrend(db),
    topArticles: topArticles.map((item) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      categoryName: item.categoryName,
      readers: item.readers,
      avgProgress: item.avgProgress,
      totalDuration: item.totalDuration,
      completionRate: item.readers ? Math.round((item.completed / item.readers) * 100) : 0,
      score: Math.round(item.score * 10) / 10,
    })),
    categories,
  };
}
