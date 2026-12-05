export default defineEventHandler((event) => {
  requireAdmin(event);
  const keyword = toStr(getQuery(event).q).toLowerCase();
  const files = listFiles();
  return keyword ? files.filter((file) => file.name.toLowerCase().includes(keyword)) : files;
});
