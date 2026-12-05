export default defineEventHandler((event) => {
  requireAdmin(event);
  return { tree: getCategoryTree(), flat: listCategories() };
});
