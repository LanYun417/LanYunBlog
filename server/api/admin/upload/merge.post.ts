/**
 * 分片合并：所有分片到齐后调用。
 * 服务端按序号拼接、计算内容哈希（秒传判定）、入库，并清理临时分片。
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const body = await readBody<{ uploadId?: string; total?: number; name?: string; type?: string; purpose?: string }>(
    event,
  );
  const uploadId = typeof body?.uploadId === 'string' ? body.uploadId : '';
  const total = Number(body?.total);
  if (!uploadId) throw createError({ statusCode: 400, statusMessage: '缺少 uploadId' });
  if (!Number.isInteger(total) || total < 1) throw createError({ statusCode: 400, statusMessage: '分片总数无效' });

  const file = await mergeChunks(uploadId, total, {
    name: body?.name,
    type: body?.type,
    purpose: normalizePurpose(body?.purpose),
  });
  return { file };
});
