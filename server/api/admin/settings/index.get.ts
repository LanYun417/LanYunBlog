export default defineEventHandler((event) => {
  requireAdmin(event);
  return { site: getSiteSettings(), author: getAuthor() };
});
