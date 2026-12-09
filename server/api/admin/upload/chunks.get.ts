/** 查询某个 uploadId 已收到的分片序号，供断点续传跳过已传部分 */
export default defineEventHandler((event) => {
  requireAdmin(event);

  const uploadId = toStr(getQuery(event).uploadId);
  if (!uploadId) throw createError({ statusCode: 400, statusMessage: '缺少 uploadId' });

  return { uploaded: listChunks(uploadId) };
});
