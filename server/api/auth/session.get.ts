export default defineEventHandler((event) => {
  return ok({ admin: isAdmin(event) });
});
