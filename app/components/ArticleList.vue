<script setup lang="ts">
import { usePublicArticlesApi } from '~/api';
import type { CategoryNode } from '#shared/types/blog';

const props = withDefaults(
  defineProps<{
    home?: boolean;
    category?: string;
    tag?: string;
    title?: string;
    description?: string;
    pageSize?: number;
    categories?: CategoryNode[];
  }>(),
  {
    pageSize: 8,
    category: undefined,
    tag: undefined,
    title: '',
    description: '',
    categories: () => [],
  },
);

const route = useRoute();
const router = useRouter();
const list = ref<HTMLElement>();
const page = computed(() => {
  const number = Number(route.query.page);
  return Number.isSafeInteger(number) && number > 0 ? number : 1;
});
const activeQ = computed(() => String(route.query.q ?? '').trim());
const category = computed(() =>
  props.home ? props.categories.find((item) => item.slug === route.query.category)?.slug : props.category,
);
const filters = computed(() => [{ slug: '', name: '全部文章' }, ...props.categories]);

// 视图偏好由同站 cookie 保存，首屏渲染和客户端使用相同的布局。
const view = useCookie<'list' | 'grid'>('lyblog-layout', {
  default: () => 'list',
  sameSite: 'lax',
  maxAge: 365 * 24 * 3600,
});
const layouts = [
  { value: 'list', name: '列表视图', icon: 'i-lucide-list' },
  { value: 'grid', name: '网格视图', icon: 'i-lucide-layout-grid' },
] as const;

const { data, pending, error, refresh } = await usePublicArticlesApi({
  page,
  pageSize: props.pageSize,
  category,
  tag: toRef(props, 'tag'),
  q: activeQ,
});

const items = computed(() => data.value?.items ?? []);
const total = computed(() => data.value?.total ?? 0);

async function changePage(value: number): Promise<void> {
  await router.push({ query: { ...route.query, page: value > 1 ? value : undefined } });
  list.value?.scrollIntoView({ block: 'start' });
}
</script>

<template>
  <section ref="list" class="min-w-0 scroll-mt-24" :aria-busy="pending">
    <div class="mb-4 flex min-h-10 items-center justify-between gap-3 sm:mb-5">
      <div v-if="activeQ" class="min-w-0">
        <h1 class="text-xl font-bold text-highlighted sm:text-2xl">“{{ activeQ }}” 的搜索结果</h1>
        <div class="mt-2 flex items-center gap-3 text-sm text-muted" aria-live="polite">
          共 {{ total }} 篇
          <NuxtLink
            :to="{ query: { ...route.query, q: undefined, page: undefined }, hash: home ? '#content' : '' }"
            class="inline-flex items-center gap-1 text-primary hover:underline"
          >
            <UIcon name="i-lucide-x" class="size-4" />清除搜索
          </NuxtLink>
        </div>
      </div>
      <template v-else-if="home">
        <h2 class="sr-only">文章列表</h2>
        <nav
          aria-label="按分类筛选文章"
          class="flex min-w-0 items-center gap-3 overflow-x-auto min-[360px]:gap-5 sm:gap-8 [scrollbar-width:none]"
        >
          <NuxtLink
            v-for="item in filters"
            :key="item.slug"
            :to="{ query: { category: item.slug || undefined }, hash: '#content' }"
            class="relative isolate flex h-10 shrink-0 items-center gap-2 transition-colors"
            :class="
              (category || '') === item.slug
                ? 'text-lg font-bold text-highlighted sm:text-[22px]'
                : 'text-[15px] text-muted hover:text-primary'
            "
            :aria-current="(category || '') === item.slug ? 'true' : undefined"
          >
            <span class="relative">
              {{ item.name }}
              <svg
                v-if="(category || '') === item.slug"
                viewBox="0 0 92 10"
                preserveAspectRatio="none"
                class="absolute inset-x-0 bottom-0 -z-10 h-2 w-full fill-[#9cdffa] dark:fill-primary/45"
                aria-hidden="true"
              >
                <path d="M2 4Q42 -2 91 1L87 7Q40 6 0 10Z" />
              </svg>
            </span>
            <span
              v-if="(category || '') === item.slug"
              class="hidden text-sm font-medium text-dimmed tabular-nums sm:inline"
              >{{ total }}</span
            >
          </NuxtLink>
        </nav>
      </template>
      <div v-else class="min-w-0">
        <h1 class="text-2xl font-bold text-highlighted sm:text-[28px]">{{ title || '文章' }}</h1>
        <p class="mt-1 text-sm text-muted">
          <template v-if="description">{{ description }} · </template>共 {{ total }} 篇
        </p>
      </div>
      <div role="group" aria-label="文章布局" class="blog-views flex shrink-0 items-center rounded-xl p-1">
        <button
          v-for="layout in layouts"
          :key="layout.value"
          type="button"
          :aria-label="layout.name"
          :title="layout.name"
          :aria-pressed="view === layout.value"
          class="grid h-8 w-8 min-[360px]:w-9 place-items-center rounded-lg transition-colors"
          :class="view === layout.value ? 'bg-(--ly-card-bg) text-primary shadow-sm' : 'text-dimmed hover:text-primary'"
          @click="view = layout.value"
        >
          <UIcon :name="layout.icon" class="size-4.5" />
        </button>
      </div>
    </div>
    <div v-if="pending && !items.length" class="grid gap-4" :class="view === 'grid' ? 'sm:grid-cols-2' : ''">
      <USkeleton v-for="i in 4" :key="i" class="w-full rounded-2xl" :class="view === 'grid' ? 'h-80' : 'h-48'" />
    </div>
    <div v-else-if="items.length" class="grid gap-4 sm:gap-5" :class="view === 'grid' ? 'sm:grid-cols-2' : ''">
      <template v-for="(article, index) in items" :key="article.id">
        <FeaturedArticle
          v-if="home && !activeQ && !category && page === 1 && index === 0 && view === 'list'"
          :article="article"
        />
        <ArticleCard v-else :article="article" :grid="view === 'grid'" :eager="index < 2" />
      </template>
    </div>
    <UEmpty
      v-else
      :icon="error ? 'i-lucide-wifi-off' : 'i-lucide-file-text'"
      :title="error ? '文章加载失败' : '没有找到文章'"
      :description="error ? '请稍后重试。' : activeQ ? '可以换个关键词，或查看全部文章。' : '这里还没有发布文章。'"
      class="blog-panel py-16"
    >
      <template #actions>
        <UButton v-if="error" variant="soft" label="重新加载" @click="refresh()" />
        <UButton
          v-else-if="activeQ || category || tag || page > 1"
          to="/#content"
          label="查看全部文章"
          variant="soft"
        />
      </template>
    </UEmpty>
    <div v-if="total > pageSize" class="mt-8 flex justify-center">
      <UPagination
        :page="page"
        :total="total"
        :items-per-page="pageSize"
        :sibling-count="1"
        :show-controls="true"
        :ui="{ first: 'hidden sm:inline-flex', last: 'hidden sm:inline-flex' }"
        @update:page="changePage"
      />
    </div>
  </section>
</template>
