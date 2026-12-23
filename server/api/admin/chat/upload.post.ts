/**
 * AI 对话附件上传：与文件管理完全隔离。
 *
 * 对话里上传的图片/文件只用于本轮模型上下文与消息展示，
 * 不写 files 表（不出现在文件管理）、按内容哈希落盘到 uploads/chat/，
 * 超过 7 天未使用由 saveChatUpload 自动清理。
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event);
  assertRateLimit(event, 'upload', 60_000, 30);

  const parts = await readMultipartFormData(event);
  if (!parts?.length) throw apiError('没有收到文件', 400);

  const uploads = parts.filter((part) => part.filename && part.data?.length);
  if (!uploads.length) throw apiError('没有收到文件', 400);

  // 限制单次上传数量，避免一次请求产生过多临时文件
  const limited = uploads.slice(0, 5);
  const files = await Promise.all(
    limited.map((part) => saveChatUpload({ filename: part.filename, type: part.type, data: part.data })),
  );

  return ok({ files, file: files[0] });
});
