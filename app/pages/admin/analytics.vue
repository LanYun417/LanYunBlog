<script setup lang="ts">
import { useAnalyticsApi } from '~/api';
import { CHART_COLORS, GRID_STYLE, axisStyle, readChartTheme, tooltipStyle } from '~/utils/chart';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '热门分析', group: '数据与日志' });

const { data, refresh } = await useAnalyticsApi();
const { isDark } = useTheme();
const { width } = useWindowSize();
/** 窄屏下隐藏次要列，避免表格横向滚动 */
const isMobile = computed(() => width.value < 640);
const chartTheme = computed(() => readChartTheme(isDark.value));

const duration = (seconds: number): string => {
  const value = Math.round(seconds ?? 0);
  if (value < 60) return `${value} 秒`;
  if (value < 3600) return `${Math.floor(value / 60)} 分 ${value % 60} 秒`;
  return `${Math.floor(value / 3600)} 小时 ${Math.floor((value % 3600) / 60)} 分`;
};

/** 表格列宽有限，用短格式避免把「时长」列挤到截断 */
const durationShort = (seconds: number): string => {
  const value = Math.round(seconds ?? 0);
  if (value < 60) return `${value}秒`;
  if (value < 3600) return `${Math.floor(value / 60)}分`;
  return `${Math.floor(value / 3600)}时${Math.floor((value % 3600) / 60)}分`;
};

const cards = computed(() => [
  {
    label: '阅读会话',
    value: data.value?.overview.readers ?? 0,
    hint: `独立 IP ${data.value?.overview.visitors ?? 0}`,
    icon: 'i-lucide-eye',
  },
  {
    label: '平均阅读进度',
    value: `${data.value?.overview.avgProgress ?? 0}%`,
    hint: '按会话取最大进度',
    icon: 'i-lucide-chart-no-axes-combined',
  },
  {
    label: '完读率',
    value: `${data.value?.overview.completionRate ?? 0}%`,
    hint: '进度达到 90% 以上',
    icon: 'i-lucide-circle-check-big',
  },
  {
    label: '累计阅读时长',
    value: duration(data.value?.overview.totalDuration ?? 0),
    hint: `平均 ${duration(data.value?.overview.avgDuration ?? 0)} / 人`,
    icon: 'i-lucide-timer',
  },
]);

const trendOption = computed(() => ({
  color: CHART_COLORS,
  grid: GRID_STYLE,
  legend: { data: ['阅读会话', '阅读时长(分)'], textStyle: { color: chartTheme.value.textSecondary }, top: 0 },
  tooltip: { trigger: 'axis', ...tooltipStyle(chartTheme.value) },
  xAxis: {
    type: 'category',
    data: (data.value?.trend ?? []).map((item) => item.date),
    ...axisStyle(chartTheme.value, false),
  },
  yAxis: [
    { type: 'value', name: '会话', ...axisStyle(chartTheme.value) },
    { type: 'value', name: '分钟', ...axisStyle(chartTheme.value, false) },
  ],
  series: [
    {
      name: '阅读会话',
      type: 'line',
      smooth: true,
      showSymbol: false,
      areaStyle: { opacity: 0.12 },
      data: (data.value?.trend ?? []).map((item) => item.readers),
    },
    {
      name: '阅读时长(分)',
      type: 'line',
      yAxisIndex: 1,
      smooth: true,
      showSymbol: false,
      data: (data.value?.trend ?? []).map((item) => Math.round(item.duration / 60)),
    },
  ],
}));

const progressOption = computed(() => ({
  color: CHART_COLORS,
  grid: GRID_STYLE,
  tooltip: { trigger: 'axis', ...tooltipStyle(chartTheme.value) },
  xAxis: {
    type: 'category',
    data: (data.value?.progress ?? []).map((item) => item.name),
    ...axisStyle(chartTheme.value, false),
  },
  yAxis: { type: 'value', ...axisStyle(chartTheme.value) },
  series: [
    {
      name: '会话数',
      type: 'bar',
      barWidth: 26,
      itemStyle: { borderRadius: [6, 6, 0, 0] },
      data: (data.value?.progress ?? []).map((item) => item.value),
    },
  ],
}));

