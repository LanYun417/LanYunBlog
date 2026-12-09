export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok({ site: getSiteSettings(), author: getAuthor() });
});
