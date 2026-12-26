<script setup lang="ts">
import type { ArticleSummary } from '#shared/types/blog';

const props = defineProps<{ articles: ArticleSummary[] }>();
const failed = ref(new Set<number>());
const rows = computed(() =>
  props.articles.map((article) => {
    const date = (article.publishedAt || article.createdAt).slice(0, 10);
    const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
    return { article, date, day: date.slice(8), weekday: '日一二三四五六'[weekday] };
  }),
);
</script>

<template>
  <ol class="blog-panel px-3 sm:px-7">
    <li
      v-for="({ article, date, day, weekday }, i) in rows"
      :key="article.id"
      class="group relative flex items-center gap-2.5 sm:gap-5"
    >
      <time :datetime="date" :title="date" class="flex w-8 shrink-0 flex-col items-center gap-1.5 text-dimmed sm:w-11">
        <span
          class="text-xl leading-none font-semibold text-muted tabular-nums transition-colors group-hover:text-primary sm:text-[24px]"
          >{{ day }}</span
        >
        <span class="text-xs sm:text-[13px]">周{{ weekday }}</span>
      </time>
      <span aria-hidden="true" class="relative flex w-2.5 shrink-0 self-stretch items-center justify-center">
        <span class="absolute inset-y-0 w-px bg-primary/20 group-first:top-1/2 group-last:bottom-1/2"></span>
        <span
          class="z-10 size-2.5 rounded-full border-2 border-primary bg-(--ly-card-bg) ring-4 ring-(--ly-card-bg) transition-colors group-first:bg-primary group-hover:bg-primary"
        ></span>
      </span>
      <div
        class="flex min-w-0 flex-1 items-center gap-2 border-b border-(--ly-card-border) py-5 group-last:border-0 sm:gap-5 sm:py-6"
      >
        <div class="min-w-0 flex-1">
          <h3 class="text-[15px] leading-snug font-semibold transition-colors group-hover:text-primary sm:text-[18px]">
            <NuxtLink :to="`/articles/${article.slug}`" class="after:absolute after:inset-0 after:rounded-xl">
              <span class="line-clamp-2">{{ article.title }}</span>
            </NuxtLink>
          </h3>
          <div class="mt-2 flex items-center gap-3 text-xs text-dimmed sm:mt-3 sm:gap-5 sm:text-[13px]">
            <NuxtLink
              v-if="article.categoryName && article.categorySlug"
              :to="`/categories/${article.categorySlug}`"
              class="relative inline-flex min-w-0 items-center gap-1.5 hover:text-primary"
            >
              <UIcon name="i-lucide-folder" class="size-3.5 shrink-0 sm:size-4" /><span class="truncate">{{
                article.categoryName
              }}</span>
            </NuxtLink>
            <span
              class="inline-flex shrink-0 items-center gap-1.5 tabular-nums"
              :aria-label="`${article.views} 次阅读`"
            >
              <UIcon name="i-lucide-eye" class="size-3.5 sm:size-4" />{{ formatNumber(article.views) }}
            </span>
          </div>
        </div>
        <div
          v-if="article.cover && !failed.has(article.id)"
          class="pointer-events-none hidden h-14 w-18 shrink-0 overflow-hidden rounded-lg bg-(--ly-soft-bg) min-[360px]:block sm:h-17 sm:w-30 sm:rounded-xl"
        >
          <img
            :src="article.cover"
            alt=""
            :loading="i < 4 ? 'eager' : 'lazy'"
            class="size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
            @error="failed.add(article.id)"
          />
        </div>
      </div>
    </li>
  </ol>
</template>
