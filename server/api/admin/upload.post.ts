export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const parts = await readMultipartFormData(event);
  if (!parts?.length) throw createError({ statusCode: 400, statusMessage: '没有收到文件' });

  // 只处理带文件名的分段，普通表单字段直接忽略
  const uploads = parts.filter((part) => part.filename && part.data?.length);
  if (!uploads.length) throw createError({ statusCode: 400, statusMessage: '没有收到文件' });

  // 用途决定落盘目录（头像/封面/正文图/站点/友链/相册/通用），缺省按通用处理
  const purposeField = parts.find((part) => !part.filename && part.name === 'purpose');
  const purpose = normalizePurpose(purposeField?.data?.toString());

  const files = await Promise.all(
    uploads.map((part) => saveUpload({ filename: part.filename, type: part.type, data: part.data }, purpose)),
  );

  return { files, file: files[0] };
});
