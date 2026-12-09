export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok({ tree: getCategoryTree(), flat: listCategories() });
});
