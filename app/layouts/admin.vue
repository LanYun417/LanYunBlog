<script setup lang="ts">
import zhCn from 'element-plus/es/locale/lang/zh-cn';

const route = useRoute();
const { tabs, addTab, closeTab } = useAdminTabs();

/** 后台侧栏的品牌信息跟随站点设置，避免改名后两处不一致 */
const { data: siteData } = await useFetch<{ site: { name: string; title: string; logo: string } }>('/api/public/site', {
  key: 'admin-site-brand',
});
const brand = computed(() => ({
  name: siteData.value?.site?.name || siteData.value?.site?.title || '管理后台',
  logo: siteData.value?.site?.logo || '/logo.svg',
}));

const collapsed = ref(false);
const mobileOpen = ref(false);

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
    mobileOpen.value = false;
  },
  { immediate: true },
);

async function logout(): Promise<void> {
  await $fetch('/api/auth/logout', { method: 'POST' });
  await navigateTo('/admin/login');
}

function closeOthers(): void {
  const keep = route.path;
  for (const tab of [...tabs.value]) {
    if (tab.path !== keep && tab.path !== '/admin') closeTab(tab.path);
  }
}
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <div class="admin-shell flex h-screen overflow-hidden bg-[#f5f6f8]">
      <div v-if="mobileOpen" class="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" @click="mobileOpen = false" />

      <aside
        class="admin-sidebar fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white shadow-[4px_0_12px_rgba(0,0,0,0.04)] transition-[width,transform] duration-300 lg:static lg:translate-x-0"
        :class="[collapsed ? 'w-16' : 'w-[210px]', mobileOpen ? 'translate-x-0' : '-translate-x-full']"
      >
        <div class="flex h-14 shrink-0 items-center gap-2.5 border-b border-slate-100 px-4">
          <img :src="brand.logo" alt="" class="h-8 w-8 shrink-0 rounded-lg object-cover" />
          <div v-if="!collapsed" class="min-w-0">
            <p class="truncate text-[14px] font-semibold text-slate-800">{{ brand.name }}</p>
            <p class="truncate text-[11px] text-slate-400">管理后台</p>
          </div>
        </div>

        <ElScrollbar class="flex-1">
          <ElMenu
            :default-active="activeMenu"
            :collapse="collapsed"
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

        <div class="shrink-0 border-t border-slate-100 p-3">
          <ElButton text class="!w-full !justify-start !text-slate-500" @click="collapsed = !collapsed">
            <ElIcon
              ><UIcon :name="collapsed ? 'i-lucide-chevrons-right' : 'i-lucide-chevrons-left'" class="h-4 w-4"
            /></ElIcon>
            <span v-if="!collapsed" class="ml-2 text-[13px]">收起菜单</span>
          </ElButton>
        </div>
      </aside>

      <div class="flex min-w-0 flex-1 flex-col">
        <header class="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-3">
          <div class="flex min-w-0 items-center gap-3">
            <ElButton text class="!px-2 lg:!hidden" @click="mobileOpen = true">
              <ElIcon><UIcon name="i-lucide-menu" class="h-4 w-4" /></ElIcon>
            </ElButton>
            <ElButton text class="!hidden !px-2 lg:!inline-flex" @click="collapsed = !collapsed">
              <ElIcon
                ><UIcon
                  :name="collapsed ? 'i-lucide-layout-sidebar' : 'i-lucide-layout-sidebar-reverse'"
                  class="h-4 w-4"
              /></ElIcon>
            </ElButton>
            <ElBreadcrumb separator="/" class="min-w-0 text-[13px]">
              <ElBreadcrumbItem :to="{ path: '/admin' }">首页</ElBreadcrumbItem>
              <ElBreadcrumbItem v-if="currentGroup">{{ currentGroup }}</ElBreadcrumbItem>
              <ElBreadcrumbItem>{{ currentTitle }}</ElBreadcrumbItem>
            </ElBreadcrumb>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <ElButton text class="!text-slate-500" @click="navigateTo('/')">
              <ElIcon><UIcon name="i-lucide-external-link" class="h-4 w-4" /></ElIcon>
              <span class="ml-1.5 hidden text-[13px] sm:inline">访问站点</span>
            </ElButton>
            <ElDropdown trigger="click" @command="(command: string) => command === 'logout' && logout()">
              <span class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-50">
                <span
                  class="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-[12px] font-medium text-blue-600"
                  >LY</span
                >
                <span class="hidden text-[13px] text-slate-600 sm:inline">管理员</span>
                <ElIcon class="text-slate-400"><UIcon name="i-lucide-chevron-down" class="h-3.5 w-3.5" /></ElIcon>
              </span>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="logout">退出登录</ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
          </div>
        </header>

        <div class="flex h-9 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-3">
          <ElTag
            v-for="tab in tabs"
            :key="tab.path"
            :effect="route.path === tab.path ? 'dark' : 'plain'"
            :closable="tab.path !== '/admin'"
            size="small"
            class="cursor-pointer"
            @click="navigateTo(tab.path)"
            @close="closeTab(tab.path)"
          >
            {{ tab.title }}
          </ElTag>
          <ElButton text size="small" class="!ml-auto !text-[12px] !text-slate-400" @click="closeOthers"
            >关闭其他</ElButton
          >
        </div>

        <main class="min-h-0 flex-1 overflow-auto p-4">
          <slot />
        </main>
      </div>
    </div>
  </ElConfigProvider>
</template>
