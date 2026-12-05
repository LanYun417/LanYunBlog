<script setup lang="ts">
import type { CategoryNode, SiteSettings } from '#shared/types/blog';

const props = defineProps<{
  site?: SiteSettings;
  categories?: CategoryNode[];
}>();

const route = useRoute();
const router = useRouter();
const { y } = useWindowScroll();

/** 导航：图标 + 文字，不使用下划线 */
const navs = [
  { label: '首页', to: '/', icon: 'i-lucide-home' },
  { label: '文章', to: '/articles', icon: 'i-lucide-file-text' },
  { label: '分类', to: '/categories', icon: 'i-lucide-folder-tree' },
  { label: '标签', to: '/tags', icon: 'i-lucide-tags' },
  { label: '友链', to: '/links', icon: 'i-lucide-link' },
  { label: '相册', to: '/albums', icon: 'i-lucide-images' },
  { label: '关于', to: '/about', icon: 'i-lucide-user-round' },
];

const menuOpen = ref(false);
const searchOpen = ref(false);
const keyword = ref('');

/**
 * 向下滚动隐藏导航、向上滚动重新出现（参考 Lyblog 的 ClientTopNav）。
 * 顶部附近与展开搜索/菜单时始终显示，避免操作入口被藏起来。
 */
const hidden = ref(false);

/** 记录上一次滚动位置，用来判断方向 */
let lastY = 0;

watch(
  y,
  (current) => {
    // 抖动阈值：小幅滚动不改变状态，避免导航闪来闪去
    const delta = current - lastY;
    if (Math.abs(delta) < 8) return;
    const scrollingDown = delta > 0;
    lastY = current;

    // 顶部附近始终显示
    if (current < 80) {
      hidden.value = false;
      return;
    }
    // 搜索框或移动端菜单展开时始终显示
    if (searchOpen.value || menuOpen.value) {
      hidden.value = false;
      return;
    }
    hidden.value = scrollingDown;
  },
  { flush: 'post' },
);

/** 打开搜索或菜单时强制显示 */
watch([searchOpen, menuOpen], ([search, menu]) => {
  if (search || menu) hidden.value = false;
});

/** 只有首页顶部才让导航透明叠在 hero 上，其余页面直接白底 */
const isHome = computed(() => route.path === '/');
const transparent = computed(() => isHome.value && y.value < 80 && !menuOpen.value);
const siteName = computed(() => props.site?.name || props.site?.title || 'lyblog');

watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
    searchOpen.value = false;
  },
);

function submitSearch(): void {
  const q = keyword.value.trim();
  if (!q) return;
  router.push({ path: '/articles', query: { q } });
  keyword.value = '';
  searchOpen.value = false;
}

function isActive(to: string): boolean {
  return to === '/' ? route.path === '/' : route.path.startsWith(to);
}

/** 键盘快捷：/ 唤起搜索，Esc 收起；在输入框里输入时不劫持 */
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

  if (event.key === '/' && !typing && !searchOpen.value) {
    event.preventDefault();
    searchOpen.value = true;
    return;
  }

  if (event.key === 'Escape') {
    searchOpen.value = false;
    menuOpen.value = false;
  }
});
</script>

