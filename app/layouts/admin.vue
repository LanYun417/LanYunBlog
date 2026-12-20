<script setup lang="ts">
import { logoutApi, useSiteApi } from '~/api';
import zhCn from 'element-plus/es/locale/lang/zh-cn';

const route = useRoute();
const { tabs, addTab, closeTab, closeOthers, closeSide } = useAdminTabs();

/** 后台侧栏的品牌信息跟随站点设置，避免改名后两处不一致 */
const { data: siteData } = await useSiteApi();
const brandName = computed(() => siteData.value?.site?.title || siteData.value?.site?.name || '蓝云博客');

/** 右上角显示作者头像与昵称（与「关于我」保持一致），无头像时回退到昵称首字 */
const authorAvatar = computed(() => siteData.value?.author?.avatar || '');
const authorName = computed(() => siteData.value?.author?.nickname || '管理员');
const authorInitial = computed(() => authorName.value.trim().slice(0, 1).toUpperCase() || 'LY');

const { width } = useWindowSize();
const isMobile = computed(() => width.value < 768);
const collapsed = ref(false);
const drawerOpen = ref(false);

/** 侧栏宽度：移动端固定抽屉宽度，桌面端在 210 / 64 之间切换 */
const sidebarWidth = computed(() => (isMobile.value ? 210 : collapsed.value ? 64 : 210));

/** 跨断点时收起抽屉，避免桌面端残留遮罩 */
watch(isMobile, (mobile) => {
  if (!mobile) drawerOpen.value = false;
});

const menus = [
  {
    // 单页分组会渲染成独立菜单项，不显示父级，也不会出现子菜单
    title: '首页',
    items: [{ path: '/admin', title: '首页', icon: 'i-lucide-home' }],
  },
  {
    title: '数据与日志',
    items: [
      { path: '/admin/analytics', title: '热门分析', icon: 'i-lucide-trending-up' },
      { path: '/admin/logs', title: '日志管理', icon: 'i-lucide-scroll-text' },
    ],
  },
  {
    title: '内容',
    items: [
      { path: '/admin/articles', title: '文章管理', icon: 'i-lucide-file-text' },
      { path: '/admin/categories', title: '分类管理', icon: 'i-lucide-folder-tree' },
      { path: '/admin/tags', title: '标签管理', icon: 'i-lucide-tags' },
    ],
  },
  {
    title: 'AI',
    items: [{ path: '/admin/chat', title: 'AI 对话', icon: 'i-lucide-message-square-text' }],
  },
  {
    title: '资源',
    items: [
      { path: '/admin/albums', title: '照片管理', icon: 'i-lucide-images' },
      { path: '/admin/files', title: '文件管理', icon: 'i-lucide-folder-open' },
    ],
  },
  {
    title: '站点',
    items: [
      { path: '/admin/links', title: '友链管理', icon: 'i-lucide-link' },
      { path: '/admin/about', title: '关于我', icon: 'i-lucide-user-round' },
      { path: '/admin/settings', title: '站点设置', icon: 'i-lucide-settings' },
    ],
  },
];

const activeMenu = computed(() => {
  if (route.path.startsWith('/admin/articles')) return '/admin/articles';
  if (route.path.startsWith('/admin/albums')) return '/admin/albums';
  return route.path;
});

/** 供标签栏搜索使用的菜单清单，与侧栏同源 */
const menuItems = computed(() =>
  menus.flatMap((group) =>
    group.items.map((item) => ({
      path: item.path,
      title: item.title,
      icon: item.icon,
      group: group.title,
    })),
  ),
);

const currentTitle = computed(() => (route.meta.title as string) || '首页');
const currentGroup = computed(() => (route.meta.group as string) || '');

watch(
  () => route.fullPath,
  () => {
    addTab();
    drawerOpen.value = false;
  },
  { immediate: true },
);

async function logout(): Promise<void> {
  await logoutApi();
  await navigateTo('/admin/login');
}

