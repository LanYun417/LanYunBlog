export default defineEventHandler((event) => {
  requireAdmin(event);

  const db = useDb();
  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM articles) AS articles,
        (SELECT COUNT(*) FROM articles WHERE status = 'published') AS published,
        (SELECT COUNT(*) FROM articles WHERE status = 'draft') AS drafts,
        (SELECT COUNT(*) FROM categories) AS categories,
        (SELECT COUNT(*) FROM tags) AS tags,
        (SELECT COUNT(*) FROM links) AS links,
        (SELECT COUNT(*) FROM albums) AS albums,
        (SELECT COUNT(*) FROM photos) AS photos,
        (SELECT COUNT(*) FROM files) AS files,
        (SELECT COALESCE(SUM(views), 0) FROM articles) AS views`,
    )
    .get() as Record<string, number>;

  const recent = db
    .prepare(
      `SELECT id, title, slug, status, views, COALESCE(published_at, created_at) AS time
       FROM articles ORDER BY id DESC LIMIT 6`,
    )
    .all();

  const hot = db.prepare(`SELECT id, title, slug, views FROM articles ORDER BY views DESC LIMIT 5`).all();

  const trend = db
    .prepare(
      `SELECT substr(COALESCE(published_at, created_at), 1, 7) AS month, COUNT(*) AS count
       FROM articles GROUP BY month ORDER BY month ASC LIMIT 12`,
    )
    .all();

  return ok({ counts, recent, hot, trend });
});
