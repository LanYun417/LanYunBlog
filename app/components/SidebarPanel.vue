<script setup lang="ts">
import { usePublicArticlesApi } from '~/api';
import type { AuthorSettings, CategoryNode, SiteStats, Tag } from '#shared/types/blog';

const props = defineProps<{
  categories?: CategoryNode[];
  tags?: Tag[];
  stats?: SiteStats;
  author?: AuthorSettings;
}>();

const { data: hot } = await usePublicArticlesApi({ pageSize: 5, sort: 'views' });
const metrics = computed(() => [
  { name: '文章', count: props.stats?.articles ?? 0 },
  { name: '分类', count: props.stats?.categories ?? 0 },
  { name: '访问', count: props.stats?.views ?? 0 },
]);

// 与分类页的口径一致，父分类包含子分类的文章。
const categories = computed(() => {
  const walk = (node: CategoryNode): number =>
    node.articleCount + node.children.reduce((sum, child) => sum + walk(child), 0);
  return props.categories?.map((node) => ({ ...node, count: walk(node) }));
});
</script>

<template>
  <aside
    class="blog-sidebar grid min-w-0 items-start gap-5 sm:grid-cols-2 lg:order-first lg:grid-cols-1"
    aria-label="博客信息"
  >
    <section v-if="author" class="blog-panel relative isolate overflow-hidden p-6">
      <div
        class="absolute inset-0 -z-10 bg-linear-to-b from-[#e1efff] via-[#f4f9ff] to-transparent dark:from-[#203d60] dark:via-[#1b2a3e]"
      ></div>
      <!-- 纸飞机的航迹与下方云层相接，作者头像和文字保持可点击。 -->
      <svg
        viewBox="0 0 320 116"
        class="pointer-events-none absolute inset-x-0 top-0 -z-10 w-full text-[#70acf6]"
        aria-hidden="true"
      >
        <path
          fill="var(--ly-card-bg)"
          opacity=".72"
          d="M0 85Q16 74 35 85T85 89Q122 69 148 91Q167 82 190 88Q213 67 243 80Q256 56 279 66Q288 33 320 40V116H0Z"
        />
        <path
          d="M223 91c21-5 28-21 20-22-11-2-9 21 29-18"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-dasharray="3.6 4.6"
        />
        <path d="m247 31 48-13-17 38-9-14-11 7 .5-11Z" fill="#93c4fa" />
        <path d="m247 31 48-13-36.5 20Z" fill="#63a5f4" />
        <path d="m258 49 37-31-26 24Z" fill="#2879db" />
        <path d="m264 39 31-21-17 38Z" fill="#4a95ef" />
      </svg>
      <NuxtLink to="/about" class="group flex items-center gap-4">
        <UAvatar
          :src="author.avatar || '/avatar.svg'"
          :alt="author.nickname || '作者头像'"
          class="size-16 shrink-0 shadow-sm ring-3 ring-white dark:ring-white/15"
        />
        <div class="min-w-0 pr-10">
          <h2 class="text-[20px] font-bold tracking-tight transition-colors group-hover:text-primary">
            {{ author.nickname || '站长' }}
          </h2>
          <p v-if="author.bio" class="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">{{ author.bio }}</p>
        </div>
      </NuxtLink>
      <dl v-if="stats" class="mt-6 grid grid-cols-3 divide-x divide-(--ly-card-border) text-center">
        <div v-for="item in metrics" :key="item.name" class="flex flex-col-reverse gap-1">
          <dt class="text-[13px] text-muted">{{ item.name }}</dt>
          <dd class="text-xl leading-tight font-bold tabular-nums">{{ item.count.toLocaleString('zh-CN') }}</dd>
        </div>
      </dl>
    </section>

    <section class="blog-panel p-5 sm:p-6">
      <h2 class="mb-4 flex items-center gap-2 text-[17px] font-bold">
        <UIcon name="i-lucide-flame" class="size-5 text-[#f57a43]" />热门文章
      </h2>
      <ol class="space-y-4">
        <li v-for="(item, index) in hot?.items" :key="item.id">
          <NuxtLink
            :to="`/articles/${item.slug}`"
            class="flex items-baseline gap-3 text-[14px] transition-colors hover:text-primary"
            :title="item.title"
          >
            <span
              class="shrink-0 text-[16px] leading-none font-bold italic tabular-nums"
              :class="['text-[#f0645b]', 'text-[#ef8c37]', 'text-[#db9f1a]'][index] || 'text-dimmed'"
              >{{ String(index + 1).padStart(2, '0') }}</span
            >
            <span class="truncate">{{ item.title }}</span>
          </NuxtLink>
        </li>
        <li v-if="!hot?.items.length" class="text-sm text-muted">暂无文章</li>
      </ol>
    </section>

    <section v-if="categories?.length" class="blog-panel p-5 sm:p-6">
      <h2 class="mb-4 flex items-center gap-2 text-[17px] font-bold">
        <UIcon name="i-lucide-folder-open" class="size-5 text-primary" />文章分类
        <NuxtLink to="/categories" class="ml-auto text-[13px] font-normal text-muted hover:text-primary"
          >查看全部</NuxtLink
        >
      </h2>
      <ul class="space-y-3">
        <li v-for="item in categories" :key="item.id">
          <NuxtLink
            :to="`/categories/${item.slug}`"
            class="flex justify-between gap-2 text-sm transition-colors hover:text-primary"
          >
            {{ item.name }}<span class="text-dimmed tabular-nums">{{ item.count }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section v-if="tags?.length" class="blog-panel p-5 sm:p-6">
      <h2 class="mb-4 flex items-center gap-2 text-[17px] font-bold">
        <UIcon name="i-lucide-tags" class="size-5 text-primary" />标签
      </h2>
      <div class="flex flex-wrap gap-2">
        <NuxtLink
          v-for="tag in tags.slice(0, 14)"
          :key="tag.id"
          :to="`/tags/${tag.slug}`"
          class="inline-flex items-center gap-1.5 rounded-lg bg-(--ly-soft-bg) px-2.5 py-1.5 text-[13px] text-muted transition-colors hover:bg-primary/10 hover:text-primary"
        >
          <span class="size-1.5 rounded-full" :style="{ backgroundColor: tag.color || 'var(--ui-primary)' }" />
          {{ tag.name }} <span class="text-xs text-dimmed">{{ tag.articleCount }}</span>
        </NuxtLink>
      </div>
    </section>
  </aside>
</template>

<style scoped>
/* 较矮的桌面优先收紧卡片间距，让更多标签能直接看到。 */
@media (min-width: 64rem) and (max-height: 64rem) {
  .blog-sidebar {
    gap: 1rem;
  }
  .blog-sidebar > section {
    padding-block: 1rem;
  }
}
</style>
