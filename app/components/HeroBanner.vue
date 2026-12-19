<script setup lang="ts">
import type { AuthorSettings, SiteStats } from '#shared/types/blog';

const props = defineProps<{
  author?: AuthorSettings;
  stats?: SiteStats;
  banner?: string;
}>();

const socials = computed(
  () => props.author?.socials?.filter((item) => item.url && !item.url.startsWith('mailto:')) ?? [],
);

/** 联系方式复制：公共 composable（Clipboard API + execCommand 降级） */
const { copyContact } = useCopyContact();

/** 联系方式点击复制：邮箱走专用字段，微信走 author.wechat（后台「关于我」可填） */
const contacts = computed(() => {
  const list: Array<{ key: string; label: string; icon: string; value: string }> = [];
  if (props.author?.email) list.push({ key: 'email', label: '邮箱', icon: 'i-lucide-mail', value: props.author.email });
  if (props.author?.wechat)
    list.push({ key: 'wechat', label: '微信', icon: 'i-lucide-message-circle', value: props.author.wechat });
  return list;
});

/** 统计指标：SSR 即输出真实值，不做客户端补间，避免动画框架把内容卡在不可见 */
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

/** 默认横幅按 Lyblog 的观感只做低透明度点缀；后台自定义的图才完整展示 */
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

function scrollToContent(): void {
  document.getElementById('content')?.scrollIntoView({ behavior: 'smooth' });
}
</script>

<template>
  <section
    class="hero-root relative flex h-screen flex-col items-center justify-center overflow-hidden transition-[filter] duration-500 dark:brightness-85"
  >
    <!-- Lyblog 渐变天空 -->
    <div class="absolute inset-0 bg-[linear-gradient(to_top,#48c6ef_0%,#6f86d6_100%)]" />

    <!-- 横幅背景图（后台可更换）：默认图按 Lyblog 以 10% 透明度点缀，自定义图完整展示 -->
    <img
      v-if="banner && !bannerFailed"
      :src="banner"
      alt=""
      class="hero-banner-img absolute inset-0 h-full w-full object-cover transition-opacity duration-500"
      :class="isDefaultBanner ? 'opacity-10' : 'opacity-100'"
      @error="bannerFailed = true"
    />

    <!-- 自定义图时压暗底部，保证白色文字对比 -->
    <div
      v-if="banner && !bannerFailed && !isDefaultBanner"
      class="absolute inset-0 bg-linear-to-t from-[#16345f]/60 via-[#16345f]/10 to-transparent"
    />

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

    <div class="relative z-10 flex flex-col items-center px-4 text-center">
      <UAvatar
        :src="author?.avatar"
        :alt="author?.nickname"
        :text="author?.nickname?.slice(0, 1)"
        class="hero-avatar hero-fade hero-fade-0 size-24 h-24 w-24 border-4 border-white/80 text-3xl shadow-2xl transition-transform duration-500 hover:scale-110"
      />

      <h1 class="hero-name hero-fade hero-fade-1 mt-6 text-4xl font-bold text-white text-shadow-lg">
        {{ author?.nickname || '站长' }}
      </h1>
      <span class="hero-divider hero-fade hero-fade-1 mt-4 h-1 w-24 rounded-full bg-white/60" />

      <p class="hero-bio hero-fade hero-fade-2 mt-6 max-w-xl text-lg font-light text-white/90 text-shadow-md">
        {{ author?.bio || '记录，是另一种存在方式' }}
      </p>

      <div class="hero-fade hero-fade-3 mt-8 flex items-center space-x-8">
        <template v-for="(item, index) in metrics" :key="item.key">
          <span v-if="index > 0" class="hero-stat h-8 w-px bg-white/30" aria-hidden="true" />
          <div class="hero-stat flex flex-col items-center transition-transform duration-300 hover:scale-110">
            <span class="text-2xl font-bold tabular-nums text-white text-shadow-md">
              {{ item.value }}
            </span>
            <span class="mt-1 text-sm text-white/80">{{ item.label }}</span>
          </div>
        </template>
      </div>

      <div
        v-if="socials.length || contacts.length"
        class="hero-fade hero-fade-4 mt-8 flex items-center justify-center space-x-4"
      >
        <UTooltip v-for="item in socials" :key="item.url" :text="item.name">
          <!-- 原生 a + flex 居中：UButton 的 gap-2/p-2 + 两个空 slot 会把图标推离圆心 -->
          <a
            :href="item.url"
            target="_blank"
            rel="noopener"
            class="hero-social flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition-all duration-300 hover:scale-110 hover:bg-white/30"
            :aria-label="item.name"
          >
            <UIcon :name="item.icon || 'i-lucide-link'" class="size-5 shrink-0" />
          </a>
        </UTooltip>
        <UTooltip v-for="item in contacts" :key="item.key" :text="`点击复制${item.label}`">
          <button
            type="button"
            class="hero-social flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-sm transition-all duration-300 hover:scale-110 hover:bg-white/30"
            :aria-label="`复制${item.label}`"
            @click="copyContact(item.label, item.value)"
          >
            <UIcon :name="item.icon" class="size-5 shrink-0" />
          </button>
        </UTooltip>
      </div>
    </div>

    <UTooltip text="向下浏览">
      <button
        type="button"
        class="hero-hint icon-action absolute bottom-8 left-1/2 z-10 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white"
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
            class="size-6 animate-bounce"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
    </UTooltip>
  </section>
</template>
