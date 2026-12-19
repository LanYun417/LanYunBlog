export default defineEventHandler(async (event) => {
  assertLoginAllowed(event);

  const { password, captchaId, captchaCode } = await readJson<{
    password?: string;
    captchaId?: string;
    captchaCode?: string;
  }>(event);

  // 未设置访问密码时 Login 接口也直接放行（页面本身会自动跳到后台）
  if (isPasswordRequired()) {
    // 验证码单次有效：先校验再比对密码；验证码错误不计入密码失败次数，避免被无谓锁号
    if (!verifyCaptcha(captchaId, captchaCode)) {
      await logLoginAttempt(event, false, '验证码错误');
      throw apiError('验证码错误或已过期', 400);
    }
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
