# lyblog 开发规范（Nuxt 4 版）

> 来源：ima 知识库「前端开发代码规范 / Vue 前端开发」20 篇（Vue 3 + Vite 模板项目）
> 适配：本文档已将该规范逐条翻译到本项目的 Nuxt 4 语境。凡与原文不同的地方，都在正文中标注了「Nuxt 差异」；原文中不适用于本项目的条目列在附录 A。
> 定位：日常开发的仲裁依据。出现争议时以本文档为准；本文档未覆盖的，回查原知识库对应编号。

---

## 1. 环境与版本

### 1.1 硬性约束

| 项       | 约定                                                                 |
| -------- | -------------------------------------------------------------------- |
| Node.js  | 固定 24.x，由 `.nvmrc` + `package.json` 的 `engines` 双重锁定        |
| 包管理器 | 仅 pnpm，禁止 npm / yarn；`packageManager` 字段已锁定 `pnpm@12.26.0` |
| 锁文件   | `pnpm-lock.yaml` 必须提交入库，禁止 gitignore                        |
| 依赖版本 | 默认使用最新稳定版，不写死精确版本；仅在冲突时锁旧版并注明原因       |

### 1.2 当前技术基线

Nuxt 4.7 / Vue 3.5 / Nitro 2.14 / Vite 8.4 / TypeScript 6.0 / Tailwind 4（由 @nuxt/ui v4 驱动）/ Pinia 4 / Element Plus 2.14 / Tiptap 3 / ECharts 6 / Prettier 3 / ESLint 10。

> TypeScript 曾装 7.0.2，但 typescript-eslint 尚不支持 TS 7（会直接报错退出），按「版本策略」的例外条款锁定到 6.0.3，原因记录在附录 B；工具链支持后解除 `pnpm-workspace.yaml` 里的 override 即可。

### 1.3 命令

```bash
pnpm dev           # 开发服务器，默认 3000
pnpm build         # 生产构建
pnpm preview       # 预览构建产物
pnpm generate      # 静态生成
pnpm format        # Prettier 格式化全项目
pnpm format:check  # 只检查不写入（CI 用）
```

### 1.4 Nuxt 差异

原文用 `vue-tsc -b` 做类型检查，本项目 `tsconfig.json` 由 Nuxt 自动生成（指向 `.nuxt/` 下的四份配置），**禁止手写或改动 tsconfig 的 references**，需要调整类型行为时改 `nuxt.config.ts` 的 `typescript` 字段。

---

## 2. 目录结构

```
lyblog/
├── app/                        # Nuxt 4 的应用源码根目录（srcDir）
│   ├── app.vue                 # 根组件，只放 <NuxtLayout><NuxtPage />
│   ├── assets/css/main.css     # 全局样式入口（Tailwind 4 + 设计令牌）
│   ├── components/             # 自动导入组件，按领域分子目录
│   │   ├── base/               # 基础组件（BaseButton → 模板中写 <BaseButton>）
│   │   └── post/               # 领域组件（PostCard → <PostCard>）
│   ├── composables/            # useXxx，自动导入
│   ├── utils/                  # 纯函数，自动导入
│   ├── layouts/                # 布局（default.vue / admin.vue）
│   ├── middleware/             # 路由中间件
│   ├── pages/                  # 文件路由，一个文件一个页面
│   └── plugins/                # 仅在需要注入全局实例时使用
├── server/                     # Nitro 服务端
│   ├── api/                    # /api/* 接口，文件名即路由
│   ├── middleware/             # 服务端中间件（鉴权、日志）
│   └── utils/                  # 服务端工具，自动导入
├── shared/                     # 前后端共用类型与常量（Nuxt 4 新增）
├── public/                     # 静态资源，原样输出
├── docs/                       # 项目文档（本文件所在目录）
├── nuxt.config.ts              # 唯一的构建配置
├── .prettierrc / .prettierignore
└── pnpm-workspace.yaml         # pnpm 12 配置（allowBuilds 等）
```

### 2.1 职责边界

