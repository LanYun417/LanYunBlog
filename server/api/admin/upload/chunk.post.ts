/**
 * 分片上传：每片单独 POST，服务端按 uploadId + index 落盘。
 * 与 /chunks（查询已传分片）、/merge（合并）配合实现
 * 大文件分片上传与断点续传。
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const parts = await readMultipartFormData(event);
  if (!parts?.length) throw createError({ statusCode: 400, statusMessage: '没有收到分片数据' });

  const field = (name: string): string | undefined => {
    const part = parts.find((item) => !item.filename && item.name === name);
    return part?.data?.toString();
  };

  const uploadId = field('uploadId') ?? '';
  const index = Number(field('index'));
  const total = Number(field('total'));
  if (!uploadId) throw createError({ statusCode: 400, statusMessage: '缺少 uploadId' });
  if (!Number.isInteger(index) || index < 0) throw createError({ statusCode: 400, statusMessage: '分片序号无效' });
  if (!Number.isInteger(total) || total < 1) throw createError({ statusCode: 400, statusMessage: '分片总数无效' });

  const chunkPart = parts.find((part) => part.filename && part.data?.length);
  if (!chunkPart) throw createError({ statusCode: 400, statusMessage: '没有收到分片内容' });

  saveChunk(uploadId, index, chunkPart.data);
  return { received: index, total };
});
