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

  css: ['~/assets/css/main.css'],

  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      htmlAttrs: { lang: 'zh-CN' },
      meta: [{ name: 'format-detection', content: 'telephone=no' }],
      link: [{ rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' }],
    },
  },

  runtimeConfig: {
    /** 后台访问密码，生产环境务必通过 NUXT_ADMIN_PASSWORD 覆盖 */
    adminPassword: '',
    /** 会话签名密钥，生产环境务必通过 NUXT_SESSION_SECRET 覆盖 */
    sessionSecret: '',
    /** SQLite 与上传文件的根目录 */
    dataDir: './data',
    public: {
      siteUrl: 'http://localhost:3000',
    },
  },

  site: {
    url: 'http://localhost:3000',
    name: 'lyblog',
    description: '一个使用 Nuxt 4 与 SQLite 构建的个人博客',
    defaultLocale: 'zh-CN',
  },

  // 只使用系统字体，关闭联网字体源，避免离线环境构建阻塞
  fonts: {
    providers: {
      google: false,
      googleicons: false,
      fontshare: false,
      bunny: false,
    },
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

  // 后台是纯管理界面，关闭 SSR 让鉴权与表格交互都走客户端，首屏更快也更简单
  routeRules: {
    '/admin/**': { ssr: false },
  },

  typescript: {
    strict: true,
  },
});
