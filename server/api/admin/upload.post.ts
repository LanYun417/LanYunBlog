export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const parts = await readMultipartFormData(event);
  if (!parts?.length) throw createError({ statusCode: 400, statusMessage: '没有收到文件' });

  // 只处理带文件名的分段，普通表单字段直接忽略
  const uploads = parts.filter((part) => part.filename && part.data?.length);
  if (!uploads.length) throw createError({ statusCode: 400, statusMessage: '没有收到文件' });

  const files = await Promise.all(
    uploads.map((part) => saveUpload({ filename: part.filename, type: part.type, data: part.data })),
  );

  return { files, file: files[0] };
});
