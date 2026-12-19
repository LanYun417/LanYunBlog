/**
 * 生产环境站点地址守卫：
 * 若 NUXT_PUBLIC_SITE_URL 仍是 localhost 兜底，SEO 的 canonical / og:url /
 * JSON-LD / sitemap 里所有绝对地址都会指向 localhost，等于 SEO 白做。
 * 启动时打醒目警告（开发环境不打扰），不强行改配置。
 */
export default defineNitroPlugin(() => {
  const config = useRuntimeConfig();
  const siteUrl = String(config.public.siteUrl || '').replace(/\/+$/, '');
  const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(siteUrl);

  if (isLocalhost && !import.meta.dev) {
    console.warn('');
    console.warn('╔══════════════════════════════════════════════════════════════╗');
    console.warn('║  ⚠  NUXT_PUBLIC_SITE_URL 仍是 localhost —— SEO 将失效！     ║');
    console.warn('║  生产环境请在 .env 设置真实域名，例如：                     ║');
    console.warn('║  NUXT_PUBLIC_SITE_URL=https://blog.example.com               ║');
    console.warn('║  canonical / og:url / sitemap 都依赖此地址生成绝对链接。    ║');
    console.warn('╚══════════════════════════════════════════════════════════════╝');
    console.warn('');
  }
});
