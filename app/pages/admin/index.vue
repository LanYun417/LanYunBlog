<script setup lang="ts">
import { CHART_COLORS, GRID_STYLE, axisStyle, readChartTheme, tooltipStyle } from '~/utils/chart';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '首页' });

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
  },
  {
    label: '总访问量',
    value: data.value?.counts.views ?? 0,
    hint: '全部文章累计阅读',
    icon: 'i-lucide-eye',
  },
  {
    label: '分类 / 标签',
    value: `${data.value?.counts.categories ?? 0} / ${data.value?.counts.tags ?? 0}`,
    hint: '内容组织方式',
    icon: 'i-lucide-folder-tree',
  },
  {
    label: '媒体资源',
    value: (data.value?.counts.photos ?? 0) + (data.value?.counts.files ?? 0),
    hint: '照片与文件数量',
    icon: 'i-lucide-images',
  },
]);

const trend = computed(() => data.value?.trend ?? []);

/** 窄屏适配：图表边距/字号收紧，排行标题改为两行显示 */
const { width: chartWidth } = useWindowSize();
const isChartNarrow = computed(() => chartWidth.value > 0 && chartWidth.value <= 640);

/** 文章产出趋势（ECharts 柱状图） */
const trendOption = computed(() => ({
  color: CHART_COLORS,
  grid: isChartNarrow.value ? { left: 4, right: 8, top: 12, bottom: 4, containLabel: true } : GRID_STYLE,
  tooltip: { trigger: 'axis', ...tooltipStyle(chartTheme.value) },
  xAxis: {
    type: 'category',
    data: trend.value.map((item) => item.month.slice(2)),
    ...axisStyle(chartTheme.value, false),
    axisLabel: isChartNarrow.value ? { interval: 0, rotate: 40, fontSize: 10 } : { fontSize: 11 },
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
</script>

<template>
  <div class="space-y-4">
    <!-- 指标卡：标签 + 数值 + 辅助说明（zyf 首页看板同款，无页头） -->
    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="card in cards" :key="card.label" class="admin-card px-5 py-4">
        <div class="flex items-start justify-between">
          <div>
            <p class="text-[12.5px] text-(--el-text-color-secondary)">{{ card.label }}</p>
            <p class="mt-2 text-[26px] font-semibold leading-none text-(--el-text-color-primary)">{{ card.value }}</p>
          </div>
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--el-color-primary-light-9)]"
          >
            <UIcon :name="card.icon" class="h-4 w-4 text-[var(--el-color-primary)]" />
          </span>
        </div>
        <p class="mt-3 text-[12px] text-(--el-text-color-placeholder)">{{ card.hint }}</p>
      </div>
    </div>

    <div class="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div class="admin-card px-5 py-4">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-[14px] font-medium text-(--el-text-color-primary)">文章产出趋势</h2>
          <span class="text-[12px] text-(--el-text-color-placeholder)">按发布月份统计</span>
        </div>

        <ClientOnly v-if="trend.length">
          <div class="relative w-full overflow-hidden" style="height: 180px">
            <VChart :option="trendOption" class="absolute inset-0 h-full! w-full!" autoresize />
          </div>
          <template #fallback>
            <div class="flex h-44 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
        <ElEmpty v-else description="暂无数据" :image-size="72" />
      </div>

      <div class="admin-card px-5 py-4">
        <div class="mb-3 flex items-center justify-between">
          <h2 class="text-[14px] font-medium text-(--el-text-color-primary)">阅读排行</h2>
          <ElButton text size="small" class="!text-[var(--el-color-primary)]" @click="navigateTo('/admin/articles')">
            全部文章
          </ElButton>
        </div>
        <ul class="space-y-3">
          <li v-for="(item, index) in data?.hot ?? []" :key="item.id" class="flex items-center gap-3">
            <span
              class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-medium"
              :class="
                index < 3
                  ? 'bg-[var(--el-color-primary-light-9)] text-[var(--el-color-primary)]'
                  : 'bg-(--el-fill-color-light) text-(--el-text-color-placeholder)'
              "
              >{{ index + 1 }}</span
            >
            <button
              class="min-w-0 flex-1 text-left text-[13px] leading-snug text-(--el-text-color-regular) line-clamp-2 hover:text-[var(--el-color-primary)] sm:truncate"
              @click="navigateTo('/articles/' + item.slug)"
            >
              {{ item.title }}
            </button>
            <span class="shrink-0 text-[12px] text-(--el-text-color-placeholder)">{{ item.views }}</span>
          </li>
          <li v-if="!data?.hot?.length" class="py-6 text-center text-[13px] text-(--el-text-color-placeholder)">
            还没有文章
          </li>
        </ul>
      </div>
    </div>

    <div class="admin-card">
      <div class="flex items-center justify-between border-b border-(--el-border-color-lighter) px-5 py-3.5">
        <h2 class="text-[14px] font-medium text-(--el-text-color-primary)">最近更新</h2>
        <ElButton text size="small" class="!text-[var(--el-color-primary)]" @click="navigateTo('/admin/articles')">
          管理文章
        </ElButton>
      </div>
      <div class="min-w-0 overflow-x-auto">
        <ElTable :data="data?.recent ?? []" style="min-width: 720px" class="admin-table" size="default">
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
              <ElButton
                text
                size="small"
                class="!text-[var(--el-color-primary)]"
                @click="navigateTo('/admin/articles/' + row.id + '/edit')"
                >编辑</ElButton
              >
            </template>
          </ElTableColumn>
        </ElTable>
      </div>
    </div>
  </div>
</template>
