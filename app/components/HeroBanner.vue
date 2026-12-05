<script setup lang="ts">
import type { AuthorSettings, SiteStats } from '#shared/types/blog';

const props = defineProps<{
  author?: AuthorSettings;
  stats?: SiteStats;
  banner?: string;
}>();

const socials = computed(() => props.author?.socials?.filter((item) => item.url) ?? []);

/** 统计数字：默认即真实值（SSR 与补间失败都正确），GSAP 只负责从 0 的过渡 */
const metrics = computed(() => [
  { key: 'articles' as const, label: '文章', value: props.stats?.articles ?? 0 },
  { key: 'categories' as const, label: '分类', value: props.stats?.categories ?? 0 },
  { key: 'views' as const, label: '访问', value: props.stats?.views ?? 0 },
]);

const displayed = reactive({
  articles: props.stats?.articles ?? 0,
  categories: props.stats?.categories ?? 0,
  views: props.stats?.views ?? 0,
});

watch(
  metrics,
  (items) =>
    Object.assign(displayed, {
      articles: items[0]?.value ?? 0,
      categories: items[1]?.value ?? 0,
      views: items[2]?.value ?? 0,
    }),
  { immediate: true },
);

/** 背景图加载失败时回落到渐变，不让横幅变白板 */
const bannerFailed = ref(false);
watch(
  () => props.banner,
  () => {
    bannerFailed.value = false;
  },
);

onMounted(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  try {
    const { $gsap } = useNuxtApp() as unknown as { $gsap: typeof import('gsap').gsap };

    // 分级入场：头像 → 昵称 → 分隔线 → 个签 → 统计 → 社交 → 下滑提示
    const timeline = $gsap.timeline({ defaults: { ease: 'power3.out' } });

    timeline
      .from('.hero-avatar', { autoAlpha: 0, scale: 0.72, duration: 0.9 })
      .from('.hero-name', { autoAlpha: 0, y: 28, duration: 0.75 }, '-=0.45')
      .from('.hero-divider', { scaleX: 0, duration: 0.6 }, '-=0.4')
      .from('.hero-bio', { autoAlpha: 0, y: 16, duration: 0.65 }, '-=0.45')
      .from('.hero-stat', { autoAlpha: 0, y: 20, stagger: 0.09, duration: 0.6 }, '-=0.35')
      .from('.hero-social', { autoAlpha: 0, y: 14, stagger: 0.06, duration: 0.5 }, '-=0.3')
      .from('.hero-hint', { autoAlpha: 0, duration: 0.4 }, '-=0.2');

    // 数字从 0 滚到真实值，终值在补间里只作为目标
    for (const item of metrics.value) {
      if (!item.value) continue;
      timeline.fromTo(
        displayed,
        { [item.key]: 0 },
        { [item.key]: item.value, duration: 1.4, ease: 'power2.out', snap: { [item.key]: 1 } },
        0.35,
      );
    }
  } catch {
    // GSAP 不可用时不阻塞内容：数字保持真实值
  }
});

function scrollToContent(): void {
  document.getElementById('content')?.scrollIntoView({ behavior: 'smooth' });
}
</script>

<template>
  <section class="hero-root relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 pb-24 pt-24">
    <!-- 底层渐变：未设置横幅或图片失败时的兜底 -->
    <div class="hero-sky absolute inset-0" />

    <!-- 横幅背景图（后台可更换），失败时保持渐变 -->
    <img
      v-if="banner && !bannerFailed"
      :src="banner"
      alt="横幅背景"
      class="absolute inset-0 h-full w-full object-cover"
      @error="bannerFailed = true"
    />

    <HeroParticles />

    <div class="hero-glow absolute inset-x-0 bottom-0 h-1/2" />

    <div class="hero-inner relative z-10 flex flex-col items-center text-center">
      <div class="hero-avatar rounded-full bg-white/15 p-1.5 backdrop-blur-sm">
        <UAvatar
          :src="author?.avatar"
          :alt="author?.nickname"
          :text="author?.nickname?.slice(0, 1)"
          class="h-24 w-24 text-3xl ring-2 ring-white/70 transition-transform duration-500 hover:scale-105"
        />
      </div>

      <h1
        class="hero-name mt-6 text-[34px] font-semibold tracking-tight text-white drop-shadow-[0_2px_18px_rgba(13,38,76,0.35)] sm:text-[46px]"
      >
        {{ author?.nickname || '站长' }}
      </h1>
      <span class="hero-divider mt-4 h-[3px] w-14 rounded-full bg-white/55" />
      <p class="hero-bio mt-5 max-w-xl text-[15px] text-white/85 drop-shadow-sm sm:text-[16px]">
        {{ author?.bio || '记录，是另一种存在方式' }}
      </p>

      <div class="mt-9 flex items-center gap-8 sm:gap-12">
        <template v-for="(item, index) in metrics" :key="item.key">
          <span v-if="index > 0" class="hero-stat h-8 w-px bg-white/25" aria-hidden="true" />
          <div class="hero-stat flex min-w-[56px] flex-col items-center">
            <span class="text-[28px] font-semibold tabular-nums text-white sm:text-[32px]">{{
              displayed[item.key]
            }}</span>
            <span class="mt-1 text-[12px] uppercase tracking-[0.22em] text-white/65">{{ item.label }}</span>
          </div>
        </template>
      </div>

      <div v-if="socials.length" class="mt-8 flex items-center gap-2">
        <UTooltip v-for="item in socials" :key="item.url" :text="item.name">
          <UButton
            :to="item.url"
            target="_blank"
            rel="noopener"
            :icon="item.icon || 'i-lucide-link'"
            color="neutral"
            variant="ghost"
            size="lg"
            class="hero-social icon-action rounded-full bg-white/10 text-white ring-1 ring-white/15 backdrop-blur-sm hover:bg-white/20 hover:ring-white/35"
            :aria-label="item.name"
          />
        </UTooltip>
      </div>
    </div>

    <UTooltip text="向下浏览">
      <button
        type="button"
        class="hero-hint icon-action absolute bottom-8 left-1/2 z-10 -translate-x-1/2 rounded-full p-2 text-white/70 ring-1 ring-white/0 hover:bg-white/10 hover:text-white hover:ring-white/25"
        aria-label="向下浏览文章列表"
        @click="scrollToContent"
      >
        <UIcon name="i-lucide-chevron-down" class="h-6 w-6 animate-bounce" />
      </button>
    </UTooltip>
  </section>
</template>
