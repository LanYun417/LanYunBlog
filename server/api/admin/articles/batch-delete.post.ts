/** 批量删除文章（同时清理各自独占的封面与正文图片） */
interface BatchDeleteBody {
  ids?: unknown;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readJson<BatchDeleteBody>(event);
  if (!Array.isArray(body.ids) || !body.ids.length) throw apiError('请先选择要删除的文章', 400);
  if (body.ids.length > 500) throw apiError('单次最多删除 500 篇文章', 400);

  const ids = body.ids.map((value) => Number(value));
  if (ids.some((id) => !Number.isInteger(id) || id <= 0)) throw apiError('文章标识无效', 400);

  const result = deleteArticlesWithAssets(ids);
  return ok({ ok: true, ...result });
});