/** 标签页右键菜单状态 */
const tabMenu = ref<{ x: number; y: number; path: string } | null>(null);

function openTabMenu(event: MouseEvent, path: string): void {
  tabMenu.value = { x: event.clientX, y: event.clientY, path };
}

function closeTabMenu(): void {
  tabMenu.value = null;
}

function closeFromMenu(path: string): void {
  closeTab(path);
  closeTabMenu();
}

function closeOthersFromMenu(path: string): void {
  closeOthers(path);
  closeTabMenu();
}

function closeSideFromMenu(path: string, side: 'left' | 'right'): void {
  closeSide(path, side);
  closeTabMenu();
}

function closeAll(): void {
  for (const tab of [...tabs.value]) {
    if (tab.path !== '/admin') closeTab(tab.path);
  }
  closeTabMenu();
  if (route.path !== '/admin') void navigateTo('/admin');
}

/** 右键目标标签左侧/右侧是否还有可关闭的标签 */
const hasLeftTabs = computed(() => {
  if (!tabMenu.value) return false;
  const index = tabs.value.findIndex((tab) => tab.path === tabMenu.value?.path);
  return tabs.value.some((tab, i) => i < index && tab.path !== '/admin');
});

const hasRightTabs = computed(() => {
  if (!tabMenu.value) return false;
  const index = tabs.value.findIndex((tab) => tab.path === tabMenu.value?.path);
  return tabs.value.some((tab, i) => i > index && tab.path !== '/admin');
});

// 点击任意处或按 Esc 收起右键菜单
useEventListener(window, 'click', closeTabMenu);
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (event.key === 'Escape') closeTabMenu();
});

/** 全屏切换（zyf Navbar 右侧同款） */
const isFullscreen = ref(false);
async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await document.documentElement.requestFullscreen();
    }
    isFullscreen.value = !isFullscreen.value;
  } catch {
    // 浏览器拒绝（如非用户手势或权限策略）时静默
  }
}

/** 桌面端折叠；移动端开合抽屉 */
function toggleSidebar(): void {
  if (isMobile.value) {
    drawerOpen.value = !drawerOpen.value;
    return;
  }
  collapsed.value = !collapsed.value;
}

/** 表格单元格通用 tooltip：只对真正被宽度截断的单元格生效 */
const cellTip = reactive({ visible: false, text: '', x: 0, y: 0, above: false });

function overflowedCell(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null;
  const cell = target.closest<HTMLElement>('.el-table .cell');
  if (!cell) return null;
  const nodes = [cell, ...cell.querySelectorAll<HTMLElement>('*')];
  return nodes.some((node) => node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1) ? cell : null;
}

function positionCellTip(x: number, y: number): void {
  const maxWidth = Math.min(460, window.innerWidth - 24);
  cellTip.x = Math.max(12, Math.min(x + 14, window.innerWidth - maxWidth - 12));
  cellTip.y = y;
  cellTip.above = y > window.innerHeight * 0.6;
}

function hideCellTip(): void {
  cellTip.visible = false;
}

function onCellMouseOver(event: MouseEvent): void {
  const cell = overflowedCell(event.target);
  const text = cell?.innerText.trim() ?? '';
  if (!cell || !text) {
    hideCellTip();
    return;
  }
  cellTip.text = text;
  cellTip.visible = true;
  positionCellTip(event.clientX, event.clientY);
}

function onCellMouseMove(event: MouseEvent): void {
  if (cellTip.visible) positionCellTip(event.clientX, event.clientY);
}

function onCellMouseOut(event: MouseEvent): void {
  if (!(event.target instanceof HTMLElement)) return;
  const cell = event.target.closest<HTMLElement>('.el-table .cell');
  if (!cell) return;
  if (event.relatedTarget instanceof Node && cell.contains(event.relatedTarget)) return;
  hideCellTip();
}