| 目录              | 放什么                               | 不放什么                            |
| ----------------- | ------------------------------------ | ----------------------------------- |
| `app/pages`       | 路由级页面，一个路由一个文件         | 可复用组件、业务工具函数            |
| `app/components`  | 跨页面复用的组件                     | 页面私有组件（就近放页面同目录）    |
| `app/composables` | 有状态逻辑（`useXxx`），可跨组件复用 | 纯函数（放 `utils`）、HTTP 请求本体 |
| `app/utils`       | 无状态纯函数，自动导入               | 含 `ref`/生命周期/副作用的逻辑      |
| `server/api`      | 对外接口，一个文件一个端点           | 页面渲染逻辑、UI 相关代码           |
| `shared`          | 前后端共用的类型、常量、校验函数     | 任何带副作用的代码                  |

### 2.2 Nuxt 差异

原文有 `src/main.ts`、`src/router/index.ts`、`src/App.vue`、`index.html`、`vite.config.ts`，本项目全部不存在：入口由 Nuxt 接管，路由由 `app/pages/` 文件系统生成，构建配置统一进 `nuxt.config.ts`。**不要手工创建 main.ts 或 router 实例**。

---

## 3. 命名约定

| 对象        | 规则                                    | 示例                                       |
| ----------- | --------------------------------------- | ------------------------------------------ |
| 页面文件    | kebab-case，与路由路径一致              | `pages/posts/[slug].vue` → `/posts/:slug`  |
| 组件文件    | PascalCase，至少两个单词                | `PostCard.vue`、`BaseButton.vue`           |
| composable  | `use` + PascalCase                      | `usePostList.ts`                           |
| Pinia store | 文件名 = store id，kebab/camel 统一小写 | `stores/user.ts` → `defineStore('user')`   |
| 服务端接口  | 资源名 + HTTP 方法后缀                  | `server/api/posts.get.ts`、`posts.post.ts` |
| 类型        | PascalCase，不加 `I`/`T` 前缀           | `PostSummary`、`ApiResponse<T>`            |
| 常量        | UPPER_SNAKE_CASE                        | `MAX_PAGE_SIZE`                            |
| CSS 变量    | `--ui-` 前缀（@nuxt/ui 令牌）           | `--ui-primary`                             |

**禁止**：单单词组件名（`Card.vue`、`List.vue`），会与 HTML 标签或第三方组件冲突。

---

## 4. 代码格式：Prettier

### 4.1 铁律

格式问题只由 Prettier 裁决，任何人不得靠手工对齐、也不得用 ESLint 管格式。三项不可覆盖：`semi: true`、`singleQuote: true`、`printWidth: 120`。

**禁止**在代码里用 `// prettier-ignore` 绕过格式（确有必要时需在 PR 里说明理由）。

### 4.2 配置文件

`.prettierrc`：

```json
{
  "semi": true,
  "singleQuote": true,
  "printWidth": 120,
  "tabWidth": 2,
  "useTabs": false,
  "trailingComma": "all",
  "arrowParens": "always",
  "endOfLine": "lf",
  "vueIndentScriptAndStyle": false,
  "htmlWhitespaceSensitivity": "css"
}
```

`.prettierignore` 已排除 `node_modules`、`.nuxt`、`.output`、`dist`、`public`、`pnpm-lock.yaml`。

### 4.3 执行时机

1. 保存即格式化：编辑器开启 `editor.formatOnSave`，并把 Prettier 设为默认 formatter。
2. 提交前：建议接入 lint-staged（见 14 章），只格式化暂存文件。
3. CI：`pnpm format:check` 必须通过，未格式化的代码不允许合并。

### 4.4 格式示例

```ts
// 正确：单引号、分号、尾逗号、120 列内换行
export function formatDate(value: Date, pattern = 'yyyy-MM-dd'): string {
  return value.toISOString().slice(0, 10);
}
```

```vue
<script setup lang="ts">
const props = defineProps<{ title: string }>();
</script>

<template>
  <h2 class="text-lg font-medium">{{ props.title }}</h2>
</template>
```

---

## 5. 注释规范

注释的第一原则：**解释「为什么」，不解释「是什么」**。代码能读出来的信息，一律不写进注释。

### 5.1 必须写

| 场景                        | 要求                                       |
| --------------------------- | ------------------------------------------ |
| 对外导出的函数 / composable | 一句话说明用途、参数含义、返回值的边界情况 |
| 非直观的取值或判断          | 写出业务背景或外部系统约束                 |
| 绕过某个限制的写法          | 写清限制来源，便于后来者判断能否删除       |
| 已知的临时方案              | `TODO` 标记，含责任人与处理条件            |

