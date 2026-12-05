<script setup lang="ts">
import type { CategoryNode, SiteSettings } from '#shared/types/blog';

const props = defineProps<{
  site?: SiteSettings;
  categories?: CategoryNode[];
}>();

const route = useRoute();
const router = useRouter();
const { y } = useWindowScroll();

const navs = [
  { label: '首页', to: '/' },
  { label: '文章', to: '/articles' },
  { label: '分类', to: '/categories' },
  { label: '标签', to: '/tags' },
  { label: '友链', to: '/links' },
  { label: '相册', to: '/albums' },
  { label: '关于', to: '/about' },
];

const menuOpen = ref(false);
const searchOpen = ref(false);
const keyword = ref('');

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
    class="fixed inset-x-0 top-0 z-50 transition-[background-color,box-shadow,border-color] duration-300"
    :class="
      transparent
        ? 'border-b border-white/10 bg-transparent'
        : 'border-b border-black/5 bg-white/85 shadow-[0_1px_20px_rgba(16,24,40,0.06)] backdrop-blur-xl'
    "
  >
    <UContainer class="flex h-16 items-center gap-3">
      <NuxtLink to="/" class="flex shrink-0 items-center gap-2.5" aria-label="返回首页">
        <img v-if="site?.logo" :src="site.logo" alt="" class="h-8 w-8 rounded-lg object-cover" />
        <span
          class="max-w-[40vw] truncate text-[17px] font-semibold tracking-tight transition-colors sm:max-w-none"
          :class="transparent ? 'text-white' : 'text-highlighted'"
          >{{ siteName }}</span
        >
      </NuxtLink>

      <nav class="ml-3 hidden items-center gap-1 lg:flex">
        <NuxtLink
          v-for="item in navs"
          :key="item.to"
          :to="item.to"
          class="relative rounded-full px-3.5 py-2 text-[14px] transition-colors after:absolute after:inset-x-3.5 after:bottom-1 after:h-[2px] after:origin-left after:scale-x-0 after:rounded-full after:bg-current after:transition-transform after:duration-300 hover:after:scale-x-100"
          :class="[
            transparent
              ? 'text-white/85 hover:bg-white/15 hover:text-white'
              : 'text-muted hover:bg-elevated hover:text-highlighted',
            isActive(item.to) &&
              (transparent
                ? 'bg-white/20 font-medium text-white after:scale-x-100'
                : 'bg-primary/10 font-medium text-primary after:scale-x-100'),
          ]"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>

      <div class="ml-auto flex items-center gap-1.5">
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
      <div v-if="searchOpen" class="border-t border-black/5 bg-white/95 backdrop-blur-xl">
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
      <div v-if="menuOpen" class="border-t border-black/5 bg-white/95 backdrop-blur-xl lg:hidden">
        <UContainer class="grid grid-cols-2 gap-2 py-4">
          <NuxtLink
            v-for="item in navs"
            :key="item.to"
            :to="item.to"
            class="rounded-xl px-4 py-3 text-[15px] transition-colors"
            :class="isActive(item.to) ? 'bg-primary/10 font-medium text-primary' : 'text-muted hover:bg-elevated'"
          >
            {{ item.label }}
          </NuxtLink>
        </UContainer>
      </div>
    </Transition>
  </header>
</template>
