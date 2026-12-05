<script setup lang="ts">
import { CHART_COLORS, GRID_STYLE, axisStyle, readChartTheme, tooltipStyle } from '~/utils/chart';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '仪表盘' });

interface DashboardData {
  counts: {
    articles: number;
    published: number;
    drafts: number;
    categories: number;
    tags: number;
    links: number;
    albums: number;
    photos: number;
    files: number;
    views: number;
  };
  recent: Array<{ id: number; title: string; slug: string; status: string; views: number; time: string }>;
  hot: Array<{ id: number; title: string; slug: string; views: number }>;
  trend: Array<{ month: string; count: number }>;
}

const { data } = await useFetch<DashboardData>('/api/admin/stats');

const { isDark } = useTheme();
const chartTheme = computed(() => readChartTheme(isDark.value));

const cards = computed(() => [
  {
    label: '文章总数',
    value: data.value?.counts.articles ?? 0,
    hint: `已发布 ${data.value?.counts.published ?? 0} 篇`,
    icon: 'i-lucide-file-text',
    tone: 'blue',
  },
  {
    label: '总访问量',
    value: data.value?.counts.views ?? 0,
    hint: '全部文章累计阅读',
    icon: 'i-lucide-eye',
    tone: 'sky',
  },
  {
    label: '分类 / 标签',
    value: `${data.value?.counts.categories ?? 0} / ${data.value?.counts.tags ?? 0}`,
    hint: '内容组织方式',
    icon: 'i-lucide-folder-tree',
    tone: 'indigo',
  },
  {
    label: '媒体资源',
    value: (data.value?.counts.photos ?? 0) + (data.value?.counts.files ?? 0),
    hint: '照片与文件数量',
    icon: 'i-lucide-images',
    tone: 'cyan',
  },
]);

const trend = computed(() => data.value?.trend ?? []);

/** 文章产出趋势（ECharts 柱状图） */
const trendOption = computed(() => ({
  color: CHART_COLORS,
  grid: GRID_STYLE,
  tooltip: { trigger: 'axis', ...tooltipStyle(chartTheme.value) },
  xAxis: {
    type: 'category',
    data: trend.value.map((item) => item.month.slice(2)),
    ...axisStyle(chartTheme.value, false),
  },
  yAxis: { type: 'value', ...axisStyle(chartTheme.value) },
  series: [
    {
      name: '文章数',
      type: 'bar',
      barWidth: 26,
      itemStyle: {
        borderRadius: [6, 6, 0, 0],
        color: {
          type: 'linear',
          x: 0,
          y: 0,
          x2: 0,
          y2: 1,
          colorStops: [
            { offset: 0, color: '#409eff' },
            { offset: 1, color: 'rgba(64,158,255,0.35)' },
          ],
        },
      },
      data: trend.value.map((item) => item.count),
    },
  ],
}));

const toneClass: Record<string, string> = {
  blue: 'bg-blue-50 text-blue-600',
  sky: 'bg-sky-50 text-sky-600',
  indigo: 'bg-indigo-50 text-indigo-600',
  cyan: 'bg-cyan-50 text-cyan-600',
};
</script>

<template>
  <div class="space-y-4">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <h1 class="text-[17px] font-medium text-slate-800">仪表盘</h1>
        <p class="mt-1 text-[12.5px] text-slate-400">内容与站点的整体概览</p>
      </div>
      <div class="flex gap-2">
        <ElButton type="primary" @click="navigateTo('/admin/articles/new')">
          <ElIcon><UIcon name="i-lucide-plus" class="h-4 w-4" /></ElIcon>
          <span>写文章</span>
        </ElButton>
        <ElButton @click="navigateTo('/admin/settings')">站点设置</ElButton>
      </div>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="card in cards" :key="card.label" class="admin-card px-5 py-4">
        <div class="flex items-start justify-between">
          <div>
            <p class="text-[12.5px] text-slate-400">{{ card.label }}</p>
            <p class="mt-2 text-[26px] font-semibold leading-none text-slate-800">{{ card.value }}</p>
          </div>
          <span class="flex h-10 w-10 items-center justify-center rounded-xl" :class="toneClass[card.tone]">
            <UIcon :name="card.icon" class="h-5 w-5" />
          </span>
        </div>
        <p class="mt-3 text-[12px] text-slate-400">{{ card.hint }}</p>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div class="admin-card px-5 py-4">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-[14px] font-medium text-slate-700">文章产出趋势</h2>
          <span class="text-[12px] text-slate-400">按发布月份统计</span>
        </div>

        <ClientOnly v-if="trend.length">
          <VChart :option="trendOption" class="!h-[176px] !w-full" autoresize />
          <template #fallback>
            <div class="flex h-[176px] items-center justify-center text-[13px] text-slate-400">图表加载中…</div>
          </template>
        </ClientOnly>
        <ElEmpty v-else description="暂无数据" :image-size="72" />
      </div>

      <div class="admin-card px-5 py-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-[14px] font-medium text-slate-700">阅读排行</h2>
          <ElButton text size="small" class="!text-blue-600" @click="navigateTo('/admin/articles')">全部文章</ElButton>
        </div>
        <ul class="space-y-3">
          <li v-for="(item, index) in data?.hot ?? []" :key="item.id" class="flex items-center gap-3">
            <span
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-medium"
              :class="index < 3 ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-400'"
              >{{ index + 1 }}</span
            >
            <button
              class="min-w-0 flex-1 truncate text-left text-[13px] text-slate-600 hover:text-blue-600"
              @click="navigateTo(`/articles/${item.slug}`)"
            >
              {{ item.title }}
            </button>
            <span class="shrink-0 text-[12px] text-slate-400">{{ item.views }}</span>
          </li>
          <li v-if="!data?.hot?.length" class="py-6 text-center text-[13px] text-slate-400">还没有文章</li>
        </ul>
      </div>
    </div>

    <div class="admin-card">
      <div class="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <h2 class="text-[14px] font-medium text-slate-700">最近更新</h2>
        <ElButton text size="small" class="!text-blue-600" @click="navigateTo('/admin/articles')">管理文章</ElButton>
      </div>
      <ElTable :data="data?.recent ?? []" class="admin-table" size="default">
        <ElTableColumn prop="title" label="标题" min-width="260" show-overflow-tooltip />
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag :type="row.status === 'published' ? 'success' : 'info'" size="small" effect="light">
              {{ row.status === 'published' ? '已发布' : '草稿' }}
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn prop="views" label="阅读" width="90" />
        <ElTableColumn prop="time" label="时间" width="170" />
        <ElTableColumn label="操作" width="90">
          <template #default="{ row }">
            <ElButton text size="small" class="!text-blue-600" @click="navigateTo(`/admin/articles/${row.id}/edit`)"
              >编辑</ElButton
            >
          </template>
        </ElTableColumn>
      </ElTable>
    </div>
  </div>
</template>
