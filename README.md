<p align="center">
  <img src="./public/logo.svg" alt="lyblog logo" width="56" height="56" />
</p>

<h1 align="center">LYBlog · 蓝云博客</h1>

<p align="center">
  一个基于 <b>Nuxt 4 + SQLite</b> 的全栈个人博客：前台展示、内容管理、文件存储、阅读分析与运维日志都在同一个进程里。
</p>

<p align="center">
  <img alt="Nuxt" src="https://img.shields.io/badge/Nuxt-4.7.1-00DC82" />
  <img alt="Vue" src="https://img.shields.io/badge/Vue-3.5-42b883" />
  <img alt="Node" src="https://img.shields.io/badge/Node-%3E%3D24-339933" />
  <img alt="SQLite" src="https://img.shields.io/badge/SQLite-node%3Asqlite-003B57" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6.0-3178C6" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-409EFF" />
</p>

---

## 项目简介

lyblog 是一个**自包含**的个人博客系统：不需要外部数据库，不需要对象存储，不需要单独部署后端。一个 Node 进程、一个 `data/` 目录，就是全部运行环境。

它适合这样的场景：

- 想拥有一个完全属于自己的写作空间，而不是被平台规则推着走；
- 希望前台足够好看、后台足够顺手，但不想维护一套复杂的内容平台；
- 数据量以千、万计，SQLite 足够快，备份就是复制一个目录；
- 想看清楚「哪些文章真的被读完」，而不只是看到一个虚高的浏览量。

前台使用 **Nuxt UI 4 + Tailwind CSS**，后台使用 **Element Plus**；两端共享同一套 Nuxt 工程、同一套类型和同一份构建产物。

## 效果预览

> 截图来自本仓库自带的演示数据，运行 `node scripts/seed-demo.mjs` 即可复现。
> 图片较多，可点击查看原图。

| 首页 · Hero                                                                         | 首页 · 全部文章                                                                                     |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [![首页](./docs/screenshots/01-home-hero.png)](./docs/screenshots/01-home-hero.png) | [![首页文章列表](./docs/screenshots/02-home-articles.png)](./docs/screenshots/02-home-articles.png) |

| 文章详情                                                                                          | 分类与标签                                                                                  |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| [![文章详情](./docs/screenshots/03-article-detail.png)](./docs/screenshots/03-article-detail.png) | [![分类与标签](./docs/screenshots/04-categories.png)](./docs/screenshots/04-categories.png) |

| 相册                                                                          | 关于                                                                        |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [![相册](./docs/screenshots/05-albums.png)](./docs/screenshots/05-albums.png) | [![关于](./docs/screenshots/06-about.png)](./docs/screenshots/06-about.png) |

| 后台首页                                                                                            | 热门分析                                                                                            |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [![后台首页](./docs/screenshots/07-admin-dashboard.png)](./docs/screenshots/07-admin-dashboard.png) | [![热门分析](./docs/screenshots/08-admin-analytics.png)](./docs/screenshots/08-admin-analytics.png) |

| 文章管理                                                                                          | 日志管理                                                                                  |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [![文章管理](./docs/screenshots/09-admin-articles.png)](./docs/screenshots/09-admin-articles.png) | [![日志管理](./docs/screenshots/10-admin-logs.png)](./docs/screenshots/10-admin-logs.png) |

## 功能特性

### 前台

- **首页**：全屏 Hero（头像、昵称、个签、统计、社交入口）+ 作者卡 + 搜索 + 热门文章 + 全部文章两列卡片；
- **文章列表**：首页即全部文章，支持关键词搜索与分页，默认每页 20 条；
- **文章详情**：封面头图、正文排版、自动目录、上一篇 / 下一篇、阅读进度环；
- **阅读体验**：后台可开启打字机效果并设置输出速度（字/秒），正文逐字输出、图片依次淡入；
- **分类与标签**：单表多级分类、标签聚合与文章筛选；
- **相册**：瀑布流照片墙，支持灯箱预览与左右切换；
- **友链 / 关于**：友链卡片、作者信息、技术栈、联系方式；
- **联系方式复制**：邮箱、微信点击复制，GitHub / 微博 / X 外链跳转；
- **SEO**：按页面生成标题、描述、OG、JSON-LD、`sitemap.xml`、`rss.xml`、`robots.txt`；
- **暗色模式**：跟随系统或手动切换，前后台各自适配。