### 5.2 禁止

- 复述代码：`// 设置标题`、`// 循环数组`、`// 返回结果`
- 注释掉的死代码：要留就进 Git 历史
- 变更日志式注释：`// 2026-12-05 张三 修改了分页逻辑`
- 装饰性横幅：`// ======== 工具函数 ========`（文件超过 300 行、确需分节时除外）
- 未标记责任人的 `TODO` / `FIXME`

### 5.3 写法

```ts
// 正确：一句话说清约束，不重复代码语义
// 服务端分页上限 50，超出会被 Nitro 直接拒绝
const MAX_PAGE_SIZE = 50;

/**
 * 按标签过滤文章列表。
 * @param tags 为空时返回全部，匹配逻辑为「任一标签命中」
 */
export function filterByTags(posts: PostSummary[], tags: string[]): PostSummary[] {
  if (!tags.length) return posts;
  return posts.filter((post) => post.tags.some((tag) => tags.includes(tag)));
}

// TODO(lanyun): 接口支持游标分页后移除 offset 计算，2027-Q1 前
const offset = (page - 1) * size;
```

```ts
// 错误：全是废话
// 获取文章列表
const list = await getPosts();
// 判断是否为空
if (!list.length) {
  // 返回空数组
  return [];
}
```

### 5.4 数量与长度

- 单行注释不超过一行（120 列内），表达不完就抽函数或写块注释。
- 一个函数内注释不超过 3 处，超过通常说明该拆分了。
- 注释用中文，句末统一加句号；代码标识符、命令、路径保持原文。

### 5.5 各文件类型的注释语法

| 位置       | 语法                                     |
| ---------- | ---------------------------------------- |
| TS / JS    | `//` 单行，`/** */` 用于导出 API         |
| Vue 模板   | `<!-- 弹层只挂一个实例，移动端复用 -->`  |
| CSS        | `/* 与 @nuxt/ui 的 primary 对齐 */`      |
| 服务端接口 | 文件顶部用块注释写清入参、出参、鉴权要求 |

---

## 6. 自动导入

### 6.1 默认全部自动导入，禁止手写 import

Nuxt 已内置：Vue API、`useFetch`/`useAsyncData`/`useState`/`useRoute`/`useRouter`、`definePageMeta`、Pinia 的 `defineStore`/`storeToRefs`、VueUse 全部组合函数，以及 `app/composables`、`app/utils` 下的自有模块。

`@nuxt/ui` 组件以 `U` 前缀自动可用（`<UButton>`、`<UCard>`），Element Plus 经 `@element-plus/nuxt` 自动可用（`<ElButton>`、`ElMessage`）。

### 6.2 必须显式 import 的例外

- 类型：`import type { PostSummary } from '~/shared/types'`
- 第三方库：ECharts、Tiptap、工具库
- 非自动导入目录下的自有模块：`~/stores/*`、`~/server/*`
- Nitro 的 `defineEventHandler`（服务端文件内可用，但显式导入更清晰）

### 6.3 类型声明

`.nuxt/types/` 由 Nuxt 生成，**不要手改**，也不要提交到 Git（已在 `.gitignore`）。IDE 报「找不到 ref / useFetch」时，先执行 `pnpm dev` 或 `pnpm exec nuxt prepare` 重新生成类型。

---

## 7. 组件规范

### 7.1 SFC 结构顺序

固定为 `<script setup lang="ts">` → `<template>` → `<style>`（无样式则省略 `<style>`）。`<script setup>` 内顺序：类型定义 → `defineProps`/`defineEmits` → 组合式逻辑 → `defineExpose`。

### 7.2 硬性要求

- 只用 `<script setup lang="ts">`，禁止 Options API 与 `export default defineComponent`。
- props 用类型声明 + `withDefaults`，禁止运行时 `props: {}` 对象写法。
- 事件用 `defineEmits<{ submit: [payload: Form] }>()` 声明，禁止 `$emit('xxx')` 裸调用。
- 组件内不直接发请求，数据由页面或 composable 传入。
- 页面私有组件放在 `pages/` 同目录，跨页复用才提升到 `app/components`。

