<script setup lang="ts">
import { usePublicArticlesApi } from '~/api';

const { data: site } = await useSiteContext();
const archives = computed(() => site.value?.archives ?? []);
const route = useRoute();
const router = useRouter();
const listing = ref<HTMLElement>();
const pageSize = 20;
const month = computed(
  () => archives.value.find((item) => item.month === route.query.m)?.month ?? archives.value[0]?.month ?? '',
);
const day = computed(() => {
  const d = route.query.d;
  return month.value === route.query.m && typeof d === 'string' && /^(0[1-9]|[12]\d|3[01])$/.test(d) ? d : undefined;
});
const page = computed(() => {
  const number = Number(route.query.page);
  return Number.isSafeInteger(number) && number > 0 ? number : 1;
});

const { data, pending, error, refresh } = await usePublicArticlesApi({ month, day, page, pageSize });
const items = computed(() => data.value?.items ?? []);
const total = computed(() => data.value?.total ?? 0);
const layout = useCookie<'timeline' | 'grid'>('lyblog-archive-layout', {
  default: () => 'timeline',
  sameSite: 'lax',
  maxAge: 365 * 24 * 3600,
});
const layouts = [
  { value: 'timeline', label: '时间线视图', icon: 'i-lucide-list-tree' },
  { value: 'grid', label: '网格视图', icon: 'i-lucide-layout-grid' },
] as const;
const heading = computed(() =>
  day.value ? `${Number(month.value.slice(-2))} 月 ${Number(day.value)} 日` : '本月文章',
);
const range = computed(() => {
  const start = archives.value.at(-1)?.month.replace('-', '.');
  const end = archives.value[0]?.month.replace('-', '.');
  return start === end ? start : `${start} — ${end}`;
});

async function selectDate(m: string, d?: string) {
  await router.push({ query: { ...route.query, m, d, page: undefined } });
  if (listing.value && listing.value.getBoundingClientRect().top < 80) {
    listing.value.scrollIntoView({ block: 'start' });
  }
}

async function changePage(value: number) {
  await router.push({ query: { ...route.query, page: value > 1 ? value : undefined } });
  listing.value?.scrollIntoView({ block: 'start' });
}

const abs = useSeoUrl();
usePageSeo({
  title: '文章归档',
  description: () => `按日期浏览全部 ${site.value?.stats.articles ?? 0} 篇文章`,
  path: '/archives',
  jsonLd: () => [
    collectionPageJsonLd('文章归档', '按日期浏览全部文章'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '文章归档', path: '/archives' },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-20 sm:pt-24 lg:pt-26">
    <UContainer>
      <CollectionHeader
        illustration="archives"
        title="文章归档"
        :description="`共 ${site?.stats.articles ?? 0} 篇文章`"
        :detail="range"
      />
      <div
        v-if="month"
        class="grid items-start gap-4 sm:gap-6 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)] xl:gap-8"
      >
        <ArchiveCalendar :archives="archives" :month="month" :day="day" :days="data?.days" @select="selectDate" />
        <section ref="listing" class="min-w-0 scroll-mt-24" aria-labelledby="archive-heading" :aria-busy="pending">
          <div class="mb-4 flex min-h-10 flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5" aria-live="polite">
              <h2 id="archive-heading" class="text-lg font-bold sm:text-[22px]">{{ heading }}</h2>
              <span
                v-if="!pending && !error"
                class="rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary sm:text-sm"
                >{{ total }} 篇</span
              >
            </div>
            <div
              role="group"
              aria-label="归档布局"
              class="flex rounded-xl border border-(--ly-card-border) bg-(--ly-card-bg) p-1"
            >
              <button
                v-for="option in layouts"
                :key="option.value"
                type="button"
                :title="option.label"
                :aria-label="option.label"
                :aria-pressed="option.value === layout"
                class="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:text-primary aria-pressed:bg-primary/10 aria-pressed:text-primary sm:w-9"
                @click="layout = option.value"
              >
                <UIcon :name="option.icon" class="size-4.5" />
              </button>
            </div>
          </div>
          <div v-if="pending" class="blog-panel space-y-5 p-5">
            <USkeleton v-for="i in 3" :key="i" class="h-18 w-full rounded-xl" />
          </div>
          <template v-else-if="items.length">
            <div v-if="layout === 'grid'" class="grid gap-5 sm:grid-cols-2">
              <ArticleCard
                v-for="(article, index) in items"
                :key="article.id"
                :article="article"
                grid
                :eager="index < 4"
              />
            </div>
            <ArchiveTimeline v-else :articles="items" />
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
          </template>
          <UEmpty
            v-else
            :icon="error ? 'i-lucide-wifi-off' : 'i-lucide-calendar-x'"
            :title="error ? '文章加载失败' : '没有找到文章'"
            class="blog-panel py-16"
          >
            <template #actions>
              <UButton v-if="error" variant="soft" label="重新加载" @click="refresh()" />
              <UButton v-else variant="soft" label="查看整月" @click="selectDate(month)" />
            </template>
          </UEmpty>
        </section>
      </div>
      <UEmpty v-else icon="i-lucide-calendar-x" title="暂无归档" description="发布第一篇文章后就会出现在这里。" />
    </UContainer>
  </div>
</template>