### 后台

- **密码访问**：单一管理员密码 + HMAC 签名 Cookie，没有用户表与角色表；登录带图形验证码（单次有效、5 分钟过期）；
- **仪表盘**：文章 / 访问 / 分类 / 媒体统计、产出趋势、阅读排行、最近更新；
- **热门分析**：独立页面，展示阅读会话、独立 IP、平均进度、完读率、时长、进度分布、7 日趋势、TOP 10 与分类占比；
- **文章管理**：Nuxt UI Editor 富文本（全屏、斜杠命令、拖拽手柄、本地图片上传）、封面 / 摘要 / 分类 / 多标签 / 置顶 / 草稿与发布；封面支持 AI 生成（文本模型写提示词 → Agnes Image 2.5 Flash 出图 → 自动转 1600×900 WebP），用户上传封面同样强制 WebP；
- **分类管理**：单表多级分类，树形表格 + 子级快捷添加；
- **标签管理**：颜色标记、文章数统计；
- **友链管理**：显示开关、排序、头像上传；
- **相册管理**：多图上传、设为封面、改名与排序；
- **文件管理**：分片上传、内容哈希去重、复制链接、类型白名单；
- **日志管理**：请求 / 登录 / 操作三类日志、状态码与操作类型分布、IP 归属地地图、热门路径；
- **站点设置**：站点名 / 标题 / Logo / favicon / 关键词 / 描述 / 页脚 / 备案 / 上线日期 / 全局 CSS 与 JS；
- **表格 tooltip**：所有后台表格中因宽度被截断的内容，鼠标移入即可查看完整文本。

### 阅读行为分析

这不是简单的 `views + 1`。每篇文章的阅读行为按「文章 + 访问会话」收敛为一条记录：

- 记录**最大阅读进度**（0–100%）与**累计活跃时长**；
- 只统计标签页可见时的时长，切到后台不计时；
- 滚动进度节流，每 5 秒上报一次；
- 页面隐藏 / 离开时用 `pagehide + sendBeacon` 补报，不依赖不可靠的 `beforeunload` 异步请求；
- 服务端 `UPSERT`，重复上报天然幂等，不会把表撑爆；
- 后台按「读者数 + 平均进度 + 阅读时长」计算综合热度，而不是只看浏览量。

## 技术栈

| 分层    | 选型                                                         |
| ------- | ------------------------------------------------------------ |
| 框架    | Nuxt `4.7`（Vue `3.5` / Nitro / Vite `8`）                   |
| 前台 UI | Nuxt UI `4`、Tailwind CSS `4`、Lucide 图标                   |
| 后台 UI | Element Plus `2.14`、ECharts `6`                             |
| 数据库  | SQLite，使用 Node 内置 `node:sqlite`，无需原生编译           |
| 富文本  | Nuxt UI Editor（Tiptap 3 内核）                              |
| 文件    | 本地磁盘 `data/uploads`，按年月分目录；`sharp` 处理图片      |
| 鉴权    | 单一访问密码 + HMAC 签名 Cookie                              |
| 动效    | GSAP、CSS 动画                                               |
| 工程化  | TypeScript、ESLint、Prettier、Husky、lint-staged、commitlint |

## 快速开始

### 环境要求

- **Node.js** `>= 24`（使用内置 `node:sqlite`）
- **pnpm** `12+`

### 安装与启动

```bash
# 1. 安装依赖
pnpm install

# 2. 准备环境变量
cp .env.example .env
#    按需设置 NUXT_ADMIN_PASSWORD（留空即免密）与 NUXT_SESSION_SECRET

# 3. 启动开发服务器
pnpm dev
```

