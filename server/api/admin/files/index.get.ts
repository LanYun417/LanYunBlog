/** 文件列表：按 id 倒序 + 关键字（原文件名/哈希）+ 类型/用途筛选 + 排序 + 分页 */
export default defineEventHandler((event) => {
  requireAdmin(event);

  const query = getQuery(event);
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 50));
  const keyword = toStr(query.q).trim().toLowerCase();
  const type = toStr(query.type);
  const purpose = toStr(query.purpose);
  const sort = toStr(query.sort);

  const db = useDb();
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (keyword) {
    where.push('(LOWER(original_name) LIKE ? OR LOWER(name) LIKE ? OR hash LIKE ?)');
    const like = `%${keyword}%`;
    params.push(like, like, like);
  }

  // 类型筛选：按 mime 大类（image/video/audio/pdf/archive/other）
  const typeClauses: Record<string, string> = {
    image: "mime LIKE 'image/%'",
    video: "mime LIKE 'video/%'",
    audio: "mime LIKE 'audio/%'",
    pdf: "mime LIKE '%pdf%'",
    archive: "(mime LIKE '%zip%' OR mime LIKE '%7z%' OR mime LIKE '%rar%' OR mime LIKE '%tar%')",
    other:
      "NOT (mime LIKE 'image/%' OR mime LIKE 'video/%' OR mime LIKE 'audio/%' OR mime LIKE '%pdf%' OR mime LIKE '%zip%' OR mime LIKE '%7z%' OR mime LIKE '%rar%' OR mime LIKE '%tar%')",
  };
  if (typeClauses[type]) where.push(typeClauses[type]);

  // 用途筛选：url 形如 /{prefix}/{purpose}/xxx（含旧 /uploads/ 兼容）
  if (/^[a-z-]{1,32}$/.test(purpose)) {
    const prefixes = uploadUrlPrefixes();
    where.push(`(${prefixes.map(() => 'url LIKE ?').join(' OR ')})`);
    params.push(...prefixes.map((p) => `/${p}/${purpose}/%`));
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderBy: Record<string, string> = {
    newest: 'id DESC',
    oldest: 'id ASC',
    largest: 'size DESC, id DESC',
    smallest: 'size ASC, id DESC',
    name: 'original_name ASC, id DESC',
  };
  const order = orderBy[sort] ?? orderBy.newest;

  const total = (db.prepare(`SELECT COUNT(*) AS c FROM files ${clause}`).get(...params) as { c: number }).c;
  const rows = db
    .prepare(
      `SELECT id, name, original_name AS originalName, hash, url, mime, size, created_at AS createdAt
       FROM files ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, (page - 1) * pageSize) as unknown as StoredFile[];

  return ok({ files: rows, total, page, pageSize });
});