```vue
<script setup lang="ts">
interface Props {
  title: string;
  tags?: string[];
}

const props = withDefaults(defineProps<Props>(), { tags: () => [] });
const emit = defineEmits<{ select: [tag: string] }>();
</script>
```

---

## 8. 数据获取与状态

### 8.1 首屏数据必须走 useFetch / useAsyncData

```ts
// 正确：SSR 期间取数并注水，客户端不重复请求
const { data: posts, status, error } = await useFetch('/api/posts', { query: { page } });

// 错误：onMounted 里请求，SSR 输出为空，首屏闪白
onMounted(async () => {
  posts.value = await $fetch('/api/posts');
});
```

- 客户端交互触发的刷新用 `$fetch`。
- 需要延迟加载（非首屏）用 `useLazyFetch`。
- 同一份数据被多个组件使用，用 `useAsyncData` 的 key 复用。

### 8.2 Axios 的定位

原文以 Axios 为唯一请求层。本项目 **Axios 不作为默认请求方案**，仅在「需要统一拦截器的第三方 API」「文件上传进度」等场景使用，且必须封装在 `app/utils/` 下，禁止在组件里直接 `axios.get`。

### 8.3 状态选型

| 场景                                     | 方案                    |
| ---------------------------------------- | ----------------------- |
| 请求级、随页面生命周期结束的状态         | `useState`（SSR 安全）  |
| 跨页面共享的业务状态（用户、主题、草稿） | Pinia，一律 Setup Store |
| 需要持久化的少量字段                     | VueUse `useStorage`     |

Pinia 规范沿用原文：按领域拆分、store id 与文件名一致、异步请求只放在 action 中、解构用 `storeToRefs`。

```ts
// app/stores/user.ts
export const useUserStore = defineStore('user', () => {
  const profile = ref<UserProfile | null>(null);
  const isLoggedIn = computed(() => Boolean(profile.value));

  async function login(payload: LoginPayload) {
    profile.value = await $fetch('/api/auth/login', { method: 'POST', body: payload });
  }

  return { profile, isLoggedIn, login };
});
```

---

## 9. 样式规范

### 9.1 技术路线（Nuxt 差异，重要）

原文使用 Tailwind v3 + PostCSS + `tailwind.config.js`。本项目使用 **Tailwind 4（CSS-first）**，由 `@nuxt/ui` v4 内置驱动：

- 禁止安装 `@nuxtjs/tailwindcss`，禁止 `tailwind.config.js`、`postcss.config.js`。
- 设计令牌写在 CSS 的 `@theme` 中，组件主题色写在 `app.config.ts` 的 `ui` 字段。
- 全局样式入口统一为 `app/assets/css/main.css`，并在 `nuxt.config.ts` 的 `css` 中注册。

```css
/* app/assets/css/main.css */
@import 'tailwindcss';
@import '@nuxt/ui';

@theme {
  --font-sans: 'Noto Sans SC', system-ui, sans-serif;
}
```

### 9.2 优先级（沿用原文）

1. **Tailwind 工具类优先**：布局、间距、排版、颜色、响应式、伪类，能写类名就不写 CSS。
2. **作用域样式兜底**：确实无法用工具类表达（复杂 `@keyframes`、动态 `calc()`、多边形裁剪）时，写在 SFC 的 `<style scoped>` 中；需要 SCSS 时再安装 `sass`，不得引入全局样式文件。
3. **组件库内部样式不得用工具类强行覆盖**：调 Element Plus 走它的 CSS 变量（`--el-*`），调 @nuxt/ui 走 `--ui-*` 令牌。

判断标准：写样式前先问「这个效果能否用 class 完成」，能则不写任何自定义 CSS。

### 9.3 禁止

- 动态拼接类名（`class="text-" + color`），Tailwind 扫描不到会丢失样式；改用完整类名映射表。
- 在 `public/` 之外引入第三方 CSS 框架。
- 用 `!important` 解决优先级问题。

---

## 10. 组件库仲裁：@nuxt/ui 与 Element Plus

项目同时装了 `@nuxt/ui`（4.13）与 `Element Plus`（2.14）。两套体系并存必须有边界，否则主题变量、Reset、字号会互相污染。

