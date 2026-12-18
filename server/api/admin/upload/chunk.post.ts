/**
 * 分片上传：每片单独 POST，服务端按 uploadId + index 落盘。
 * 与 /chunks（查询已传分片）、/merge（合并）配合实现
 * 大文件分片上传与断点续传。
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);

  // 分片上传同样计入上传限额（按 IP）：分片频率高但与直传共用同一上限，
  // 正常大文件上传（几十片远传一次）远不会触及
  assertRateLimit(event, 'upload', 60_000, 30);

  const parts = await readMultipartFormData(event);
  if (!parts?.length) throw apiError('没有收到分片数据', 400);

  const field = (name: string): string | undefined => {
    const part = parts.find((item) => !item.filename && item.name === name);
    return part?.data?.toString();
  };

  const uploadId = field('uploadId') ?? '';
  const index = Number(field('index'));
  const total = Number(field('total'));
  if (!uploadId) throw apiError('缺少 uploadId', 400);
  if (!Number.isInteger(index) || index < 0) throw apiError('分片序号无效', 400);
  if (!Number.isInteger(total) || total < 1) throw apiError('分片总数无效', 400);

  const chunkPart = parts.find((part) => part.filename && part.data?.length);
  if (!chunkPart) throw apiError('没有收到分片内容', 400);

  saveChunk(uploadId, index, chunkPart.data);
  return ok({ received: index, total });
});
