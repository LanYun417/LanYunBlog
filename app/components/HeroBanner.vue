<script setup lang="ts">
import type { AuthorSettings, SiteStats } from '#shared/types/blog';
import { buildSocialContacts } from '~/utils/social';

const props = defineProps<{
  author?: AuthorSettings;
  stats?: SiteStats;
  banner?: string;
}>();

/** 联系方式复制：公共 composable（Clipboard API + execCommand 降级） */
const { copyContact } = useCopyContact();

/**
 * 社交方式：与关于页共用同一份口径（buildSocialContacts），
 * 后台填了邮箱/微信/GitHub/微博/X，客户端各处都会全部显示。
 */
const contacts = computed(() => buildSocialContacts(props.author));

/** 统计指标：SSR 即输出真实值，首屏时间线在进入统计步骤时再从 0 补间 */
const metrics = computed(() => [
  { key: 'articles' as const, label: '文章', value: props.stats?.articles ?? 0 },
  { key: 'categories' as const, label: '分类', value: props.stats?.categories ?? 0 },
  { key: 'views' as const, label: '访问', value: props.stats?.views ?? 0 },
]);

/** 背景图加载失败时回落到渐变，不让横幅变白板 */
const bannerFailed = ref(false);
watch(
  () => props.banner,
  () => {
    bannerFailed.value = false;
  },
);

const isDefaultBanner = computed(() => !props.banner || props.banner === '/background.webp');

/**
 * 50 个上升粒子：用确定性伪随机（mulberry32）生成位置与节奏，
 * 服务端与客户端得到同一份值，避免水合 mismatch。
 */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const particles = Array.from({ length: 50 }, (_, index) => {
  const rand = mulberry32(index + 1);
  return {
    left: rand() * 100,
    top: rand() * 100,
    size: 3 + rand() * 2,
    delay: rand() * 6,
    duration: 2 + rand() * 4,
  };
});

/** 向下浏览：平滑滚动一屏（100vh），尊重系统的减少动效设置 */
function scrollToContent(): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({
    top: window.innerHeight,
    behavior: reduced ? 'auto' : 'smooth',
  });
}
</script>