- 前台：<http://localhost:3000>
- 后台：<http://localhost:3000/admin/login>

首次启动会自动创建 `data/lyblog.db` 并写入基础演示数据。若未设置 `NUXT_ADMIN_PASSWORD`（或留空），后台视为**免密访问**，打开 `/admin` 即可进入；公网部署务必设置强密码。

### 可选：补充演示数据

```bash
node scripts/seed-demo.mjs
```

脚本会补齐 12 篇演示文章、3 个分类、7 个标签、2 个相册与 100+ 条阅读行为，可重复执行，不会删除你已有的文章。

## 环境变量

| 变量                   | 说明                                                                                             | 默认                      |
| ---------------------- | ------------------------------------------------------------------------------------------------ | ------------------------- |
| `NUXT_ADMIN_PASSWORD`  | 后台访问密码，留空则免密访问                                                                     | 空（免密，仅限本地/内网） |
| `NUXT_SESSION_SECRET`  | Cookie 签名密钥                                                                                  | 内置开发值，务必覆盖      |
| `NUXT_DATA_DIR`        | 数据库与上传目录                                                                                 | `./data`                  |
| `NUXT_PUBLIC_SITE_URL` | 对外访问地址（SEO / sitemap）                                                                    | `http://localhost:3000`   |
| `NUXT_TRUST_PROXY`     | 部署在 nginx 等可信反向代理后时设 `true`，才会从 `X-Forwarded-For` / `X-Real-IP` 取真实客户端 IP | `false`                   |

> `NUXT_TRUST_PROXY` 默认关闭是出于安全考虑（代理头可被客户端伪造）。不开启时日志里的 IP 会是代理地址
> （如同机 nginx 时全是 `127.0.0.1` / `::1`），登录失败限流也会按代理地址计数。开启后请按下方「反向代理」一节
> 配置 nginx，务必用 `$remote_addr` **覆盖** `X-Forwarded-For`，而不是 `$proxy_add_x_forwarded_for` 追加。

## 常用脚本

```bash
pnpm dev            # 开发
pnpm build          # 生产构建
pnpm preview        # 预览构建产物
pnpm lint           # ESLint
pnpm format         # Prettier
node scripts/seed-demo.mjs   # 补充演示数据
```

## 目录结构

```text
lyblog/
├─ app/                          # Nuxt 4 应用源码（srcDir）
│  ├─ pages/                     # 前台页面 + /admin 后台页面
│  ├─ components/                # 通用组件与后台组件
│  ├─ composables/               # 站点数据、阅读行为采集、后台标签页等
│  ├─ layouts/                   # default / admin 两套布局
│  ├─ api/                       # 前端请求封装
│  ├─ utils/                     # 图表主题、运行时间格式化等
│  └─ assets/css/main.css        # 主题令牌、正文排版、Element Plus 边界修正
├─ server/
│  ├─ api/auth/                  # 登录 / 登出 / 会话
│  ├─ api/public/                # 公开只读接口 + 阅读行为上报
│  ├─ api/admin/                 # 后台增删改查、上传、设置、分析
│  ├─ routes/uploads/            # 上传文件读取（带路径越界校验）
│  ├─ routes/sitemap.xml         # SEO 资源
│  └─ utils/                     # SQLite、鉴权、上传、内容查询、行为聚合
├─ shared/types/                 # 前后端共用类型
├─ scripts/seed-demo.mjs         # 演示数据脚本
├─ docs/screenshots/             # README 效果图
├─ data/                         # 运行期数据（已 gitignore）
└─ nuxt.config.ts
```

### 数据表

`categories`、`articles`、`tags`、`article_tags`、`links`、`albums`、`photos`、`files`、`settings`、`request_logs`、`login_logs`、`operation_logs`、`article_behaviors`。

其中 `article_behaviors` 是阅读分析的核心：

```sql
CREATE TABLE article_behaviors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  article_id INTEGER NOT NULL,
  session_id TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  progress INTEGER NOT NULL DEFAULT 0,
  duration INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (article_id, session_id)
);
```

