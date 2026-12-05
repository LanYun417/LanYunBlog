export default defineEventHandler(async (event) => {
  assertLoginAllowed(event);

  const { password } = await readJson<{ password?: string }>(event);
  if (!password || !safeEqual(password, adminPassword())) {
    recordLoginFailure(event);
    await logLoginAttempt(event, false, '密码错误');
    throw createError({ statusCode: 401, statusMessage: '密码错误' });
  }

  clearLoginFailures(event);
  setAdminCookie(event, createAdminToken());
  await logLoginAttempt(event, true, '登录成功');
  return { ok: true };
});
