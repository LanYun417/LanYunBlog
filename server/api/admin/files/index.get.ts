/** 文件列表：按 id 倒序 + 关键字（原文件名/哈希）+ 分页 */
export default defineEventHandler((event) => {
  requireAdmin(event);

  const query = getQuery(event);
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 50));
  const keyword = toStr(query.q).trim().toLowerCase();

  const db = useDb();
  const where = keyword ? 'WHERE (LOWER(original_name) LIKE ? OR LOWER(name) LIKE ? OR hash LIKE ?)' : '';
  const like = `%${keyword}%`;
  const params = keyword ? [like, like, like] : [];

  const total = (db.prepare(`SELECT COUNT(*) AS c FROM files ${where}`).get(...params) as { c: number }).c;
  const rows = db
    .prepare(
      `SELECT id, name, original_name AS originalName, hash, url, mime, size, created_at AS createdAt
       FROM files ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, (page - 1) * pageSize) as StoredFile[];

  return ok({ files: rows, total, page, pageSize });
});
