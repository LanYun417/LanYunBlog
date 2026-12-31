export default defineEventHandler(async (event) => {
  requireAdmin(event);

  // 上传消耗 sharp 转换 + 磁盘：按 IP 限流，防脚本刷爆
  assertRateLimit(event, 'upload', 60_000, 30);

  const parts = await readMultipartFormData(event);
  if (!parts?.length) throw apiError('没有收到文件', 400);

  // 只处理带文件名的分段，普通表单字段直接忽略
  const uploads = parts.filter((part) => part.filename && part.data?.length);
  if (!uploads.length) throw apiError('没有收到文件', 400);

  // 用途决定落盘目录（头像/封面/正文图/站点/友链/相册/通用），缺省按通用处理
  const purposeField = parts.find((part) => !part.filename && part.name === 'purpose');
  const purpose = normalizePurpose(purposeField?.data?.toString());

  // 处理模式：default（有损 WebP）/ lossless（无损 WebP）/ original（原图原格式）
  const modeField = parts.find((part) => !part.filename && part.name === 'mode');
  const mode = normalizeUploadMode(modeField?.data?.toString());

  const files = await Promise.all(
    uploads.map((part) =>
      saveUpload({ filename: part.filename, type: part.type, data: part.data }, purpose, undefined, mode),
    ),
  );

  return ok({ files, file: files[0] });
});
