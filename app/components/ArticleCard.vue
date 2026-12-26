<script setup lang="ts">
import type { ArticleSummary } from '#shared/types/blog';

const props = defineProps<{ article: ArticleSummary; grid: boolean; eager: boolean }>();
const published = computed(() => props.article.publishedAt || props.article.createdAt);
const coverFailed = ref(false);
watch(
  () => props.article.cover,
  () => {
    coverFailed.value = false;
  },
);
</script>

<template>
  <article
    class="blog-panel group relative flex min-w-0 transition-[border-color,box-shadow] hover:border-primary/30 hover:shadow-md"
    :class="grid ? 'flex-col' : 'items-start gap-3 p-3.5 sm:items-stretch sm:gap-5 sm:p-5 xl:gap-6'"
  >
    <div
      class="relative shrink-0 overflow-hidden bg-(--ly-soft-bg)"
      :class="
        grid
          ? 'aspect-[2/1] w-full rounded-t-[15px]'
          : 'aspect-square w-[31%] rounded-xl sm:aspect-auto sm:min-h-36 sm:w-[32%]'
      "
    >
      <img
        v-if="article.cover && !coverFailed"
        :src="article.cover"
        alt=""
        :loading="eager ? 'eager' : 'lazy'"
        decoding="async"
        class="absolute inset-0 size-full object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
        @error="coverFailed = true"
      />
      <div v-else class="absolute inset-0 grid place-items-center bg-primary/10 text-primary/70">
        <UIcon name="i-lucide-notebook-pen" class="size-1/3" />
      </div>
      <span
        v-if="article.isTop"
        class="absolute top-2 left-2 inline-flex items-center gap-1 rounded-md bg-[#246fe5] px-2 py-1 text-xs font-medium text-white shadow-sm sm:top-3 sm:left-3"
      >
        <UIcon name="i-lucide-pin" class="size-3.5 rotate-30" />置顶
      </span>
    </div>
    <div class="flex min-w-0 flex-1 flex-col" :class="grid ? 'p-5' : 'sm:py-1'">
      <h3
        class="font-semibold text-balance sm:text-pretty text-highlighted transition-colors group-hover:text-primary"
        :class="grid ? 'text-lg' : 'text-[16px] sm:text-[20px]'"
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
          class="relative flex-wrap gap-1.5"
          :class="grid ? 'flex w-full pt-1' : 'ml-auto hidden sm:flex'"
        >
          <NuxtLink
            v-for="tag in article.tags.slice(0, 3)"
            :key="tag.slug"
            :to="`/tags/${tag.slug}`"
            class="rounded-md bg-(--ly-soft-bg) px-2 py-1 text-xs text-muted transition-colors hover:bg-primary/10 hover:text-primary"
          >
            # {{ tag.name }}
          </NuxtLink>
        </div>
      </div>
    </div>
  </article>
</template>
