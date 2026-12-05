export default defineEventHandler((event) => {
  requireAdmin(event);
  return listLinks({ includeHidden: true });
});
