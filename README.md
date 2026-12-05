# lyblog

一个自包含的个人博客系统：客户端 + 管理后台 + SQLite + 本地文件存储。
不需要外部数据库、不需要对象存储，整个站点就是一个进程加一个数据目录。

## 技术栈

| 层        | 选型                                                               |
| --------- | ------------------------------------------------------------------ |
| 框架      | Nuxt 4（Vue 3.5 / Nitro / Vite 8）                                 |
| 客户端 UI | Nuxt UI 4（蓝白主题，`app/app.config.ts` 统一调色）                |
| 后台 UI   | Element Plus（复刻 saf-web 的侧栏 + 面包屑 + 标签页 + 表格页结构） |
| 数据库    | SQLite，使用 Node 24 内置 `node:sqlite`，无需原生编译              |
| 富文本    | Nuxt UI Editor（Tiptap 3 内核，含工具栏 / 斜杠命令 / 拖拽手柄）    |
| 存储      | 本地磁盘 `data/uploads`，按年月分目录                              |
| 鉴权      | 单一访问密码 + HMAC 签名 Cookie（无用户表）                        |

## 快速开始

```bash
# 1. 安装依赖（Node >= 24，pnpm）
pnpm install

# 2. 准备环境变量（首次）
cp .env.example .env
#    修改 NUXT_ADMIN_PASSWORD 与 NUXT_SESSION_SECRET

# 3. 启动
pnpm dev
```

- 客户端：<http://localhost:3000>
- 后台：<http://localhost:3000/admin/login>

首次启动会自动创建 `data/lyblog.db` 并写入演示数据（4 篇文章、5 个分类、4 个标签、2 个相册等）。
默认密码是 `admin123`，**上线前必须通过环境变量改掉**。

## 环境变量

| 变量                   | 说明                          | 默认                               |
| ---------------------- | ----------------------------- | ---------------------------------- |
| `NUXT_ADMIN_PASSWORD`  | 后台访问密码                  | `admin123`（仅开发便利，务必覆盖） |
| `NUXT_SESSION_SECRET`  | Cookie 签名密钥               | 内置开发值，务必覆盖               |
| `NUXT_DATA_DIR`        | 数据库与上传目录              | `./data`                           |
| `NUXT_PUBLIC_SITE_URL` | 对外访问地址（SEO / sitemap） | `http://localhost:3000`            |

## 目录结构

```
app/
├── components/          客户端组件（SiteHeader、ArticleCard、SidebarPanel…）
├── components/admin/    后台组件（富文本编辑器、文章表单）
├── composables/         站点数据、后台标签页等组合式逻辑
├── layouts/default.vue  客户端布局（导航 + 页脚 + 全局样式/脚本注入）
├── layouts/admin.vue    后台布局（Element Plus）
├── pages/               客户端页面与 /admin 后台页面
├── middleware/          admin-auth（后台路由守卫）
└── assets/css/main.css  主题令牌、正文排版、Element Plus 边界修正
server/
├── api/auth/            登录、登出、会话
├── api/public/          公开只读接口
├── api/admin/           后台增删改查、上传、设置
├── routes/uploads/      上传文件读取（带路径越界校验）
└── utils/               SQLite、鉴权、上传、内容查询、校验工具
shared/types/            前后端共用类型
docs/standards.md        开发规范
data/                    运行期数据（已 gitignore）
```

## 功能

**客户端**

- 首页全屏 hero（头像 / 昵称 / 个签 / 统计 / 社交图标）+ 文章列表 + 侧栏
- 文章列表、搜索、分页；分类页（支持多级）、标签页
- 文章详情：封面遮罩头图、正文排版、自动目录、上一篇/下一篇
- 友链、相册（含灯箱）、关于页
- 站点级 SEO（标题/描述/关键词/OG）、自定义 favicon 与 Logo

**后台**（密码访问，无用户模块）

- 仪表盘：文章/访问统计、产出趋势、阅读排行、最近更新
- 文章管理：Nuxt UI Editor 富文本（全屏、斜杠命令、拖拽手柄、本地图片上传）、封面/摘要/分类/多标签/置顶/草稿与发布
- 分类管理：单表多级分类（`parent_id`），树形表格 + 子级快捷添加
- 标签管理：颜色标记
- 友链管理：显示开关、排序、头像上传
- 相册管理：多图上传、设为封面、改名与排序
- 文件管理：上传、复制链接、删除（类型白名单 + 20MB 上限）
- 关于我：昵称、头像、个签、联系方式、社交图标
- 站点设置：站点名/标题/Logo/favicon/关键词/描述/页脚/备案/上线日期/全局 CSS 与 JS

## 数据与备份

```bash
# 备份：整个 data 目录复制走即可（数据库 + 所有上传文件）
cp -r data backup-$(date +%F)
```

数据库开启 WAL，运行中也可安全复制（建议连同 `-wal`、`-shm` 一起）。

## 生产部署

```bash
pnpm build
NUXT_ADMIN_PASSWORD='strong-password' \
NUXT_SESSION_SECRET='random-long-string' \
NUXT_PUBLIC_SITE_URL='https://your-domain.com' \
PORT=3000 node .output/server/index.mjs
```

- `data/` 需挂载为持久卷。
- 反向代理需放行 `/uploads/**` 与 `/api/**`。

## 设计说明与取舍

- **密码而不是用户系统**：一个人写博客，权限模型只需要“知道密码就能进”。服务端每个写接口都做签名校验，前端守卫只负责体验。
- **SQLite 而不是 Postgres**：数据量以千计，单文件便于迁移与备份；用 Node 内置驱动，避免 Windows 上的原生模块编译。
- **客户端 Nuxt UI / 后台 Element Plus**：前台需要统一视觉与 Tailwind 4 令牌；后台需要成熟表格、表单、弹层，两套各取所长，边界写在开发规范里。
- **正文存 HTML**：编辑器产出 HTML，前台直接渲染。写入方只有管理员，不做额外富文本清洗；如需开放投稿应补充 sanitize。

## 已知限制

- 无多用户、无评论、无 RSS（可按需追加）。
- 搜索为 `LIKE` 匹配标题与摘要，适合中小规模内容。
- 尚未接入 vue-tsc 类型检查（ESLint 与提交钩子已接入）。
- TypeScript 锁定 6.0.3（typescript-eslint 尚不支持 TS 7）。