| 区域                                | 使用                  | 说明                         |
| ----------------------------------- | --------------------- | ---------------------------- |
| 前台（首页、文章、标签、关于）      | `@nuxt/ui`（`U*`）    | 与 Tailwind 4 同源，主题统一 |
| 后台（`/admin` 下的编辑、管理表格） | Element Plus（`El*`） | 复杂表单、表格、弹层能力更全 |
| Tiptap 工具栏                       | 原生按钮 + Tailwind   | 不引入任何组件库             |

补充规则：

1. **同一个 `.vue` 文件内禁止混用两套组件**（迁移期需在 PR 中说明）。
2. 新增依赖优先选 `@nuxt/ui` 能覆盖的能力；Element Plus 不再新增使用面。
3. 主题色只在一处定义（`app.config.ts` 的 `ui.theme.colors.primary`），Element Plus 的 `--el-color-primary` 由该值派生，禁止各写一套色板。
4. Element Plus 必须按需导入（`@element-plus/nuxt` 已默认按需），禁止 `app.use(ElementPlus)` 全量注册。
5. 中文语言包属资源文件，不在自动导入范围：在 `app/app.vue` 用 `<ElConfigProvider :locale="zhCn">` 包裹 `<NuxtLayout>`，并显式 `import zhCn from 'element-plus/es/locale/lang/zh-cn'`。
6. 图标优先用 `@nuxt/icon`（`<Icon name="i-lucide-pen" />`）；确需在 Element Plus 组件内使用时才用 `@element-plus/icons-vue`，且必须显式 import。

---

## 11. 路由、SEO 与错误处理

### 11.1 路由

- 路由即文件：`app/pages/posts/index.vue` → `/posts`，`app/pages/posts/[slug].vue` → `/posts/:slug`。
- 页面元信息用 `definePageMeta`，禁止另建路由表：

```ts
definePageMeta({
  layout: 'default',
  middleware: 'auth',
  title: '文章列表',
});
```

- 跳转一律用 `<NuxtLink>`，禁止 `<a href>` 做站内跳转（会丢失预取与 SPA 过渡）。
- 需要鉴权的路由用 `app/middleware/auth.ts`，禁止在页面 `onMounted` 里判断登录态。

### 11.2 SEO

- 每个页面必须声明标题与描述，用 `useSeoMeta`：

```ts
useSeoMeta({
  title: '文章标题',
  description: '文章摘要，80 字以内',
  ogTitle: '文章标题',
  ogImage: cover,
});
```

- 站点级默认值配在 `nuxt.config.ts` 的 `app.head`。
- 社交分享图需额外启用渲染器（`npx nuxt-og-image enable takumi`），否则 `ogImage` 不生效。

### 11.3 错误处理

- 预期内的失败（404、无权限）用 `createError({ statusCode: 404, statusMessage: '文章不存在' })`。
- 全局错误页放 `app/error.vue`，只处理展示与返回动作。
- 组件内 `try/catch` 只做流程分支，提示与埋点集中在请求层。

---

## 12. 服务端规范（server/）

```ts
// server/api/posts.get.ts
export default defineEventHandler(async (event) => {
  const { page = 1, size = 10 } = getQuery(event);

  // 分页参数不可信，先收敛到安全区间
  const safeSize = Math.min(Number(size), MAX_PAGE_SIZE);
  const posts = await listPosts({ page: Number(page), size: safeSize });

  return { code: 0, data: posts };
});
```

硬性要求：

1. 文件名决定路由与方法（`.get.ts` / `.post.ts`），禁止在 handler 内 `switch (method)`。
2. 入参一律校验：`getQuery`、`readBody` 的返回值视为不可信。
3. 密钥、数据库连接只走 `runtimeConfig`，禁止在业务代码里读 `process.env`：

```ts
// nuxt.config.ts
runtimeConfig: {
  databaseUrl: '',            // 仅服务端可见
  public: { apiBase: '/api' } // 客户端可见
}
```

4. 错误统一 `createError`，禁止把堆栈或原始异常信息返回给客户端。
5. 服务端代码不得 import 任何 `app/` 下的 Vue 组件或浏览器 API（`window`、`localStorage`）。

---

## 13. 富文本与图表（项目特有）

