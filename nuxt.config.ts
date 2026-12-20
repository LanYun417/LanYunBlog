// 显式引入而非依赖全局自动导入：IDE 常把 nuxt.config.ts 归到 server 项目，
// 那里只有 Nitro 的 defineNitroConfig，会误报「找不到 defineNuxtConfig」
import { defineNuxtConfig } from 'nuxt/config';

export default defineNuxtConfig({
  modules: [
    '@nuxt/icon/module',
    '@nuxt/image',
    '@nuxt/ui',
    '@pinia/nuxt',
    '@nuxtjs/color-mode',
    '@vueuse/nuxt/module',
    '@nuxtjs/robots',
    '@nuxtjs/sitemap',
    '@nuxtjs/seo',
    '@element-plus/nuxt',
    'nuxt-echarts',
    '@nuxt/eslint',
  ],

  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  css: ['~/assets/css/main.css', 'element-plus/theme-chalk/dark/css-vars.css'],

  // 全站主题：客户端与后台共用同一份状态，storageKey 固定便于两端共享
  colorMode: {
    preference: 'system',
    fallback: 'light',
    classSuffix: '',
    storageKey: 'lyblog-color-mode',
  },

  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      meta: [{ name: 'format-detection', content: 'telephone=no' }],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'alternate', type: 'application/rss+xml', title: 'RSS 订阅', href: '/rss.xml' },
        { rel: 'alternate', type: 'application/xml', title: '站点地图', href: '/sitemap.xml' },
        // 性能型 SEO：提前到站点自身建立连接（preconnect 已包含 DNS 解析，无需再加 dns-prefetch）
        { rel: 'preconnect', href: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000' },
      ],
    },
  },

  /*
   * 上传文件落在 data/uploads/（不在 public 里），而 @nuxt/image 内置 IPX 在
   * 生产构建（nitro 分块）下把存储目录解析到 chunks 内部路径，
   * 导致 /_ipx/** 对上传图（封面、头像）全部 404，且该缺陷无法用
   * image.dirs 修复（dirs 经 existsSync 过滤 + 运行时按 chunk 路径解析）。
   *
   * 因此全局停用 IPX（provider: 'none'）：NuxtImg / UAvatar 直接渲染
   * 原始 /uploads/* URL，由项目自带的 server/routes/uploads 路由在运行时
   * 从 data/uploads 读取（该机制在开发与生产环境均已验证可用）。
   * 上传时已统一转 WebP/压缩，动态缩放收益有限，稳定性优先。
   */
  image: {
    provider: 'none',
  },

  runtimeConfig: {
    /** 后台访问密码，生产环境务必通过 NUXT_ADMIN_PASSWORD 覆盖 */
    adminPassword: '',
    /** 会话签名密钥，生产环境务必通过 NUXT_SESSION_SECRET 覆盖 */
    sessionSecret: '',
    /** SQLite 与上传文件的根目录 */
    dataDir: './data',
    /**
     * 是否信任反向代理头（X-Forwarded-For / X-Real-IP）。
     * 默认关闭：这些头客户端可伪造，直接用于限流/日志会被绕过。
     * 部署在 nginx 等可信代理之后时设 NUXT_TRUST_PROXY=true。
     */
    trustProxy: process.env.NUXT_TRUST_PROXY === 'true',
    /**
     * 日志保留策略：
     * - 访问日志（request_logs）量最大、可被扫描/刷爆，按**条数**封顶，
     *   只保留最新 N 条（NUXT_LOG_MAX_REQUEST_ROWS 可覆盖）
     * - 登录/操作日志低频且量小，按**天数**保留（NUXT_LOG_RETAIN_DAYS）
     */
    logRetainDays: Number(process.env.NUXT_LOG_RETAIN_DAYS) || 7,
    logMaxRequestRows: Number(process.env.NUXT_LOG_MAX_REQUEST_ROWS) || 10000,
    public: {
      /** 站点公网地址（SEO 绝对 URL 基准），生产环境通过 NUXT_PUBLIC_SITE_URL 覆盖 */
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000',
    },
  },

  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000',
    name: '蓝云博客',
    description: '记录技术、生活与一些没想明白的事',
    defaultLocale: 'zh-CN',
    titleSeparator: '·',
    // 全局兜底 OG 图（页面级 usePageSeo 已按内容覆盖）
    defaultOgImage: '/background.webp',
    indexable: true,
    trailingSlash: false,
  },

  /*
   * robots.txt：只放行公开页面，后台与接口一律不抓。
   * disallowNonIndexableRoutes 会把 noindex 路由（routeRules robots）补进清单；
   * blockNonSeoBots 拦截只消耗资源、不带来流量的爬虫（AI 抓取等）。
   */
  robots: {
    allow: ['/'],
    disallow: ['/admin', '/admin/**', '/api', '/api/**'],
    sitemap: ['/sitemap.xml'],
    disallowNonIndexableRoutes: true,
    blockNonSeoBots: true,
  },

  // /sitemap.xml 与 /rss.xml 由 server/routes 动态生成（内容来自 SQLite，
  // 模块自带的静态 sitemap 覆盖不到动态文章/分类/标签）
  sitemap: { enabled: false },

  // 只使用系统字体，关闭联网字体源，避免离线环境构建阻塞
  fonts: {
    providers: {
      google: false,
      googleicons: false,
      fontshare: false,
      bunny: false,
    },
  },

  // Twitter/X 卡片已统一读取 Open Graph；关闭 nuxt-seo-utils 自动输出 twitter:card，
  // 避免 unhead 将其判定为已弃用标签（页面级 usePageSeo 也不再写 twitter:*）
  seo: {
    automaticTwitterTags: false,
  },

  // 格式全部交给 Prettier，ESLint 只保留质量规则（见 docs/standards.md 第 4 章）
  eslint: {
    config: {
      stylistic: false,
    },
  },

  // 后台表单与表格使用 Element Plus，按需自动导入即可，不注册全量组件
  elementPlus: {
    importStyle: 'css',
  },

  // 后台是纯管理界面，关闭 SSR 让鉴权与表格交互都走客户端，首屏更快也更简单；
  // robots: noindex 让后台与接口页不进入索引（robots 模块会同步写进 robots.txt）。
  // 后台是 SPA 无 SSR 输出，meta robots 进不了 HTML，再用 X-Robots-Tag 响应头兜底
  // （Google / Bing 均认可该头，且对 JS 渲染的页面同样生效）。
  routeRules: {
    /*
     * 标签列表已合并进「分类与标签」页（/categories）。
     * /tags 做 301 保留外部旧链接与已收录 URL；/tags/xxx 详情页不受影响。
     */
    '/tags': { redirect: { to: '/categories', statusCode: 301 } },
    // 独立的 /articles 列表页已合并进首页，旧链接保留 301 跳转
    '/articles': { redirect: { to: '/', statusCode: 301 } },
    '/admin/**': {
      ssr: false,
      robots: 'noindex, nofollow',
      headers: { 'X-Robots-Tag': 'noindex, nofollow' },
    },
    '/api/**': {
      robots: 'noindex, nofollow',
      headers: { 'X-Robots-Tag': 'noindex, nofollow' },
    },
  },

  /**
   * 构建期预压缩公开静态资源（.gz / .br）：生产 server 按 Accept-Encoding
   * 直接回预压缩文件，省掉每次请求的实时压缩 CPU。
   */
  nitro: {
    compressPublicAssets: true,
    // 统一错误响应体（{ code, message, data: null }）：
    // 成功响应由各接口 return ok(...) 产出，错误响应统一在这里收口
    errorHandler: ['~~/server/error'],
  },

  // 按需注册 ECharts 图表与组件，避免把整个 echarts 打进产物
  echarts: {
    renderer: 'canvas',
    charts: ['BarChart', 'LineChart', 'PieChart', 'MapChart'],
    components: [
      'GridComponent',
      'TooltipComponent',
      'LegendComponent',
      'TitleComponent',
      'DatasetComponent',
      'GeoComponent',
      'VisualMapComponent',
    ],
    features: ['LabelLayout', 'UniversalTransition'],
  },

  typescript: {
    strict: true,
  },
});
