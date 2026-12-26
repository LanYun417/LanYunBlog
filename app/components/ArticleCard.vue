<script setup lang="ts">
import type { ArticleSummary } from '#shared/types/blog';

const props = defineProps<{ article: ArticleSummary; grid: boolean; eager: boolean }>();
const published = computed(() => props.article.publishedAt || props.article.createdAt);
</script>

<template>
  <article
    class="blog-panel group relative flex min-w-0 transition-[border-color,box-shadow,translate] duration-300 hover:border-primary/25 hover:shadow-md motion-safe:hover:-translate-y-0.5"
    :class="grid ? 'flex-col' : 'items-start gap-3 p-3 sm:items-stretch sm:gap-5 sm:p-4 sm:pr-6 xl:gap-6'"
  >
    <div
      class="relative shrink-0 overflow-hidden bg-(--ly-soft-bg)"
      :class="
        grid
          ? 'aspect-[2/1] w-full rounded-t-[15px]'
          : 'aspect-square w-[31%] rounded-xl sm:aspect-auto sm:min-h-36 sm:w-[33%]'
      "
    >
      <ArticleCover :article="article" :eager="eager" />
      <span
        v-if="article.isTop"
        class="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-[#246fe5] px-2 py-1 text-xs font-medium text-white shadow-sm sm:top-3 sm:left-3"
      >
        <UIcon name="i-lucide-pin" class="size-3.5 rotate-30" />置顶
      </span>
    </div>
    <div class="flex min-w-0 flex-1 flex-col" :class="grid ? 'p-5' : 'sm:py-1'">
      <h3
        class="font-bold text-balance sm:text-pretty text-highlighted transition-colors group-hover:text-primary"
        :class="grid ? 'text-lg' : 'text-[16px] sm:text-[21px]'"
      >
        <NuxtLink :to="`/articles/${article.slug}`" class="after:absolute after:inset-0 after:rounded-2xl">
          <span class="line-clamp-2 leading-snug">{{ article.title }}</span>
        </NuxtLink>
      </h3>
      <p
        v-if="article.summary"
        class="mt-1.5 line-clamp-2 text-pretty sm:max-w-[29em] text-[13px] leading-relaxed text-muted sm:mt-2 sm:text-[15px] sm:leading-6"
      >
        {{ article.summary }}
      </p>
      <div
        class="mt-auto flex flex-wrap items-center gap-x-2 sm:gap-x-4 gap-y-2 pt-3 text-xs text-dimmed sm:pt-5 sm:text-[13px]"
      >
        <time
          :datetime="published.replace(' ', 'T')"
          class="inline-flex items-center gap-1.5 tabular-nums"
          :title="
            article.updatedAt && article.updatedAt !== published
              ? `更新于 ${formatDateTime(article.updatedAt)}`
              : undefined
          "
        >
          <UIcon name="i-lucide-calendar-days" class="size-3.5 sm:size-4" />{{ formatDate(published) }}
        </time>
        <NuxtLink
          v-if="article.categoryName && article.categorySlug"
          :to="`/categories/${article.categorySlug}`"
          class="relative items-center gap-1.5 hover:text-primary"
          :class="grid ? 'inline-flex' : 'hidden sm:inline-flex'"
        >
          <UIcon name="i-lucide-folder" class="size-4" />{{ article.categoryName }}
        </NuxtLink>
        <span class="inline-flex items-center gap-1.5 tabular-nums" :aria-label="`${article.views} 次阅读`">
          <UIcon name="i-lucide-eye" class="size-4" />{{ formatNumber(article.views) }}
        </span>
        <div
          v-if="article.tags.length"
          class="relative flex-wrap gap-3"
          :class="grid ? 'flex w-full pt-1' : 'ml-auto hidden sm:flex'"
        >
          <NuxtLink
            v-for="tag in article.tags.slice(0, 3)"
            :key="tag.slug"
            :to="`/tags/${tag.slug}`"
            class="inline-flex items-center gap-1 text-[13px] text-muted transition-colors hover:text-primary"
          >
            <span :style="{ color: tag.color || 'var(--ui-primary)' }" aria-hidden="true">#</span>{{ tag.name }}
          </NuxtLink>
        </div>
      </div>
    </div>
  </article>
</template>
