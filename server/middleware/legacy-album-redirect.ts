/**
 * 旧相册详情路径的 301（仅服务端）。
 *
 * 不能用 nuxt routeRules 的 '/albums/*'：Nuxt 会把它编译成客户端路由，
 * 而客户端 router 的 `*` 会匹配 `/albums` 自身，导致「把 /albums 重定向到
 * /albums」的无限循环（vue-router 5 抛 Infinite redirect in navigation guard）。
 * 放在服务端中间件里，只有真实 HTTP 请求会命中，不参与客户端路由。
 */
const LEGACY_ALBUM = /^\/albums\/\d+\/?$/;
const LEGACY_ADMIN_ALBUM = /^\/admin\/albums\/\d+\/?$/;

export default defineEventHandler((event) => {
  const path = event.path;
  if (LEGACY_ADMIN_ALBUM.test(path)) return sendRedirect(event, '/admin/albums', 301);
  if (LEGACY_ALBUM.test(path)) return sendRedirect(event, '/albums', 301);
});
