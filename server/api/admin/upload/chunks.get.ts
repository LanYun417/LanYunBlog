/** 查询某个 uploadId 已收到的分片序号，供断点续传跳过已传部分 */
export default defineEventHandler((event) => {
  requireAdmin(event);

  const uploadId = toStr(getQuery(event).uploadId);
  if (!uploadId) throw apiError('缺少 uploadId', 400);

  return ok({ uploaded: listChunks(uploadId) });
});
