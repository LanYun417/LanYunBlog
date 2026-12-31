<script setup lang="ts">
import type { ArticleSummary } from '#shared/types/blog';

const props = defineProps<{ article: ArticleSummary }>();
const published = computed(() => props.article.publishedAt || props.article.createdAt);
</script>

<template>
  <article
    class="group relative isolate flex min-h-64 flex-col justify-end overflow-hidden rounded-2xl bg-[#102f56] p-5 text-white shadow-md shadow-blue-950/10 sm:min-h-74 sm:p-8"
  >
    <ArticleCover :article="article" eager :scale="0.6" class="-z-20 object-[center_54%]" />
    <div class="feature-shade absolute inset-0 -z-10" />
    <div class="mb-auto flex items-center gap-3 pb-7 text-[13px] font-medium sm:pb-10">
      <span
        class="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/35 bg-white/15 px-3 py-1 text-xs tracking-wide backdrop-blur-md"
      >
        <UIcon
          :name="article.isTop ? 'i-lucide-pin' : 'i-lucide-sparkles'"
          class="size-3.5"
          :class="{ 'rotate-30': article.isTop }"
        />
        {{ article.isTop ? '置顶文章' : '最新文章' }}
      </span>
      <NuxtLink
        v-if="article.categorySlug && article.categoryName"
        :to="`/categories/${article.categorySlug}`"
        class="relative z-10 min-w-0 truncate text-white/95 hover:underline"
        >{{ article.categoryName }}</NuxtLink
      >
    </div>
    <h3 class="max-w-xl text-[22px] leading-snug font-bold text-balance text-shadow-sm sm:text-[28px] xl:text-[30px]">
      <NuxtLink :to="`/articles/${article.slug}`" class="after:absolute after:inset-0 after:rounded-2xl">
        <span class="line-clamp-2">{{ article.title }}</span>
      </NuxtLink>
    </h3>
    <p
      v-if="article.summary"
      class="mt-2 line-clamp-2 max-w-[31em] text-sm leading-relaxed text-pretty text-white/90 sm:text-[15px]"
    >
      {{ article.summary }}
    </p>
    <div class="mt-5 flex items-center gap-4 text-xs text-white/90 tabular-nums sm:text-[13px]">
      <time :datetime="published.replace(' ', 'T')" class="flex items-center gap-1.5">
        <UIcon name="i-lucide-calendar-days" class="size-4" />{{ formatDate(published) }}
      </time>
      <span class="flex items-center gap-1.5" :aria-label="`${article.views} 次阅读`">
        <UIcon name="i-lucide-eye" class="size-4" />{{ formatNumber(article.views) }}
      </span>
      <div v-if="article.tags.length" class="relative hidden min-w-0 items-center gap-3 lg:flex">
        <NuxtLink
          v-for="tag in article.tags.slice(0, 2)"
          :key="tag.slug"
          :to="`/tags/${tag.slug}`"
          class="truncate hover:underline"
          ># {{ tag.name }}</NuxtLink
        >
      </div>
      <span
        aria-hidden="true"
        class="pointer-events-none ml-auto grid size-8 shrink-0 place-items-center rounded-full border border-white/50 bg-white/10 backdrop-blur-md transition-colors group-hover:bg-white group-hover:text-[#163e70] sm:size-10"
      >
        <UIcon name="i-lucide-arrow-up-right" class="size-5" />
      </span>
    </div>
  </article>
</template>

<style scoped>
.feature-shade {
  background:
    linear-gradient(90deg, #081d3edf 0%, #0d2b5199 50%, #1739650a 95%),
    linear-gradient(0deg, #071e40ad, transparent 78%);
}
@media (max-width: 639px) {
  .feature-shade {
    background:
      linear-gradient(0deg, #081c3af5, #0b265c80 74%, #1035633b), linear-gradient(100deg, #102b4c80, transparent);
  }
}
</style>
