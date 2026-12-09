interface PhotoInput {
  url?: string;
  name?: string;
  description?: string;
  sort?: number;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const id = Number(getRouterParam(event, 'id'));
  if (!Number.isFinite(id)) throw apiError('照片标识无效', 400);

  const body = await readJson<PhotoInput>(event);
  const result = useDb().prepare(
    "UPDATE photos SET url = COALESCE(NULLIF(?, ''), url), name = ?, description = ?, sort = ? WHERE id = ?",
  );
  const photoUrl = toStr(body.url);
  assertLength(photoUrl, 300, '图片地址');
  const photoName = toStr(body.name);
  assertLength(photoName, 60, '照片名称');
  const photoDesc = toStr(body.description);
  assertLength(photoDesc, 200, '照片描述');
  useDb()
    .prepare('UPDATE photos SET url = ?, name = ?, description = ?, sort = ? WHERE id = ?')
    .run(photoUrl, photoName, photoDesc, toInt(body.sort), id);

  if (result.changes === 0) throw apiError('照片不存在', 404);
  return ok({ ok: true });
});
