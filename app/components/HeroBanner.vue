<script setup lang="ts">
import type { AuthorSettings, SiteStats } from '#shared/types/blog';

const props = defineProps<{
  author?: AuthorSettings;
  stats?: SiteStats;
}>();

const root = ref<HTMLElement>();
const inner = ref<HTMLElement>();
const socials = computed(() => props.author?.socials?.filter((item) => item.url) ?? []);

/**
 * 漂浮粒子：用确定性公式生成坐标，保证 SSR 与客户端一致；
 * 动画交给 CSS（transform / opacity），不占用主线程。
 */
const particles = Array.from({ length: 46 }, (_, index) => {
  const seed = (index * 37 + 11) % 97;
  return {
    left: (seed * 1.17) % 100,
    top: (seed * 2.63) % 100,
    size: 2 + (index % 4),
    delay: -((index * 7) % 18),
    duration: 14 + ((index * 3) % 12),
    opacity: 0.18 + (index % 5) * 0.1,
  };
});

/** 统计数字滚动：从 0 起始，避免 SSR 直接渲染终值造成的跳变 */
const displayed = reactive({ articles: 0, categories: 0, views: 0 });

const metrics = computed(() => [
  { key: 'articles' as const, label: '文章', value: props.stats?.articles ?? 0 },
  { key: 'categories' as const, label: '分类', value: props.stats?.categories ?? 0 },
  { key: 'views' as const, label: '访问', value: props.stats?.views ?? 0 },
]);

let cleanup: Array<() => void> = [];

onMounted(() => {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { $gsap } = useNuxtApp() as unknown as { $gsap: typeof import('gsap').gsap };

  if (reduced) {
    Object.assign(displayed, {
      articles: props.stats?.articles ?? 0,
      categories: props.stats?.categories ?? 0,
      views: props.stats?.views ?? 0,
    });
    return;
  }

  const timeline = $gsap.timeline({ defaults: { ease: 'power3.out' } });

  timeline
    .from('.hero-avatar', { autoAlpha: 0, scale: 0.72, duration: 0.9 })
    .from('.hero-name', { autoAlpha: 0, y: 28, duration: 0.75 }, '-=0.45')
    .from('.hero-divider', { scaleX: 0, duration: 0.6 }, '-=0.4')
    .from('.hero-bio', { autoAlpha: 0, y: 16, duration: 0.65 }, '-=0.45')
    .from('.hero-stat', { autoAlpha: 0, y: 20, stagger: 0.09, duration: 0.6 }, '-=0.35')
    .from('.hero-social', { autoAlpha: 0, y: 14, stagger: 0.06, duration: 0.5 }, '-=0.3')
    .from('.hero-hint', { autoAlpha: 0, duration: 0.4 }, '-=0.2');

  // 数字滚动与入场同步
  for (const item of metrics.value) {
    timeline.to(
      displayed,
      {
        [item.key]: item.value,
        duration: 1.4,
        ease: 'power2.out',
        snap: { [item.key]: 1 },
      },
      0.35,
    );
  }

  // 鼠标视差：云层与内容分层跟随，幅度克制，避免眩晕
  const cloudX = $gsap.quickTo('.hero-clouds', 'x', { duration: 1.2, ease: 'power2.out' });
  const cloudY = $gsap.quickTo('.hero-clouds', 'y', { duration: 1.2, ease: 'power2.out' });
  const contentX = $gsap.quickTo('.hero-inner', 'x', { duration: 1.4, ease: 'power2.out' });
  const contentY = $gsap.quickTo('.hero-inner', 'y', { duration: 1.4, ease: 'power2.out' });

  const handleMouse = (event: MouseEvent): void => {
    const width = window.innerWidth || 1;
    const height = window.innerHeight || 1;
    const offsetX = event.clientX / width - 0.5;
    const offsetY = event.clientY / height - 0.5;
    cloudX(offsetX * -36);
    cloudY(offsetY * -22);
    contentX(offsetX * 9);
    contentY(offsetY * 7);
  };

  root.value?.addEventListener('mousemove', handleMouse);
  cleanup.push(() => root.value?.removeEventListener('mousemove', handleMouse));

  // 滚动离场：内容上浮淡出、云层下移，与下方内容形成层次
  const contentScroll = $gsap.to('.hero-inner', {
    yPercent: 16,
    autoAlpha: 0.1,
    ease: 'none',
    scrollTrigger: { trigger: root.value, start: 'top top', end: 'bottom top', scrub: true },
  });
  const cloudScroll = $gsap.to('.hero-clouds', {
    yPercent: 22,
    ease: 'none',
    scrollTrigger: { trigger: root.value, start: 'top top', end: 'bottom top', scrub: true },
  });

  cleanup.push(() => {
    contentScroll.scrollTrigger?.kill();
    cloudScroll.scrollTrigger?.kill();
    contentScroll.kill();
    cloudScroll.kill();
  });
});

onBeforeUnmount(() => {
  cleanup.forEach((fn) => fn());
  cleanup = [];
});

function scrollToContent(): void {
  document.getElementById('content')?.scrollIntoView({ behavior: 'smooth' });
}
</script>

<template>
  <section
    ref="root"
    class="hero-root relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 pb-24 pt-24"
  >
    <!-- 背景：渐变 + 云层 + 光斑 + 漂浮粒子 -->
    <div class="hero-sky absolute inset-0" />
    <div class="hero-clouds absolute inset-0">
      <span class="hero-cloud hero-cloud--a" />
      <span class="hero-cloud hero-cloud--b" />
      <span class="hero-cloud hero-cloud--c" />
    </div>
    <div class="absolute inset-0 overflow-hidden">
      <span
        v-for="(particle, index) in particles"
        :key="index"
        class="hero-particle"
        :style="{
          left: `${particle.left}%`,
          top: `${particle.top}%`,
          width: `${particle.size}px`,
          height: `${particle.size}px`,
          opacity: particle.opacity,
          animationDelay: `${particle.delay}s`,
          animationDuration: `${particle.duration}s`,
        }"
      />
    </div>
    <div class="hero-glow absolute inset-x-0 bottom-0 h-1/2" />

    <div ref="inner" class="hero-inner relative z-10 flex flex-col items-center text-center">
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