const categoryOption = computed(() => ({
  color: CHART_COLORS,
  tooltip: { trigger: 'item', ...tooltipStyle(chartTheme.value) },
  legend: { bottom: 0, textStyle: { color: chartTheme.value.textSecondary } },
  series: [
    {
      name: '分类阅读',
      type: 'pie',
      radius: ['38%', '62%'],
      center: ['50%', '44%'],
      avoidLabelOverlap: true,
      itemStyle: { borderColor: chartTheme.value.bg, borderWidth: 2, borderRadius: 6 },
      label: { color: chartTheme.value.textSecondary, fontSize: 11 },
      data: (data.value?.categories ?? []).map((item) => ({ name: item.name, value: item.readers })),
    },
  ],
}));
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-[17px] font-semibold text-highlighted">热门分析</h1>
        <p class="mt-1 text-[12.5px] text-dimmed">基于真实阅读进度与活跃时长，不用刷新页面也能看到最新数据</p>
      </div>
      <ElButton size="small" @click="() => refresh()">刷新数据</ElButton>
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="card in cards" :key="card.label" class="admin-card px-5 py-4">
        <div class="flex items-start justify-between">
          <div>
            <p class="text-[12.5px] text-(--el-text-color-secondary)">{{ card.label }}</p>
            <p class="mt-2 text-[22px] font-semibold leading-none text-(--el-text-color-primary)">{{ card.value }}</p>
          </div>
          <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-(--el-color-primary-light-9)">
            <UIcon :name="card.icon" class="h-4 w-4 text-(--el-color-primary)" />
          </span>
        </div>
        <p class="mt-3 text-[12px] text-(--el-text-color-placeholder)">{{ card.hint }}</p>
      </div>
    </div>

    <div class="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div class="admin-card min-w-0 px-5 py-4">
        <h2 class="mb-3 text-[14px] font-medium text-(--el-text-color-primary)">最近 7 天阅读趋势</h2>
        <ClientOnly>
          <div class="h-60 w-full">
            <VChart :option="trendOption" class="h-full w-full" autoresize />
          </div>
          <template #fallback>
            <div class="flex h-60 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
      </div>

      <div class="admin-card min-w-0 px-5 py-4">
        <h2 class="mb-3 text-[14px] font-medium text-(--el-text-color-primary)">阅读进度分布</h2>
        <ClientOnly>
          <div class="h-60 w-full">
            <VChart :option="progressOption" class="h-full w-full" autoresize />
          </div>
          <template #fallback>
            <div class="flex h-60 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
      </div>
    </div>

    <div class="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div class="admin-card min-w-0 px-5 py-4">
        <h2 class="mb-3 text-[14px] font-medium text-(--el-text-color-primary)">热门文章 TOP 10</h2>
        <div class="min-w-0 overflow-x-auto">
          <ElTable :data="data?.topArticles ?? []" class="admin-table" size="small">
            <ElTableColumn v-if="!isMobile" label="#" width="52">
              <template #default="{ $index }">{{ $index + 1 }}</template>
            </ElTableColumn>
            <ElTableColumn label="标题" min-width="180" show-overflow-tooltip>
              <template #default="{ row }">
                <NuxtLink :to="`/articles/${row.slug}`" target="_blank" class="hover:text-(--el-color-primary)">
                  {{ row.title }}
                </NuxtLink>
              </template>
            </ElTableColumn>
            <ElTableColumn label="读者" width="64" prop="readers" />
            <ElTableColumn v-if="!isMobile" label="平均进度" width="100">
              <template #default="{ row }">
                <div class="flex items-center gap-2">
                  <ElProgress :percentage="row.avgProgress" :show-text="false" :stroke-width="6" style="width: 52px" />
                  <span class="text-[12px] text-(--el-text-color-secondary)">{{ row.avgProgress }}%</span>
                </div>
              </template>
            </ElTableColumn>
            <ElTableColumn v-if="!isMobile" label="完读率" width="76">
              <template #default="{ row }">{{ row.completionRate }}%</template>
            </ElTableColumn>
            <ElTableColumn v-if="!isMobile" label="时长" width="86">
              <template #default="{ row }">{{ durationShort(row.totalDuration) }}</template>
            </ElTableColumn>
            <ElTableColumn label="热度" width="64" prop="score" />
            <template #empty>
              <ElEmpty description="还没有阅读行为数据" :image-size="64" />
            </template>
          </ElTable>
        </div>
      </div>

      <div class="admin-card min-w-0 px-5 py-4">
        <h2 class="mb-3 text-[14px] font-medium text-(--el-text-color-primary)">分类阅读占比</h2>
        <ClientOnly>
          <div class="h-72 w-full">
            <VChart :option="categoryOption" class="h-full w-full" autoresize />
          </div>
          <template #fallback>
            <div class="flex h-72 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
      </div>
    </div>
  </div>
</template>