<template>
  <header
    class="fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,border-color,transform,translate] duration-300 ease-out"
    :class="[
      transparent
        ? 'border-b border-white/10 bg-transparent'
        : 'border-b border-black/5 bg-white/85 shadow-[0_1px_20px_rgba(16,24,40,0.06)] backdrop-blur-xl dark:border-white/10 dark:bg-[#151922]/85 dark:shadow-[0_1px_20px_rgba(0,0,0,0.35)]',
      hidden ? '-translate-y-full' : 'translate-y-0',
    ]"
  >
    <UContainer class="grid h-16 grid-cols-[1fr_auto_1fr] items-center">
      <NuxtLink to="/" class="flex shrink-0 items-center justify-self-start gap-2.5" aria-label="返回首页">
        <img v-if="site?.logo" :src="site.logo" alt="" class="h-8 w-8 rounded-lg object-cover" />
        <span
          class="max-w-[40vw] truncate text-[17px] font-semibold tracking-tight transition-colors sm:max-w-none"
          :class="transparent ? 'text-white' : 'text-highlighted'"
          >{{ siteName }}</span
        >
      </NuxtLink>

      <nav class="hidden items-center gap-1 lg:flex" aria-label="站点导航">
        <NuxtLink
          v-for="item in navs"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[14px] transition-colors"
          :class="[
            transparent
              ? 'text-white/85 hover:bg-white/15 hover:text-white'
              : 'text-muted hover:bg-elevated hover:text-highlighted',
            isActive(item.to) &&
              (transparent ? 'bg-white/20 font-medium text-white' : 'bg-primary/10 font-medium text-primary'),
          ]"
        >
          <UIcon :name="item.icon" class="h-4 w-4" />
          {{ item.label }}
        </NuxtLink>
      </nav>

      <div class="flex items-center gap-1.5 justify-self-end">
        <ThemeToggle />
        <UTooltip text="搜索文章" :kbds="['/']">
          <UButton
            :icon="searchOpen ? 'i-lucide-x' : 'i-lucide-search'"
            variant="ghost"
            color="neutral"
            class="icon-action rounded-full"
            :class="
              transparent ? 'text-white hover:bg-white/15' : 'text-muted hover:bg-elevated hover:text-highlighted'
            "
            :aria-label="searchOpen ? '关闭搜索' : '搜索文章'"
            :aria-expanded="searchOpen"
            @click="searchOpen = !searchOpen"
          />
        </UTooltip>
        <UTooltip text="导航菜单">
          <UButton
            :icon="menuOpen ? 'i-lucide-x' : 'i-lucide-menu'"
            variant="ghost"
            color="neutral"
            class="icon-action rounded-full lg:hidden"
            :class="
              transparent ? 'text-white hover:bg-white/15' : 'text-muted hover:bg-elevated hover:text-highlighted'
            "
            :aria-label="menuOpen ? '关闭导航' : '打开导航'"
            :aria-expanded="menuOpen"
            @click="menuOpen = !menuOpen"
          />
        </UTooltip>
      </div>
    </UContainer>

    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="searchOpen"
        class="border-t border-black/5 bg-white/95 backdrop-blur-xl dark:border-white/10 dark:bg-[#151922]/95"
      >
        <UContainer class="py-3">
          <form class="flex items-center gap-2" @submit.prevent="submitSearch">
            <UInput
              v-model="keyword"
              icon="i-lucide-search"
              placeholder="搜索文章标题或摘要，回车确认"
              size="lg"
              class="flex-1"
              autofocus
            />
            <UButton type="submit" size="lg" label="搜索" class="icon-action" />
            <UTooltip text="关闭（Esc）">
              <UButton
                icon="i-lucide-x"
                variant="ghost"
                color="neutral"
                size="lg"
                class="icon-action rounded-full"
                aria-label="关闭搜索"
                @click="searchOpen = false"
              />
            </UTooltip>
          </form>
        </UContainer>
      </div>
    </Transition>

    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="menuOpen"
        class="border-t border-black/5 bg-white/95 backdrop-blur-xl dark:border-white/10 dark:bg-[#151922]/95 lg:hidden"
      >
        <UContainer class="grid grid-cols-2 gap-2 py-4">
          <NuxtLink
            v-for="item in navs"
            :key="item.to"
            :to="item.to"
            class="rounded-xl px-4 py-3 text-[15px] transition-colors"
            :class="isActive(item.to) ? 'bg-primary/10 font-medium text-primary' : 'text-muted hover:bg-elevated'"
          >
            <UIcon :name="item.icon" class="h-4 w-4" />
            {{ item.label }}
          </NuxtLink>
        </UContainer>
      </div>
    </Transition>
  </header>
</template>
