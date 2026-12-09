export default defineEventHandler(async (event) => {
  requireAdmin(event);
  return ok(upsertArticle(event));
});
