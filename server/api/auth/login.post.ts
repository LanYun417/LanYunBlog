export default defineEventHandler(async (event) => {
  assertLoginAllowed(event);

  const { password } = await readJson<{ password?: string }>(event);
  if (!password || !safeEqual(password, adminPassword())) {
    recordLoginFailure(event);
    throw createError({ statusCode: 401, statusMessage: '密码错误' });
  }

  clearLoginFailures(event);
  setAdminCookie(event, createAdminToken());
  return { ok: true };
});
