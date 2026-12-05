interface PhotoInput {
  url?: string;
  name?: string;
  description?: string;
  sort?: number;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw createError({ statusCode: 400, statusMessage: '照片标识无效' });

  const body = await readJson<PhotoInput>(event);
  const result = useDb()
    .prepare("UPDATE photos SET url = COALESCE(NULLIF(?, ''), url), name = ?, description = ?, sort = ? WHERE id = ?")
    .run(toStr(body.url), toStr(body.name), toStr(body.description), toInt(body.sort), id);

  if (result.changes === 0) notFound('照片不存在');
  return { ok: true };
});