## 数据与备份

```bash
# 备份：整个 data 目录复制走即可（数据库 + 所有上传文件）
cp -r data backup-$(date +%F)
```

数据库开启 WAL，运行中也可安全复制（建议连同 `-wal`、`-shm` 一起）。

### 日志保留与备份

- **在线日志**：HTTP 请求 / 登录 / 操作三张日志表**各自最多保留最新 10000 条**（默认值），超出自动清理，
  避免被扫描 / 刷量刷爆；后台「日志管理 → 日志设置」可调整（范围 100 ~ 1000000）。
- **每日备份**：每天 00:00 自动把昨日日志打包为 `data/log-backup/YYYY-MM-DD-logs.tar.gz`，
  解压后是 `<日期>-logs/` 目录，内含 4 个英文名文本文件：`runtime.log`（运行日志）、`request.log`
  （HTTP 请求日志）、`operation.log`（操作日志）、`login.log`（登录日志）。
- **保留期限**：备份只保留最近 **7 天**，更早的自动删除。
- **运行日志**：应用运行期输出（console 日志）按天写入 `data/logs/runtime-YYYY-MM-DD.log`，
  **不存数据库**；当天结束后随每日备份打入 `runtime.log`，在线文件同样只保留最近 7 天。

## 生产部署

```bash
pnpm build

NUXT_ADMIN_PASSWORD='strong-password' \
NUXT_SESSION_SECRET='random-long-string' \
NUXT_PUBLIC_SITE_URL='https://your-domain.com' \
NUXT_TRUST_PROXY=true \
PORT=3000 node .output/server/index.mjs
```

- `data/` 需挂载为持久卷（数据库、上传文件、geo 归属地库都在这里）；
- 反向代理需放行 `/uploads/**` 与 `/api/**`；
- 建议在反向代理层开启 HTTPS 与 gzip / brotli；
- 直接 `node` 启动不会自动读 `.env` 文件：可用 `node --env-file=.env .output/server/index.mjs`，
  或通过 PM2 / systemd / 面板的环境变量传入。

### 反向代理（nginx）

部署在 nginx 等反向代理之后时，需同时做两件事，否则日志 / 限流里的客户端 IP 会全是代理地址（如 `127.0.0.1`）：

1. **进程环境变量设 `NUXT_TRUST_PROXY=true`**（否则应用不信任任何代理头，只记 socket 来源地址）；
2. **nginx 用 `$remote_addr` 覆盖 `X-Forwarded-For`**，不要用 `$proxy_add_x_forwarded_for` 追加——
   应用取 `X-Forwarded-For` 第一段，追加写法会把客户端自带的伪造值留在最左边：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    # 覆盖而非追加：防止客户端伪造 X-Forwarded-For 污染日志 / 绕过限流
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

> 只有在本机 / 内网可信代理后面才开启 `NUXT_TRUST_PROXY`；直接暴露 Node 端口时保持 `false`，
> 否则任何人都能通过伪造 `X-Forwarded-For` 冒充任意 IP。

## 设计取舍

- **密码而不是用户系统**：一个人写博客，权限模型只需要「知道密码就能进」。服务端每个写接口都做签名校验，前端守卫只负责体验。
- **SQLite 而不是 Postgres**：数据量以千、万计，单文件便于迁移与备份；用 Node 内置驱动，避免 Windows 上的原生模块编译。
- **客户端 Nuxt UI / 后台 Element Plus**：前台需要统一视觉与 Tailwind 令牌；后台需要成熟表格、表单、弹层，两套各取所长。
- **阅读行为按会话收敛**：比「每 5 秒插一条」更省空间，也让完读率、平均时长这些指标不会被刷新和重复上报污染。
- **正文存 HTML**：编辑器产出 HTML，前台直接渲染。写入方只有管理员，不做额外富文本清洗；如需开放投稿应补充 sanitize。

## License

[MIT](./LICENSE) © 2026 LanYun
