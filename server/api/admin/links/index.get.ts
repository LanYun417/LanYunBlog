export default defineEventHandler((event) => {
  requireAdmin(event);
  return ok(listLinks({ includeHidden: true }));
});
