<script setup lang="ts">
import zhCn from 'element-plus/es/locale/lang/zh-cn';

const route = useRoute();
const { tabs, addTab, closeTab } = useAdminTabs();

/** 后台侧栏的品牌信息跟随站点设置，避免改名后两处不一致 */
const { data: siteData } = await useFetch<{ site: { name: string; title: string; logo: string } }>('/api/public/site', {
  key: 'admin-site-brand',
});
const brandName = computed(() => siteData.value?.site?.title || siteData.value?.site?.name || '蓝云博客');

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
    title: '概览',
    items: [{ path: '/admin', title: '仪表盘', icon: 'i-lucide-layout-dashboard' }],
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
    title: '资源',
    items: [
      { path: '/admin/albums', title: '相册管理', icon: 'i-lucide-images' },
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

const currentTitle = computed(() => (route.meta.title as string) || '仪表盘');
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
  await $fetch('/api/auth/logout', { method: 'POST' });
  await navigateTo('/admin/login');
}

function closeOthers(): void {
  for (const tab of [...tabs.value]) {
    if (tab.path !== route.path && tab.path !== '/admin') closeTab(tab.path);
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
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <div class="flex h-screen overflow-hidden bg-[var(--el-bg-color-page)]">
      <Transition
        enter-active-class="transition-opacity duration-200"
        enter-from-class="opacity-0"
        leave-active-class="transition-opacity duration-150"
        leave-to-class="opacity-0"
      >
        <div v-if="isMobile && drawerOpen" class="fixed inset-0 z-30 bg-slate-900/40" @click="drawerOpen = false" />
      </Transition>

      <aside
        class="admin-sidebar fixed inset-y-0 left-0 z-40 flex shrink-0 flex-col overflow-hidden border-r border-[var(--el-border-color-light)] bg-[var(--el-bg-color)] shadow-[4px_0_12px_rgb(0_0_0/8%)] transition-[width,transform] duration-300 md:static"
        :style="{ width: `${sidebarWidth}px` }"
        :class="isMobile && !drawerOpen ? '-translate-x-full' : 'translate-x-0'"
      >
        <NuxtLink
          to="/admin"
          class="flex h-[50px] shrink-0 items-center justify-center gap-2.5 overflow-hidden border-b border-[var(--el-border-color-light)] select-none"
        >
          <img src="/logo-mark.svg" alt="LY" class="h-6 w-6 shrink-0" />
          <span
            v-show="!collapsed || isMobile"
            class="whitespace-nowrap bg-gradient-to-r from-[var(--el-color-primary)] to-indigo-500 bg-clip-text text-[16px] font-bold tracking-[0.5px] text-transparent"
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
              <ElMenuItem v-if="group.items.length === 1" :index="group.items[0].path">
                <ElIcon><UIcon :name="group.items[0].icon" class="h-4 w-4" /></ElIcon>
                <template #title>{{ group.items[0].title }}</template>
              </ElMenuItem>

              <ElSubMenu v-else :index="group.title">
                <template #title>
                  <ElIcon><UIcon :name="group.items[0].icon" class="h-4 w-4" /></ElIcon>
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

        <div class="shrink-0 border-t border-[var(--el-border-color-lighter)] p-2">
          <ElButton text class="!w-full !justify-center !px-2 !text-slate-500" @click="toggleSidebar">
            <ElIcon>
              <UIcon
                :name="isMobile ? 'i-lucide-x' : collapsed ? 'i-lucide-chevrons-right' : 'i-lucide-chevrons-left'"
                class="h-4 w-4"
              />
            </ElIcon>
          </ElButton>
        </div>
      </aside>

      <div class="flex min-w-0 flex-1 flex-col">
        <header class="shrink-0 bg-[var(--el-bg-color)]">
          <div
            class="flex h-[50px] items-center justify-between border-b border-[var(--el-border-color-light)] px-3 shadow-sm sm:px-4"
          >
            <div class="flex min-w-0 items-center gap-2 sm:gap-3">
              <ElButton text class="!px-1.5" :aria-label="isMobile ? '打开菜单' : '折叠菜单'" @click="toggleSidebar">
                <ElIcon>
                  <UIcon
                    :name="
                      isMobile
                        ? 'i-lucide-menu'
                        : collapsed
                          ? 'i-lucide-layout-sidebar'
                          : 'i-lucide-layout-sidebar-reverse'
                    "
                    class="h-[18px] w-[18px]"
                  />
                </ElIcon>
              </ElButton>

              <ElBreadcrumb separator="/" class="min-w-0 truncate text-[13px]">
                <ElBreadcrumbItem :to="{ path: '/admin' }">首页</ElBreadcrumbItem>
                <ElBreadcrumbItem v-if="currentGroup" class="hidden sm:inline-flex">{{
                  currentGroup
                }}</ElBreadcrumbItem>
                <ElBreadcrumbItem>{{ currentTitle }}</ElBreadcrumbItem>
              </ElBreadcrumb>
            </div>

            <div class="flex shrink-0 items-center gap-1 sm:gap-2">
              <ElTooltip content="访问站点" placement="bottom">
                <ElButton
                  text
                  class="!px-1.5 !text-[var(--el-text-color-secondary)]"
                  aria-label="访问站点"
                  @click="navigateTo('/', { open: { target: '_blank' } })"
                >
                  <ElIcon><UIcon name="i-lucide-external-link" class="h-[18px] w-[18px]" /></ElIcon>
                </ElButton>
              </ElTooltip>

              <ElDropdown trigger="click" @command="(command: string) => command === 'logout' && logout()">
                <span
                  class="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--el-fill-color-light)]"
                >
                  <span
                    class="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#409eff] to-[#36cfc9] text-[11px] font-semibold text-white"
                    >LY</span
                  >
                  <span class="hidden text-[13px] text-[var(--el-text-color-regular)] sm:inline">管理员</span>
                  <ElIcon class="hidden text-[var(--el-text-color-placeholder)] sm:inline-flex">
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
            class="flex h-9 items-center gap-1.5 overflow-x-auto border-b border-[var(--el-border-color-lighter)] bg-[var(--el-bg-color)] px-2 sm:px-3"
          >
            <ElTag
              v-for="tab in tabs"
              :key="tab.path"
              :effect="route.path === tab.path ? 'dark' : 'plain'"
              :closable="tab.path !== '/admin'"
              size="small"
              class="shrink-0 cursor-pointer"
              @click="navigateTo(tab.path)"
              @close="closeTab(tab.path)"
            >
              {{ tab.title }}
            </ElTag>
            <ElButton
              text
              size="small"
              class="!ml-auto !hidden !shrink-0 !text-[12px] !text-[var(--el-text-color-placeholder)] sm:!inline-flex"
              @click="closeOthers"
              >关闭其他</ElButton
            >
          </div>
        </header>

        <main class="min-h-0 flex-1 overflow-hidden bg-[var(--el-bg-color-page)]">
          <ElScrollbar class="h-full">
            <div class="p-3 sm:p-4">
              <slot />
            </div>
          </ElScrollbar>
        </main>
      </div>
    </div>
  </ElConfigProvider>
</template>