### 13.1 Tiptap

- 只允许在编辑器页面使用，编辑器组件放 `app/components/editor/`，并通过 `defineAsyncComponent` 或 `Lazy` 前缀延迟加载。
- 编辑器实例不得放在 Pinia 中（不可序列化），用 `shallowRef` 持有。
- 扩展注册集中在一个 `useEditorExtensions()` 中，禁止每个页面各写一份。
- 内容以 JSON 为主存格式，Markdown 仅用于导入导出（`@tiptap/markdown`）。

### 13.2 ECharts

- 通过 `nuxt-echarts` 按需注册图表与组件，禁止全量引入 `echarts`。
- 图表组件必须包在 `<ClientOnly>` 内，避免 SSR 阶段访问 DOM。
- 容器高度必须显式设置，否则不渲染。

---

## 14. Git 提交与协作

### 14.1 提交格式

```
<type>(<scope>): <subject>
```

- 首行不超过 100 字符，subject 用中文祈使句、结尾不加句号。
- type：`feat` `fix` `docs` `style` `refactor` `perf` `test` `build` `ci` `chore` `revert`。
- scope 使用本项目词表：`pages` `components` `server` `stores` `composables` `ui` `seo` `deps` `config`。
- 破坏性变更在 footer 写 `BREAKING CHANGE:`，首行可加 `!`。

示例：

```
feat(pages): 新增文章详情页目录锚点
fix(server): 修复分页参数未收敛导致的越界查询
build(deps): 升级 @nuxt/ui 至 4.13
```

### 14.2 前置校验（建议接入，当前未配置）

```bash
pnpm add -D husky lint-staged
# .husky/pre-commit → pnpm lint-staged
# lint-staged.config.cjs:
#   '*.{ts,vue}': ['prettier --write']
#   '*.{css,md,json}': ['prettier --write']
```

- 禁止 `git commit --no-verify` 绕过检查。
- 钩子命令必须走 `pnpm`，保证 Windows / macOS 行为一致。
- CI 中增加 `pnpm format:check`。

### 14.3 分支模型（沿用原文）

`main`（生产，受保护）← `release/*`、`hotfix/*`；`develop`（集成）；`feature/*` 从 develop 切出。

---

## 15. 性能硬约束

| 等级 | 约定                                                          |
| ---- | ------------------------------------------------------------- |
| 🔴   | 图片一律用 `<NuxtImg>`，禁止裸 `<img>`；非 icon 图片用 WebP   |
| 🔴   | 列表渲染必须提供稳定唯一 key，禁止用 index                    |
| 🔴   | `v-for` 与 `v-if` 不得同元素                                  |
| 🔴   | 删除首屏不需要的第三方库，重型依赖（ECharts、Tiptap）动态导入 |
| 🔴   | 模板中不写复杂表达式，抽 `computed`                           |
| 🟡   | 列表 > 500 条使用虚拟滚动                                     |
| 🟡   | 静态内容用 `v-once`，长列表用 `v-memo`                        |
| 🟡   | 图表、编辑器等纯客户端组件用 `<ClientOnly>` 或 `Lazy` 前缀    |
| 🟡   | 缓存策略交给 `routeRules`（见下），不在组件内手写缓存         |

```ts
// nuxt.config.ts：静态页预渲染 + 接口缓存
routeRules: {
  '/': { prerender: true },
  '/posts/**': { isr: 3600 },
  '/api/posts/**': { cache: { maxAge: 60 } },
}
```

事件监听统一用 VueUse `useEventListener`，禁止裸 `addEventListener` 不解绑。防抖、节流、本地存储同理，先查 VueUse（`useDebounceFn`、`useStorage`）再考虑手写。

---

## 16. 验收清单

