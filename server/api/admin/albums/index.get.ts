export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok(listAlbums());
});
