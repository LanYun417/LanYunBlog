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
  return !published || updated !== published;
});
</script>

<template>
  <NuxtLink :to="`/articles/${article.slug}`" class="group block h-full">
    <article
      class="flex h-full flex-col overflow-hidden rounded-2xl border border-black/6 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-[0_18px_45px_-14px_rgba(37,99,235,0.28)] dark:border-white/10 dark:bg-(--ly-card-bg)"
    >
      <div class="relative h-44 overflow-hidden bg-elevated" :style="coverStyle">
        <NuxtImg
          v-if="article.cover"
          :src="article.cover"
          :alt="article.title"
          :width="480"
          :height="264"
          sizes="sm:100vw md:50vw lg:380px"
          loading="lazy"
          class="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <span class="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent" />

        <span v-if="article.isTop" class="absolute left-4 top-4">
          <span
            class="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-primary shadow-sm backdrop-blur"
          >
            <UIcon name="i-lucide-pin" class="h-3 w-3" />置顶
          </span>
        </span>

        <div class="absolute bottom-3 left-4 flex flex-wrap items-center gap-2">
          <span
            v-if="article.categoryName"
            class="rounded-full bg-white/20 px-2.5 py-1 text-[11.5px] font-medium text-white backdrop-blur-sm"
          >
            {{ article.categoryName }}
          </span>
          <span class="text-[11.5px] text-white/85">
            {{ formatDate(article.publishedAt || article.createdAt) }}
          </span>
        </div>
      </div>

      <div class="flex flex-1 flex-col p-5">
        <h3
          class="line-clamp-2 text-[17px] font-semibold leading-snug text-highlighted transition-colors duration-300 group-hover:text-primary"
        >
          {{ article.title }}
        </h3>
        <p class="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-muted">{{ article.summary }}</p>

        <div v-if="article.tags.length" class="mb-2 mt-4 flex flex-wrap gap-2">
          <span
            v-for="tag in article.tags.slice(0, 3)"
            :key="tag.slug"
            class="rounded-full border border-black/6 bg-elevated px-2.5 py-1 text-[11.5px] text-muted transition-colors duration-300 group-hover:border-primary/20 group-hover:text-primary dark:border-white/10"
          >
            {{ tag.name }}
          </span>
        </div>

        <div
          class="mt-auto flex items-center justify-between gap-3 border-t border-black/6 pt-4 text-[12px] text-dimmed dark:border-white/10"
        >
          <span class="inline-flex shrink-0 items-center gap-1">
            <UIcon name="i-lucide-eye" class="h-3.5 w-3.5" />{{ article.views }}
          </span>
          <span v-if="updatedAfterPublish" class="hidden truncate sm:inline">
            更新于 {{ formatDateTime(article.updatedAt) }}
          </span>
          <span class="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-primary">
            阅读全文
            <UIcon
              name="i-lucide-arrow-right"
              class="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5"
            />
          </span>
        </div>
      </div>
    </article>
  </NuxtLink>
</template>