- [ ] Node 24 环境下 `pnpm install && pnpm dev` 正常启动
- [ ] `pnpm format` / `pnpm format:check` 通过
- [ ] `.prettierrc` 含 `semi` / `singleQuote` / `printWidth` 三项
- [ ] `pnpm-lock.yaml` 已入库，未写死精确依赖版本
- [ ] 页面全部在 `app/pages/`，无手写路由表
- [ ] 首屏数据走 `useFetch` / `useAsyncData`，无 `onMounted` 拉首屏
- [ ] 组件仅 `<script setup lang="ts">`，props/emits 有类型
- [ ] 同一文件未混用 `U*` 与 `El*` 组件
- [ ] 无 `tailwind.config.js` / `postcss.config.js`
- [ ] 图片使用 `<NuxtImg>`，站内跳转使用 `<NuxtLink>`
- [ ] 每个页面有 `useSeoMeta`
- [ ] 服务端无 `process.env` 直读，密钥走 `runtimeConfig`
- [ ] 提交信息符合 Conventional Commits
- [ ] 注释只解释原因，无死代码与无主 `TODO`

---

## 附录 A：与原始知识库条目的映射

| 原文条目             | 本项目落点 | 变更说明                                                 |
| -------------------- | ---------- | -------------------------------------------------------- |
| 00 版本策略          | 1.1 / 1.2  | Node 24 与 pnpm 保持一致；版本基线改为 Nuxt 4 栈         |
| 01 快速开始          | 1.3        | 命令改为 Nuxt 脚本，无 5173 端口                         |
| 02 项目结构          | 2          | `src/` → `app/` + `server/` + `shared/`                  |
| 03 Node 24           | 1.1        | 保留 Node 24 锁定；Type Stripping 结论不适用             |
| 04 Vite 配置         | 2          | `vite.config.ts` 不存在，统一进 `nuxt.config.ts`         |
| 05 TypeScript        | 1.4        | tsconfig 由 Nuxt 生成，禁止手写 references               |
| 06 自动导入          | 6          | unplugin 配置删除，Nuxt 内置自动导入                     |
| 07 Vue Router        | 11.1       | 路由表删除，改为文件路由 + `definePageMeta`              |
| 08 Pinia             | 8.3        | 保留 Setup Store；新增 `useState` 选型边界               |
| 09 Element Plus      | 10         | 从「唯一组件库」降为「后台专用」                         |
| 10 Tailwind v3       | 9.1        | v3 PostCSS → v4 CSS-first，preflight 冲突自然消失        |
| 11 Axios 封装        | 8.2        | 从默认请求层降为特定场景工具                             |
| 12 VueUse            | 6.1        | 内置自动导入，用法不变                                   |
| 13 ESLint/Prettier   | 4          | 只保留 Prettier；ESLint 暂未接入，见附录 B               |
| 14 Git 提交          | 14.1       | scope 词表按本项目重写                                   |
| 15 Husky/lint-staged | 14.2       | 方案保留，标记为待接入                                   |
| 16 版本发布          | 14.1       | 未接入 release-it，暂不约束                              |
| 17 FAQ               | 1.4 / 4.3  | 环境类问题保留，自动导入类改为 Nuxt 排查路径             |
| 18 性能规范          | 15         | 路由懒加载改为按需 + `routeRules`；新增 NuxtImg/NuxtLink |

## 附录 B：落地状态

| 事项                | 状态                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------- |
| Prettier 配置与脚本 | ✅ 已落地（`pnpm format` 可用）                                                          |
| Node 24 锁定        | ✅ 已落地（`.nvmrc` + `engines` + `engine-strict`）                                      |
| 开发规范文档        | ✅ 本文件                                                                                |
| ESLint              | ✅ 已接入 `@nuxt/eslint`（`eslint.config.mjs`，stylistic 关闭、格式交给 Prettier）       |
| husky + lint-staged | ✅ 已接入：pre-commit 跑 lint-staged，commit-msg 跑 commitlint                           |
| Tailwind 4 样式入口 | ✅ 已落地 `app/assets/css/main.css`，`@nuxtjs/tailwindcss` 已移除                        |
| 客户端 Nuxt UI      | ✅ 已落地，主题色在 `app/app.config.ts`（primary: blue，neutral: slate）                 |
| 后台 Element Plus   | ✅ 已落地，主色由 `main.css` 的 `html:root` 变量覆盖为同一蓝                             |
| TypeScript 版本     | ⚠️ 由 7.0.2 锁到 6.0.3：typescript-eslint 不支持 TS 7，见 `pnpm-workspace.yaml` override |
| 类型检查（vue-tsc） | ⏸ 未接入：TS 6 下可接入，但需先确认 vue-tsc 与 Nuxt 4 的兼容性                           |
