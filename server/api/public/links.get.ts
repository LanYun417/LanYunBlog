export default defineEventHandler(() => {
  // 公开接口必须剔除 email：联系邮箱仅后台可见，避免被抓取泄露
  const links = listLinks().map(({ email: _email, ...safe }) => safe);
  return ok(links);
});
