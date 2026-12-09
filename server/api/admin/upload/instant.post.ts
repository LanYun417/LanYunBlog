/**
 * 秒传预检：上传前由前端带内容哈希查询，命中即秒传（不再传输字节）。
 * 也用于续传场景下「重传一个已上传过的文件」。
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const body = await readBody<{ hash?: string; name?: string }>(event);
  const hash = typeof body?.hash === 'string' ? body.hash.trim().toLowerCase() : '';
  if (!/^[a-f0-9]{8,64}$/.test(hash)) {
    throw createError({ statusCode: 400, statusMessage: '哈希格式无效' });
  }

  const file = findUploadByHash(hash);
  // 命中时补一下原始名，展示更友好（老记录可能为空）
  if (file && body?.name && !file.originalName) {
    useDb().prepare('UPDATE files SET original_name = ?, name = ? WHERE id = ?').run(body.name, body.name, file.id);
    file.originalName = body.name;
    file.name = body.name;
  }

  return { hit: Boolean(file), file: file ?? null };
});
