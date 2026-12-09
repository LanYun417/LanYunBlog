import { sessionApi } from '~/api';
export default defineNuxtRouteMiddleware(async (to) => {
  // 后台按 SPA 渲染，鉴权在客户端完成；真正的内容权限由服务端每个接口校验
  if (import.meta.server) return;

  try {
    const { admin } = await sessionApi();
    if (admin) return;
  } catch {
    // 网络异常同样按未登录处理
  }

  return navigateTo(`/admin/login?redirect=${encodeURIComponent(to.fullPath)}`);
});
