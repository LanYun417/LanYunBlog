/** 一键清空全部文章（同时清理由文章独占的封面与正文图片） */
export default defineEventHandler((event) => {
  requireAdmin(event);
  const db = useDb();
  const rows = db.prepare('SELECT id FROM articles').all() as Array<{ id: number }>;
  const ids = rows.map((row) => row.id);
  if (!ids.length) return ok({ ok: true, deleted: 0, removedFiles: 0 });

  let deleted = 0;
  let removedFiles = 0;
  // 分批删除，避免文章数量多时 SQL 参数超限
  for (let index = 0; index < ids.length; index += 200) {
    const result = deleteArticlesWithAssets(ids.slice(index, index + 200));
    deleted += result.deleted;
    removedFiles += result.removedFiles;
  }
  return ok({ ok: true, deleted, removedFiles });
});
