<script setup lang="ts">
/** 归档页：按月份浏览全部文章，数据来自 SiteContext 已有的 archives 索引 */
const { data } = await useSiteContext();

const archives = computed(() => data.value?.archives ?? []);
const route = useRoute();
const router = useRouter();

/** 当前月份：URL 查询参数 ?m=2026-12，默认最新一个月 */
const activeMonth = computed(() => {
  const requested = String(route.query.m ?? '');
  if (/^\d{4}-\d{2}$/.test(requested) && archives.value.some((item) => item.month === requested)) return requested;
  return archives.value[0]?.month ?? '';
});

function selectMonth(month: string): void {
  void router.replace({ query: { ...route.query, m: month } });
}

/** 2026-12 → 2026 年 12 月 */
function monthLabel(month: string): string {
  const [year, mon] = month.split('-');
  return `${year} 年 ${Number(mon)} 月`;
}

const abs = useSeoUrl();

usePageSeo({
  title: '文章归档',
  description: () => `按月份浏览全部文章，共 ${archives.value.length} 个月份归档`,
  path: '/archives',
  jsonLd: () => [
    collectionPageJsonLd('文章归档', '按月份浏览全部文章'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '文章归档', path: '/archives' },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8" data-reveal>
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">文章归档</h1>
        <p class="mt-1.5 text-[14px] text-muted">按月份回顾写过的文章 · 共 {{ archives.length }} 个月份</p>
      </header>

      <div v-if="archives.length" class="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <!-- 月份列表 -->
        <aside class="lg:sticky lg:top-20 lg:self-start">
          <div data-reveal-group data-reveal-stagger="0.04" class="flex flex-wrap gap-2 lg:flex-col">
            <button
              v-for="item in archives"
              :key="item.month"
              type="button"
              data-reveal-item
              class="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors"
              :class="
                item.month === activeMonth
                  ? 'border-primary bg-primary text-white'
                  : 'border-muted bg-default text-muted hover:border-primary hover:text-primary'
              "
              @click="selectMonth(item.month)"
            >
              <span>{{ monthLabel(item.month) }}</span>
              <span class="text-[11px] opacity-70">{{ item.count }}</span>
            </button>
          </div>
        </aside>

        <!-- 当月文章（复用列表组件，关闭页头与搜索） -->
        <div>
          <h2 v-if="activeMonth" class="mb-4 text-[17px] font-semibold text-highlighted" data-reveal>
            {{ monthLabel(activeMonth) }}
            <span class="ml-1 text-[13px] font-normal text-muted">
              {{ archives.find((item) => item.month === activeMonth)?.count }} 篇
            </span>
          </h2>
          <ArticleList
            v-if="activeMonth"
            :key="activeMonth"
            :month="activeMonth"
            :show-header="false"
            :searchable="false"
            :page-size="20"
            :categories="data?.categories"
            :tags="data?.tags"
            :stats="data?.stats"
          />
        </div>
      </div>

      <UEmpty v-else icon="i-lucide-calendar-x" title="暂无归档" description="发布第一篇文章后就会出现在这里。" />
    </UContainer>
  </div>
</template>
