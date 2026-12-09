export default defineEventHandler(async (event) => {
  assertLoginAllowed(event);

  const { password } = await readJson<{ password?: string }>(event);
  if (!password || !safeEqual(password, adminPassword())) {
    recordLoginFailure(event);
    await logLoginAttempt(event, false, '密码错误');
    throw apiError('密码错误', 401);
  }

  clearLoginFailures(event);
  setAdminCookie(event, createAdminToken());
  await logLoginAttempt(event, true, '登录成功');
  return ok({ ok: true });
});