<template>
  <section
    data-hero-timeline
    class="hero-root relative flex min-h-svh flex-col items-center justify-center overflow-hidden py-20 transition-[filter] duration-500 dark:brightness-85"
  >
    <img
      v-if="banner && !bannerFailed"
      :src="banner"
      alt=""
      fetchpriority="high"
      data-parallax="0.06"
      class="hero-banner-img absolute inset-0 h-full w-full object-cover"
      :class="{ 'hero-sea': isDefaultBanner }"
      @error="bannerFailed = true"
    />

    <div class="hero-shade absolute inset-0" :class="{ 'hero-custom': !isDefaultBanner }" aria-hidden="true" />

    <!-- Lyblog 上升粒子：50 个白色小点缓慢飘过 -->
    <div class="hero-particles absolute inset-0" aria-hidden="true">
      <span
        v-for="(item, index) in particles"
        :key="index"
        class="hero-particle"
        :style="{
          left: `${item.left}%`,
          top: `${item.top}%`,
          width: `${item.size}px`,
          height: `${item.size}px`,
          'animation-delay': `${item.delay}s`,
          'animation-duration': `${item.duration}s`,
        }"
      />
    </div>

    <div class="relative z-10 flex w-full flex-col items-center px-4 text-center text-white">
      <UAvatar
        :src="author?.avatar"
        :alt="author?.nickname"
        :text="author?.nickname?.slice(0, 1)"
        data-hero-step
        class="hero-avatar size-24 shrink-0 border-4 border-white/90 text-3xl shadow-xl ring-1 ring-white/55 ring-offset-5 ring-offset-transparent motion-safe:transition-transform motion-safe:duration-500 motion-safe:hover:scale-105 sm:size-28"
      />

      <h1 data-hero-step class="blog-display mt-5 text-3xl leading-tight font-bold text-shadow-md sm:text-4xl">
        {{ author?.nickname || '站长' }}
      </h1>
      <span data-hero-step aria-hidden="true" class="hero-divider mt-3 flex items-center gap-3">
        <span class="h-px w-14 bg-linear-to-r from-transparent to-white/90" />
        <svg viewBox="0 0 28 23" class="w-6 drop-shadow-sm" fill="currentColor">
          <path d="M1 7 27 1 9 12Z M11 13 27 1 17 22Z" />
          <path d="m9 12 18-11-16 12-2 5z" opacity=".6" />
        </svg>
        <span class="h-px w-14 bg-linear-to-l from-transparent to-white/90" />
      </span>

      <p data-hero-step class="hero-bio mt-4 max-w-xl text-base tracking-[.12em] text-shadow-md sm:text-lg">
        {{ author?.bio || '记录，是另一种存在方式' }}
      </p>

      <div
        data-hero-step="stats"
        class="mt-8 grid w-full max-w-72 grid-cols-[1fr_1px_1fr_1px_1fr] items-center sm:max-w-80"
      >
        <template v-for="(item, index) in metrics" :key="item.key">
          <span v-if="index > 0" class="hero-stat h-8 w-px bg-white/30" aria-hidden="true" />
          <div class="hero-stat flex flex-col items-center transition-transform duration-300 hover:scale-110">
            <span :data-count-to="item.value" class="text-2xl font-bold tabular-nums text-white text-shadow-md">
              {{ item.value }}
            </span>
            <span class="mt-1 text-[13px] tracking-widest text-white/95">{{ item.label }}</span>
          </div>
        </template>
      </div>

      <div v-if="contacts.length" data-hero-step class="mt-8 flex items-center justify-center space-x-4">
        <UTooltip
          v-for="item in contacts"
          :key="item.key"
          :text="item.copy ? `点击复制${item.label}` : `打开${item.label}主页`"
        >
          <component
            :is="item.copy ? 'button' : 'a'"
            :href="item.copy ? undefined : item.href"
            :type="item.copy ? 'button' : undefined"
            :target="item.copy ? undefined : '_blank'"
            :rel="item.copy ? undefined : 'noopener noreferrer'"
            data-magnet
            class="hero-social flex size-11 items-center justify-center rounded-full border border-white/45 bg-white/15 text-white shadow-sm backdrop-blur-md transition-colors duration-300 hover:bg-white hover:text-[#265897]"
            :aria-label="item.copy ? `复制${item.label}` : `打开${item.label}`"
            @click="item.copy ? copyContact(item.label, item.value) : undefined"
          >
            <UIcon :name="item.icon" class="size-5 shrink-0" />
          </component>
        </UTooltip>
      </div>
    </div>

    <UTooltip text="向下浏览">
      <button
        type="button"
        class="hero-hint icon-action absolute bottom-5 left-1/2 z-10 grid size-10 -translate-x-1/2 place-items-center rounded-full border border-white/45 bg-white/10 text-white backdrop-blur-sm hover:bg-white/25 sm:bottom-8"
        aria-label="向下浏览文章列表"
        @click="scrollToContent"
      >
        <!-- 内联 SVG：不走 Nuxt Icon 的 mask 渲染（lucide V 形笔画在 mask 模式下视觉重心偏左上）；
             grid + place-items-center 保证圆心对齐，尺寸自身可控。
             外层 span 下移 2px：V 形（开口向上、顶点在下）视觉重心偏上，下移后在圆圈里更居中 -->
        <span class="block translate-y-0.5">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="size-6 motion-safe:animate-bounce"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
    </UTooltip>
  </section>
</template>

<style scoped>
/* 横屏高度有限，给固定导航和向下浏览按钮留出空间。 */
@media (orientation: landscape) and (max-height: 37rem) {
  .hero-root {
    padding-block: 4.5rem 3rem;
  }
  .hero-avatar {
    width: clamp(3rem, 15svh, 5.5rem);
    height: auto;
    aspect-ratio: 1;
  }
  .hero-root h1 ~ [data-hero-step] {
    margin-top: clamp(0.25rem, 5svh - 0.75rem, 1rem);
  }
  h1 {
    margin-top: clamp(0.5rem, 3svh, 1rem);
    font-size: clamp(1.5rem, 7svh, 2rem);
  }
  .hero-bio {
    font-size: 0.875rem;
  }
  .hero-stat [data-count-to] {
    font-size: 1.125rem;
    line-height: 1.25;
  }
  .hero-stat span + span {
    margin-top: 0;
  }
  .hero-social,
  .hero-hint {
    width: 2.25rem;
    height: 2.25rem;
  }
  .hero-hint {
    bottom: 0.375rem;
  }
}

@media (orientation: landscape) and (max-height: 23.5rem) {
  .hero-divider {
    display: none;
  }
}
</style>
