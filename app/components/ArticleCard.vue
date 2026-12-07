<script setup lang="ts">
import type { ArticleSummary } from '#shared/types/blog';

const props = defineProps<{ article: ArticleSummary }>();

const coverStyle = computed(() => {
  if (props.article.cover) return {};
  const seed = props.article.id % 5;
  const gradients = [
    'linear-gradient(135deg,#dbeafe,#93c5fd)',
    'linear-gradient(135deg,#e0f2fe,#7dd3fc)',
    'linear-gradient(135deg,#ede9fe,#c4b5fd)',
    'linear-gradient(135deg,#dcfce7,#86efac)',
    'linear-gradient(135deg,#fef3c7,#fcd34d)',
  ];
  return { background: gradients[seed] };
});

/** 修改时间：与发布时间不一致才展示（含同一天内的修改，展示到分钟） */
const updatedAfterPublish = computed(() => {
  const updated = props.article.updatedAt;
  if (!updated) return false;
  const published = props.article.publishedAt || props.article.createdAt;
  // 全时间戳比较：同一天内的修改也算修改，用「日期+时间」展示避免同日的冗余感
  return !published || updated !== published;
});
</script>

<template>
  <NuxtLink :to="`/articles/${article.slug}`" class="group block">
    <article
      class="grid gap-5 rounded-2xl border border-black/[0.06] bg-white p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-[0_12px_36px_rgba(16,24,40,0.08)] dark:border-white/10 dark:bg-[var(--ly-card-bg)] md:grid-cols-[1fr_240px] sm:p-6"
    >
      <div class="flex min-w-0 flex-col">
        <div class="flex flex-wrap items-center gap-2">
          <UBadge v-if="article.isTop" color="primary" variant="solid" size="sm">置顶</UBadge>
          <UBadge v-if="article.categoryName" color="primary" variant="soft" size="sm">
            {{ article.categoryName }}
          </UBadge>
          <span class="text-[12px] text-dimmed">
            {{ formatDate(article.publishedAt || article.createdAt) }}
            <template v-if="updatedAfterPublish"> · 更新于 {{ formatDateTime(article.updatedAt) }}</template>
          </span>
        </div>

        <h2
          class="mt-3 text-[19px] font-semibold leading-snug text-highlighted transition-colors group-hover:text-primary sm:text-[20px]"
        >
          {{ article.title }}
        </h2>
        <p class="mt-2 line-clamp-2 text-[14px] leading-relaxed text-muted">{{ article.summary }}</p>

        <div class="mt-auto flex flex-wrap items-center gap-3 pt-4 text-[12.5px] text-dimmed">
          <span class="inline-flex items-center gap-1 transition-colors group-hover:text-primary"
            ><UIcon name="i-lucide-eye" class="h-3.5 w-3.5 transition-transform group-hover:scale-110" />{{
              article.views
            }}</span
          >
          <span v-if="article.tags.length" class="inline-flex items-center gap-1.5">
            <UIcon name="i-lucide-tag" class="h-3.5 w-3.5 transition-transform group-hover:-rotate-12" />
            <span v-for="tag in article.tags.slice(0, 3)" :key="tag.slug" class="rounded-full bg-elevated px-2 py-0.5">
              {{ tag.name }}
            </span>
          </span>
          <span
            class="ml-auto inline-flex items-center gap-1 font-medium text-primary opacity-0 transition-all duration-200 group-hover:opacity-100"
          >
            阅读全文<UIcon
              name="i-lucide-arrow-right"
              class="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </span>
        </div>
      </div>

      <div
        class="relative order-first h-44 overflow-hidden rounded-xl bg-elevated md:order-last md:h-full md:min-h-[150px]"
        :style="coverStyle"
      >
        <img
          v-if="article.cover"
          :src="article.cover"
          :alt="article.title"
          loading="lazy"
          class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <span class="absolute inset-0 bg-black/0 transition-colors duration-300 group-hover:bg-black/10" />
        <span
          class="absolute right-3 top-3 flex h-7 w-7 translate-y-1 items-center justify-center rounded-full bg-white/90 text-primary opacity-0 shadow-sm transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
        >
          <UIcon name="i-lucide-arrow-up-right" class="h-3.5 w-3.5" />
        </span>
      </div>
    </article>
  </NuxtLink>
</template>
