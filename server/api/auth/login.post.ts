export default defineEventHandler(async (event) => {
  assertLoginAllowed(event);

  // 未设置访问密码时 Login 接口也直接放行（页面本身会自动跳到后台）
  if (isPasswordRequired()) {
    const { password } = await readJson<{ password?: string }>(event);
    if (!password || !safeEqual(password, adminPassword())) {
      recordLoginFailure(event);
      await logLoginAttempt(event, false, '密码错误');
      throw apiError('密码错误', 401);
    }
  }

  clearLoginFailures(event);
  setAdminCookie(event, createAdminToken());
  await logLoginAttempt(event, true, isPasswordRequired() ? '登录成功' : '免密访问');
  return ok({ ok: true });
});
