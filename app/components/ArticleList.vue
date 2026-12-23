<script setup lang="ts">
import { usePublicArticlesApi } from '~/api';
import type { CategoryNode, SiteStats, Tag } from '#shared/types/blog';

const props = withDefaults(
  defineProps<{
    category?: string;
    tag?: string;
    month?: string;
    searchable?: boolean;
    showHeader?: boolean;
    pagination?: boolean;
    title?: string;
    description?: string;
    pageSize?: number;
    categories?: CategoryNode[];
    tags?: Tag[];
    stats?: SiteStats;
  }>(),
  { searchable: false, showHeader: true, pagination: true, pageSize: 8 },
);

const route = useRoute();
const router = useRouter();

const page = ref(Number(route.query.page) || 1);
const keyword = ref(String(route.query.q ?? ''));
const activeQ = ref(String(route.query.q ?? ''));

const { data, pending, refresh } = await usePublicArticlesApi({
  page,
  pageSize: props.pageSize,
  category: props.category,
  tag: props.tag,
  month: props.month,
  q: activeQ,
});

const items = computed(() => data.value?.items ?? []);
const total = computed(() => data.value?.total ?? 0);

/** 页码与关键词落到地址栏，刷新与分享都能还原当前列表 */
watch([page, activeQ], () => {
  router.replace({
    query: { ...route.query, page: page.value > 1 ? page.value : undefined, q: activeQ.value || undefined },
  });
});

watch(
  () => route.query,
  (query) => {
    const nextPage = Number(query.page) || 1;
    const nextQ = String(query.q ?? '');
    if (nextPage !== page.value) page.value = nextPage;
    if (nextQ !== activeQ.value) {
      activeQ.value = nextQ;
      keyword.value = nextQ;
    }
  },
);

function applySearch(): void {
  activeQ.value = keyword.value.trim();
  page.value = 1;
  void refresh();
}

function clearSearch(): void {
  keyword.value = '';
  activeQ.value = '';
  page.value = 1;
}
</script>

<template>
  <div>
    <div v-if="showHeader" class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">{{ title || '文章' }}</h1>
        <p class="mt-1.5 text-[14px] text-muted">{{ description || `共 ${total} 篇` }}</p>
      </div>
      <form v-if="searchable" class="flex w-full items-center gap-2 sm:w-auto" @submit.prevent="applySearch">
        <UInput
          v-model="keyword"
          icon="i-lucide-search"
          placeholder="搜索标题或摘要"
          size="md"
          clearable
          class="w-full sm:w-64"
        />
        <UButton type="submit" label="搜索" />
        <UButton v-if="activeQ" variant="ghost" color="neutral" label="清除" @click="clearSearch" />
      </form>
    </div>

    <div v-if="activeQ" class="mb-5 flex items-center gap-2 text-[13px] text-muted">
      <UIcon name="i-lucide-search" class="h-4 w-4" />
      关键词「{{ activeQ }}」的结果：{{ total }} 篇
      <button type="button" class="inline-flex items-center gap-1 text-primary hover:underline" @click="clearSearch">
        <UIcon name="i-lucide-x" class="h-3.5 w-3.5" />清除搜索
      </button>
    </div>

    <div v-if="pending && !items.length" class="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
      <USkeleton v-for="index in 4" :key="index" class="h-80 w-full rounded-2xl" />
    </div>

    <div
      v-else-if="items.length"
      data-reveal-group
      data-reveal-stagger="0.08"
      class="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3"
    >
      <div v-for="article in items" :key="article.id" data-reveal-item class="h-full">
        <ArticleCard :article="article" />
      </div>
    </div>

    <UEmpty
      v-else
      icon="i-lucide-file-text"
      title="没有找到文章"
      :description="activeQ ? '换个关键词试试，或者看看全部文章。' : '这个分类下还没有内容。'"
      class="rounded-2xl border border-dashed border-black/10 bg-white py-16 transition-colors duration-300 dark:border-white/10 dark:bg-(--ly-card-bg)"
    >
      <template #actions>
        <UButton v-if="activeQ" to="/" label="查看全部文章" variant="soft" />
      </template>
    </UEmpty>

    <div v-if="pagination && total > pageSize" class="mt-8 flex justify-center">
      <UPagination v-model:page="page" :total="total" :items-per-page="pageSize" :sibling-count="1" show-edges />
    </div>
  </div>
</template>
