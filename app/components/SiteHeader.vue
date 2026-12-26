<script setup lang="ts">
import type { SiteSettings } from '#shared/types/blog';

const props = defineProps<{ site?: SiteSettings }>();
const route = useRoute();
const { y } = useWindowScroll();
const navs = [
  { label: '首页', to: '/', icon: 'i-lucide-house' },
  { label: '分类', to: '/categories', icon: 'i-lucide-folder-tree' },
  { label: '归档', to: '/archives', icon: 'i-lucide-calendar-days' },
  { label: '友链', to: '/links', icon: 'i-lucide-link' },
  { label: '相册', to: '/albums', icon: 'i-lucide-images' },
  { label: '关于', to: '/about', icon: 'i-lucide-user-round' },
];

const menuOpen = ref(false);
const searchOpen = ref(false);
const hidden = ref(false);
const nearTop = computed(() => y.value < 80);
const siteName = computed(() => props.site?.name || props.site?.title || '蓝云博客');
const transparent = computed(
  () =>
    ((route.path === '/' && !route.query.q) || route.path.startsWith('/articles/')) && nearTop.value && !menuOpen.value,
);

// 累计移动 8px 后再判断方向，避免触控板微小抖动反复开合导航。
let lastY = 0;
watch(
  [y, menuOpen, searchOpen],
  ([current, menu, search]) => {
    if (nearTop.value || menu || search) {
      hidden.value = false;
    } else {
      if (Math.abs(current - lastY) < 8) return;
      hidden.value = current > lastY;
    }
    lastY = current;
  },
  { flush: 'post' },
);

function isActive(to: string): boolean {
  if (to === '/categories' && route.path.startsWith('/tags/')) return true;
  return route.path === to || (to !== '/' && route.path.startsWith(to + '/'));
}

watch(
  () => route.fullPath,
  () => {
    hidden.value = false;
    menuOpen.value = false;
    searchOpen.value = false;
  },
);

function openSearch(): void {
  menuOpen.value = false;
  // 等本次点击结束再挂载弹窗，避免被 Dialog 当作外部点击。
  setTimeout(() => {
    searchOpen.value = true;
  }, 0);
}

useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (event.key === 'Escape') menuOpen.value = false;
  const target = event.target as HTMLElement | null;
  if (
    event.key !== '/' ||
    event.defaultPrevented ||
    event.isComposing ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    target?.isContentEditable ||
    target?.closest('input, textarea, select, [role="dialog"]')
  )
    return;
  event.preventDefault();
  openSearch();
});
</script>

<template>
  <header
    :data-collapsed="hidden || undefined"
    class="fixed inset-x-0 top-0 z-50 border-b transition-[background-color,color,border-color,translate] duration-300 ease-out motion-reduce:transition-none"
    :class="[
      transparent
        ? 'border-transparent text-white'
        : 'border-(--ly-card-border) bg-(--ly-card-bg)/95 text-highlighted backdrop-blur-xl',
      hidden ? '-translate-y-full' : 'translate-y-0',
    ]"
    @focusin="hidden = false"
  >
    <UContainer
      class="grid h-16 grid-cols-[minmax(0,1fr)_auto] items-center lg:h-18 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
    >
      <NuxtLink to="/" class="flex min-w-0 max-w-full items-center gap-2.5 justify-self-start" aria-label="返回首页">
        <img v-if="site?.logo" :src="site.logo" alt="" class="size-8 shrink-0 rounded-lg object-cover" />
        <span class="truncate text-[19px] font-bold tracking-wide sm:text-[21px]">{{ siteName }}</span>
      </NuxtLink>
      <nav class="hidden items-center gap-8 lg:flex xl:gap-10" aria-label="站点导航">
        <NuxtLink
          v-for="item in navs"
          :key="item.to"
          :to="item.to"
          class="relative py-2 text-[15px] tracking-wide transition-colors"
          :class="[
            isActive(item.to) ? 'font-bold' : '',
            transparent
              ? 'text-white drop-shadow-sm hover:text-white/75'
              : isActive(item.to)
                ? 'text-primary'
                : 'text-muted hover:text-primary',
          ]"
        >
          {{ item.label }}
          <svg
            v-if="isActive(item.to)"
            viewBox="0 0 42 7"
            class="absolute -bottom-0.5 -left-1 w-10 fill-current"
            aria-hidden="true"
          >
            <path d="M1 5C9 .5 32 -1 41 4Q42 5 40 5C25 2 13 4 3 7Q1 7 1 5" />
          </svg>
        </NuxtLink>
      </nav>
      <div class="flex items-center gap-1 justify-self-end sm:gap-3">
        <button
          type="button"
          class="flex size-10 items-center justify-center rounded-full text-sm transition-colors sm:h-9 sm:w-44 sm:justify-start sm:gap-2 sm:px-3.5"
          :class="
            transparent
              ? 'hover:bg-white/25 sm:bg-[#254463]/25 sm:ring-1 sm:ring-white/35 sm:backdrop-blur-md'
              : 'text-muted hover:text-primary sm:bg-(--ly-soft-bg)'
          "
          aria-label="搜索文章"
          aria-keyshortcuts="/"
          aria-haspopup="dialog"
          :aria-expanded="searchOpen"
          @click="openSearch"
        >
          <UIcon name="i-lucide-search" class="size-5 sm:size-4.5" />
          <span class="hidden sm:inline">搜索文章</span>
          <kbd
            class="ml-auto hidden h-5 w-5 place-items-center rounded border border-current/35 font-sans text-xs sm:grid"
            >/</kbd
          >
        </button>
        <ThemeToggle :transparent="transparent" />
        <button
          type="button"
          class="icon-action grid size-10 place-items-center rounded-full lg:hidden"
          :aria-label="menuOpen ? '关闭导航' : '打开导航'"
          aria-controls="mobile-nav"
          :aria-expanded="menuOpen"
          @click="menuOpen = !menuOpen"
        >
          <UIcon :name="menuOpen ? 'i-lucide-x' : 'i-lucide-menu'" class="size-5" />
        </button>
      </div>
    </UContainer>
    <template v-if="menuOpen">
      <div class="fixed inset-x-0 top-16 h-screen bg-black/25 lg:hidden" aria-hidden="true" @click="menuOpen = false" />
      <nav
        id="mobile-nav"
        class="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-auto border-t border-(--ly-card-border) bg-(--ly-card-bg) shadow-lg lg:hidden"
        aria-label="移动端导航"
      >
        <UContainer class="grid grid-cols-2 gap-2 py-4">
          <NuxtLink
            v-for="item in navs"
            :key="item.to"
            :to="item.to"
            class="flex items-center gap-2.5 rounded-xl px-4 py-3 text-[15px] transition-colors"
            :class="isActive(item.to) ? 'bg-primary/10 font-medium text-primary' : 'text-muted hover:bg-(--ly-soft-bg)'"
            @click="menuOpen = false"
          >
            <UIcon :name="item.icon" class="size-4.5" />
            {{ item.label }}
          </NuxtLink>
        </UContainer>
      </nav>
    </template>
    <SiteSearchModal v-model:open="searchOpen" />
  </header>
</template>