useEventListener(document, 'mouseover', onCellMouseOver);
useEventListener(document, 'mousemove', onCellMouseMove);
useEventListener(document, 'mouseout', onCellMouseOut);
useEventListener(document, 'scroll', hideCellTip, true);
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <div class="admin-root flex h-screen overflow-hidden bg-(--el-bg-color-page)">
      <Transition
        enter-active-class="transition-opacity duration-200"
        enter-from-class="opacity-0"
        leave-active-class="transition-opacity duration-150"
        leave-to-class="opacity-0"
      >
        <div v-if="isMobile && drawerOpen" class="fixed inset-0 z-30 bg-black/40" @click="drawerOpen = false" />
      </Transition>

      <aside
        class="admin-sidebar fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col overflow-hidden border-r border-(--el-border-color-light) bg-(--el-bg-color) shadow-[4px_0_12px_rgb(0_0_0/8%)] transition-[width,transform] duration-300 md:static"
        :style="{ width: `${sidebarWidth}px` }"
        :class="isMobile && !drawerOpen ? '-translate-x-full' : 'translate-x-0'"
      >
        <NuxtLink
          to="/admin"
          class="flex h-12.5 shrink-0 items-center justify-center gap-2.5 overflow-hidden select-none"
        >
          <img src="/logo-mark.svg" alt="LY" class="h-6 w-6 shrink-0" />
          <span
            v-show="!collapsed || isMobile"
            class="whitespace-nowrap bg-linear-to-r from-(--el-color-primary) to-indigo-500 bg-clip-text text-[16px] font-bold tracking-[0.5px] text-transparent"
            >{{ brandName }}</span
          >
        </NuxtLink>

        <ElScrollbar class="min-h-0 flex-1">
          <ElMenu
            :default-active="activeMenu"
            :collapse="collapsed && !isMobile"
            :collapse-transition="false"
            unique-opened
            router
            class="admin-menu border-0"
          >
            <template v-for="group in menus" :key="group.title">
              <ElMenuItem v-if="group.items.length === 1" :index="group.items[0]?.path ?? group.title">
                <ElIcon><UIcon :name="group.items[0]?.icon ?? ''" class="h-4 w-4" /></ElIcon>
                <template #title>{{ group.items[0]?.title }}</template>
              </ElMenuItem>

              <ElSubMenu v-else :index="group.title">
                <template #title>
                  <ElIcon><UIcon :name="group.items[0]?.icon ?? ''" class="h-4 w-4" /></ElIcon>
                  <span>{{ group.title }}</span>
                </template>
                <ElMenuItem v-for="item in group.items" :key="item.path" :index="item.path">
                  <ElIcon><UIcon :name="item.icon" class="h-4 w-4" /></ElIcon>
                  <template #title>{{ item.title }}</template>
                </ElMenuItem>
              </ElSubMenu>
            </template>
          </ElMenu>
        </ElScrollbar>
      </aside>

      <div class="flex min-w-0 flex-1 flex-col">
        <header class="relative shrink-0 bg-(--el-bg-color)" :class="isMobile ? 'z-10' : 'z-50'">
          <div
            class="flex h-12.5 items-center justify-between border-b border-(--el-border-color-light) px-3 shadow sm:px-4"
          >
            <div class="flex min-w-0 items-center gap-2 sm:gap-3">
              <ElButton text class="px-1.5!" :aria-label="isMobile ? '打开菜单' : '折叠菜单'" @click="toggleSidebar">
                <ElIcon>
                  <UIcon
                    :name="
                      isMobile ? 'i-lucide-menu' : collapsed ? 'i-lucide-panel-left-open' : 'i-lucide-panel-left-close'
                    "
                    class="h-4.5 w-4.5"
                  />
                </ElIcon>
              </ElButton>

              <ElBreadcrumb separator="/" class="min-w-0 truncate text-[13px]">
                <ElBreadcrumbItem :to="{ path: '/admin' }">首页</ElBreadcrumbItem>
                <ElBreadcrumbItem v-if="currentGroup" class="hidden sm:inline-flex">{{
                  currentGroup
                }}</ElBreadcrumbItem>
                <ElBreadcrumbItem v-if="currentTitle !== '首页'">{{ currentTitle }}</ElBreadcrumbItem>
              </ElBreadcrumb>
            </div>

            <div class="flex shrink-0 items-center gap-1 sm:gap-2">
              <ElTooltip :content="isFullscreen ? '退出全屏' : '全屏切换'" placement="bottom">
                <ElButton
                  text
                  class="px-1.5! text-(--el-text-color-secondary)!"
                  :aria-label="isFullscreen ? '退出全屏' : '全屏切换'"
                  @click="toggleFullscreen"
                >
                  <ElIcon>
                    <UIcon :name="isFullscreen ? 'i-lucide-shrink' : 'i-lucide-expand'" class="h-4.5 w-4.5" />
                  </ElIcon>
                </ElButton>
              </ElTooltip>

              <AdminThemeToggle />
              <ElTooltip content="访问站点" placement="bottom">
                <ElButton
                  text
                  class="px-1.5! text-(--el-text-color-secondary)!"
                  aria-label="访问站点"
                  @click="navigateTo('/', { open: { target: '_blank' } })"
                >
                  <ElIcon><UIcon name="i-lucide-external-link" class="h-4.5 w-4.5" /></ElIcon>
                </ElButton>
              </ElTooltip>

              <ElDropdown trigger="click" @command="(command: string) => command === 'logout' && logout()">
                <span
                  class="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-(--el-fill-color-light)"
                >
                  <img
                    v-if="authorAvatar"
                    :src="authorAvatar"
                    :alt="authorName"
                    class="h-7 w-7 shrink-0 rounded-full object-cover"
                  />
                  <span
                    v-else
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-[#409eff] to-[#36cfc9] text-[11px] font-semibold text-white"
                    >{{ authorInitial }}</span
                  >
                  <span class="hidden text-[13px] text-(--el-text-color-regular) sm:inline">{{ authorName }}</span>
                  <ElIcon class="hidden text-(--el-text-color-placeholder) sm:inline-flex">
                    <UIcon name="i-lucide-chevron-down" class="h-3.5 w-3.5" />
                  </ElIcon>
                </span>
                <template #dropdown>
                  <ElDropdownMenu>
                    <ElDropdownItem command="logout">退出登录</ElDropdownItem>
                  </ElDropdownMenu>
                </template>
              </ElDropdown>
            </div>
          </div>

          <div
            class="flex h-8.75 items-center gap-2 border-b border-(--el-border-color-lighter) bg-(--el-bg-color) px-2 sm:px-3"
          >
            <ElScrollbar class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5 py-1">
                <div
                  v-for="tab in tabs"
                  :key="tab.path"
                  class="admin-tab group flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-[3px] border px-2.5 text-[12px] shadow-(--el-box-shadow-lighter) transition-colors"
                  :class="
                    route.path === tab.path
                      ? 'border-(--el-color-primary) bg-(--el-color-primary) font-medium text-white hover:bg-(--el-color-primary-light-3)'
                      : 'border-(--el-color-info-light-8) bg-(--el-color-info-light-9) text-(--el-color-info)'
                  "
                  @click="navigateTo(tab.path)"
                  @contextmenu.prevent="openTabMenu($event, tab.path)"
                >
                  <span class="max-w-30 truncate">{{ tab.title }}</span>
                  <span
                    v-if="tab.path !== '/admin'"
                    class="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full transition-colors"
                    :class="
                      route.path === tab.path
                        ? 'text-white hover:bg-(--el-color-primary-light-3) hover:text-white'
                        : 'text-(--el-color-info) hover:bg-(--el-color-info) hover:text-white'
                    "
                    role="button"
                    aria-label="关闭标签"
                    @click.stop="closeTab(tab.path)"
                  >
                    <UIcon name="i-lucide-x" class="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </ElScrollbar>

            <AdminMenuSearch :items="menuItems" />
          </div>
        </header>

        <Teleport to="body">
          <div
            v-if="tabMenu"
            class="fixed z-70 min-w-37.5 overflow-hidden rounded-lg border border-(--el-border-color-light) bg-(--el-bg-color) py-1 shadow-[0_8px_24px_rgba(15,23,42,0.12)]"
            :style="{ left: `${tabMenu.x}px`, top: `${tabMenu.y}px` }"
            @click.stop
          >
            <button
              type="button"
              class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-(--el-text-color-regular) transition-colors hover:bg-(--el-fill-color-light) hover:text-(--el-color-primary)"
              @click="closeFromMenu(tabMenu.path)"
            >
              <UIcon name="i-lucide-x" class="h-3.5 w-3.5" />关闭
            </button>
            <button
              type="button"
              class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-(--el-text-color-regular) transition-colors hover:bg-(--el-fill-color-light) hover:text-(--el-color-primary)"
              @click="closeOthersFromMenu(tabMenu.path)"
            >
              <UIcon name="i-lucide-square-x" class="h-3.5 w-3.5" />关闭其他
            </button>
            <button
              type="button"
              class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-(--el-text-color-regular) transition-colors hover:bg-(--el-fill-color-light) hover:text-(--el-color-primary)"
              @click="closeAll"
            >
              <UIcon name="i-lucide-trash-2" class="h-3.5 w-3.5" />关闭全部
            </button>
            <div
              v-if="hasLeftTabs || hasRightTabs"
              class="my-1 h-px bg-(--el-border-color-lighter)"
              aria-hidden="true"
            />
            <button
              v-if="hasLeftTabs"
              type="button"
              class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-(--el-text-color-regular) transition-colors hover:bg-(--el-fill-color-light) hover:text-(--el-color-primary)"
              @click="closeSideFromMenu(tabMenu.path, 'left')"
            >
              <UIcon name="i-lucide-arrow-left" class="h-3.5 w-3.5" />关闭左侧
            </button>
            <button
              v-if="hasRightTabs"
              type="button"
              class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-(--el-text-color-regular) transition-colors hover:bg-(--el-fill-color-light) hover:text-(--el-color-primary)"
              @click="closeSideFromMenu(tabMenu.path, 'right')"
            >
              <UIcon name="i-lucide-arrow-right" class="h-3.5 w-3.5" />关闭右侧
            </button>
          </div>
        </Teleport>

        <main class="min-h-0 flex-1 overflow-hidden bg-(--el-bg-color-page)">
          <ElScrollbar class="h-full">
            <div class="p-3 xl:p-4 2xl:px-6 2xl:py-5">
              <slot />
            </div>
          </ElScrollbar>
        </main>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="cellTip.visible"
        class="admin-cell-tip"
        :class="{ 'is-above': cellTip.above }"
        :style="{ left: `${cellTip.x}px`, top: `${cellTip.y}px` }"
      >
        {{ cellTip.text }}
      </div>
    </Teleport>
  </ElConfigProvider>
</template>

<style scoped>
.admin-cell-tip {
  position: fixed;
  z-index: 3000;
  max-width: min(460px, calc(100vw - 24px));
  max-height: 220px;
  padding: 8px 10px;
  overflow: auto;
  font-size: 12px;
  line-height: 1.55;
  color: #fff;
  word-break: break-all;
  white-space: pre-wrap;
  pointer-events: none;
  background: rgb(17 24 39 / 94%);
  border-radius: 8px;
  box-shadow: 0 8px 24px rgb(15 23 42 / 24%);
  transform: translateY(18px);
}

.admin-cell-tip.is-above {
  transform: translateY(calc(-100% - 12px));
}
</style>
