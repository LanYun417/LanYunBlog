<script setup lang="ts">
import type { AuthorSettings, SiteStats } from '#shared/types/blog';

const props = defineProps<{
  author?: AuthorSettings;
  stats?: SiteStats;
}>();

const socials = computed(() => props.author?.socials?.filter((item) => item.url) ?? []);

const metrics = computed(() => [
  { label: '文章', value: props.stats?.articles ?? 0 },
  { label: '分类', value: props.stats?.categories ?? 0 },
  { label: '访问', value: props.stats?.views ?? 0 },
]);

function scrollToContent(): void {
  document.getElementById('content')?.scrollIntoView({ behavior: 'smooth' });
}
</script>

<template>
  <section
    class="ly-hero relative flex min-h-[560px] items-center justify-center overflow-hidden px-4 pb-24 pt-24 sm:min-h-[620px]"
  >
    <div class="relative z-10 flex flex-col items-center text-center">
      <div class="rounded-full bg-white/15 p-1.5 backdrop-blur-sm transition-transform duration-300 hover:scale-105">
        <UAvatar
          :src="author?.avatar"
          :alt="author?.nickname"
          :text="author?.nickname?.slice(0, 1)"
          class="h-20 w-20 text-2xl ring-2 ring-white/70 sm:h-24 sm:w-24 sm:text-3xl"
        />
      </div>

      <h1 class="mt-6 text-[30px] font-semibold tracking-tight text-white sm:text-[42px]">
        {{ author?.nickname || '站长' }}
      </h1>
      <p class="mt-3 max-w-xl text-[15px] text-white/80">{{ author?.bio || '记录，是另一种存在方式' }}</p>

      <div class="mt-8 flex items-center gap-8 sm:mt-9 sm:gap-16">
        <div v-for="item in metrics" :key="item.label" class="flex flex-col items-center">
          <span class="text-[26px] font-semibold text-white">{{ item.value }}</span>
          <span class="mt-1 text-[12px] uppercase tracking-[0.2em] text-white/60">{{ item.label }}</span>
        </div>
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
            class="icon-action rounded-full bg-white/10 text-white ring-1 ring-white/10 backdrop-blur-sm hover:bg-white/20 hover:ring-white/30"
            :aria-label="item.name"
          />
        </UTooltip>
      </div>
    </div>

    <UTooltip text="向下浏览">
      <button
        type="button"
        class="icon-action absolute bottom-8 left-1/2 z-10 -translate-x-1/2 rounded-full p-2 text-white/70 ring-1 ring-white/0 hover:bg-white/10 hover:text-white hover:ring-white/25"
        aria-label="向下浏览文章列表"
        @click="scrollToContent"
      >
        <UIcon name="i-lucide-chevron-down" class="h-6 w-6 animate-bounce" />
      </button>
    </UTooltip>
  </section>
</template>
