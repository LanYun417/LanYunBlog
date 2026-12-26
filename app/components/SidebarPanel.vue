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
    class="blog-sidebar grid min-w-0 grid-cols-1 items-start gap-5 sm:grid-cols-2 lg:order-first lg:grid-cols-1"
    aria-label="博客信息"
  >
    <section v-if="author" class="blog-panel group relative isolate overflow-hidden px-4 py-6 min-[360px]:px-6">
      <div
        class="absolute inset-0 -z-10 bg-linear-to-b from-[#bddfff] via-[#eff8ff] to-transparent dark:from-[#234c78] dark:via-[#1b2a3e]"
      ></div>
      <!-- 纸飞机的航迹与下方云层相接，作者头像和文字保持可点击。 -->
      <svg
        viewBox="0 0 320 116"
        class="pointer-events-none absolute top-0 right-0 -z-10 w-full max-w-96 text-[#70acf6]"
        aria-hidden="true"
      >
        <circle cx="269" cy="72" r="36" fill="#ffdc95" opacity=".83" />
        <circle cx="269" cy="72" r="44" fill="#fff0ba" opacity=".26" />
        <path
          fill="var(--ly-card-bg)"
          opacity=".5"
          d="M0 54Q33 22 64 60Q102 41 125 75Q177 49 213 84Q240 48 280 66Q296 47 320 48V115H0Z"
        />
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
        <g
          class="motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:translate-x-1.5 motion-safe:group-hover:-translate-y-1"
        >
          <path d="m247 31 48-13-17 38-9-14-11 7 .5-11Z" fill="#9acbff" />
          <path d="m247 31 48-13-36.5 20Z" fill="#458ff1" />
          <path d="m258 49 37-31-26 24Z" fill="#1957ba" />
          <path d="m264 39 31-21-17 38Z" fill="#2174db" />
        </g>
      </svg>
      <NuxtLink to="/about" class="flex items-center gap-3 min-[360px]:gap-4">
        <UAvatar
          :src="author.avatar || '/avatar.svg'"
          :alt="author.nickname || '作者头像'"
          class="size-14 shrink-0 shadow-sm ring-3 ring-white min-[360px]:size-16 dark:ring-white/15"
        />
        <div class="min-w-0 pr-10">
          <h2 class="blog-display text-2xl leading-tight font-bold transition-colors group-hover:text-primary">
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
        <svg class="ml-auto h-4 w-14 text-orange-400" viewBox="0 0 56 16" aria-hidden="true" fill="none">
          <path d="m1 13 11-7 9 5L34 2l8 6 10-5v13H1Z" fill="currentColor" opacity=".12" />
          <path d="m1 13 11-7 9 5L34 2l8 6 10-5" stroke="currentColor" stroke-linejoin="round" stroke-width="1.7" />
          <circle cx="52" cy="3" r="2.5" fill="currentColor" />
        </svg>
      </h2>
      <ol class="space-y-4">
        <li v-for="(item, index) in hot?.items" :key="item.id">
          <NuxtLink
            :to="`/articles/${item.slug}`"
            class="flex items-baseline gap-3 text-[14px] transition-colors hover:text-primary"
            :title="item.title"
          >
            <span
              class="blog-display shrink-0 text-[17px] leading-none font-bold italic tabular-nums"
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
            class="flex items-center gap-3 text-sm transition-colors hover:text-primary"
          >
            <span class="min-w-0 truncate">{{ item.name }}</span>
            <span
              v-if="stats?.articles"
              aria-hidden="true"
              class="ml-auto h-1.5 w-[38%] shrink-0 overflow-hidden rounded-full bg-(--ly-soft-bg)"
            >
              <span
                class="block h-full rounded-full bg-linear-to-r from-[#78cfea] to-[#4188ed]"
                :style="{ width: (item.count / stats.articles) * 100 + '%' }"
              />
            </span>
            <span class="w-6 shrink-0 text-right text-dimmed tabular-nums">{{ item.count }}</span>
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
          class="blog-tag inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] text-muted"
          :style="{ '--tag-color': tag.color || 'var(--ui-primary)' }"
        >
          <span class="size-1.5 shrink-0 rounded-full bg-(--tag-color)" />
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
