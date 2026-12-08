<script setup lang="ts">
import { CHART_COLORS, GRID_STYLE, axisStyle, readChartTheme, tooltipStyle } from '~/utils/chart';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '日志管理', group: '系统' });

type LogTab = 'request' | 'login' | 'operation';

interface RequestItem {
  id: number;

  method: string;

  path: string;

  status: number;

  duration: number;

  ip: string;

  location: string;

  isp: string;

  ua: string;

  size: number;

  time: string;
}

interface LoginItem {
  id: number;

  success: boolean;

  ip: string;

  location: string;

  isp: string;

  ua: string;

  reason: string;

  time: string;
}

interface OperationItem {
  id: number;

  action: string;

  target: string;

  method: string;

  path: string;

  status: number;

  ip: string;

  location: string;

  isp: string;

  ua: string;

  detail: string;

  time: string;
}

interface LogStats {
  requestTotal: number;

  loginTotal: number;

  operationTotal: number;

  todayCount: number;

  errorCount: number;

  failedLoginCount: number;

  uniqueIps: number;

  trend: Array<{ day: string; count: number }>;

  topPaths: Array<{ path: string; count: number }>;

  locations: Array<{ location: string; count: number }>;

  statuses: Array<{ status: number; count: number }>;
}

const { isDark } = useTheme();

const chartTheme = computed(() => readChartTheme(isDark.value));

const activeTab = ref<LogTab>('request');

const page = ref(1);

const pageSize = ref(20);

const total = ref(0);

const keyword = ref('');

const ipFilter = ref('');

const dateRange = ref<[string, string] | null>(null);

const statusFilter = ref('');

const successFilter = ref('');

const requestItems = ref<RequestItem[]>([]);

const loginItems = ref<LoginItem[]>([]);

const operationItems = ref<OperationItem[]>([]);

const statusSummary = ref<Array<{ status: number; count: number }>>([]);

const actionSummary = ref<Array<{ action: string; count: number }>>([]);

const averageDuration = ref(0);

const statsLoading = useFetch<LogStats>('/api/admin/logs/stats', {
  key: 'admin-log-stats',

  server: false,

  default: () => null,
});

/** 组装查询参数，不同标签页关心的筛选条件不一样 */

const query = computed(() => {
  const params: Record<string, string | number> = {
    page: page.value,

    pageSize: pageSize.value,
  };

  if (keyword.value.trim()) params.keyword = keyword.value.trim();

  if (ipFilter.value.trim()) params.ip = ipFilter.value.trim();

  if (dateRange.value?.[0]) params.startDate = dateRange.value[0];

  if (dateRange.value?.[1]) params.endDate = dateRange.value[1];

  if (activeTab.value === 'request' && statusFilter.value) params.status = statusFilter.value;

  if (activeTab.value === 'login' && successFilter.value) params.success = successFilter.value;

  return params;
});

const { data, refresh } = useFetch<{
  items: Array<RequestItem | LoginItem | OperationItem>;

  total: number;

  statusSummary?: Array<{ status: number; count: number }>;

  actionSummary?: Array<{ action: string; count: number }>;

  averageDuration?: number;
}>(() => `/api/admin/logs/${activeTab.value}`, {
  key: 'admin-logs',

  server: false,

  query,

  watch: [query],
});

watchEffect(() => {
  const payload = data.value;

  if (!payload) return;

  total.value = payload.total;

  statusSummary.value = payload.statusSummary ?? [];

  actionSummary.value = payload.actionSummary ?? [];

  averageDuration.value = payload.averageDuration ?? 0;

  if (activeTab.value === 'request') requestItems.value = payload.items as RequestItem[];
  else if (activeTab.value === 'login') loginItems.value = payload.items as LoginItem[];
  else operationItems.value = payload.items as OperationItem[];
});

watch(activeTab, () => {
  page.value = 1;
});

function search(): void {
  page.value = 1;

  void refresh();
}

function resetFilters(): void {
  keyword.value = '';

  ipFilter.value = '';

  dateRange.value = null;

  statusFilter.value = '';

  successFilter.value = '';

  page.value = 1;

  void refresh();
}

function statusType(code: number): 'success' | 'warning' | 'danger' | 'info' {
  if (code >= 500) return 'danger';

  if (code >= 400) return 'warning';

  if (code >= 300) return 'info';

  return 'success';
}

function methodType(method: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (method === 'GET') return 'success';

  if (method === 'POST') return 'primary';

  if (method === 'PUT' || method === 'PATCH') return 'warning';

  if (method === 'DELETE') return 'danger';

  return 'info';
}

/** 清理历史日志 */

const clearDialog = ref(false);

const clearDays = ref(30);

async function clearLogs(): Promise<void> {
  await $fetch('/api/admin/logs/clear', {
    method: 'POST',

    body: { days: clearDays.value },
  });

  clearDialog.value = false;

  await Promise.all([refresh(), statsLoading.refresh()]);

  ElMessage.success('历史日志已清理');
}

/** 顶部统计卡片 */

const cards = computed(() => {
  const s = statsLoading.data.value;

  return [
    {
      label: '请求总数',

      value: s?.requestTotal ?? 0,

      hint: `今日 ${s?.todayCount ?? 0} 次`,

      icon: 'i-lucide-globe',
    },

    { label: '独立 IP', value: s?.uniqueIps ?? 0, hint: '去重后的访客', icon: 'i-lucide-users' },

    {
      label: '错误请求',

      value: s?.errorCount ?? 0,

      hint: '状态码 ≥ 400',

      icon: 'i-lucide-triangle-alert',
    },

    {
      label: '登录失败',

      value: s?.failedLoginCount ?? 0,

      hint: `登录记录 ${s?.loginTotal ?? 0} 条`,

      icon: 'i-lucide-shield-alert',
    },
  ];
});

/** 图表窄屏适配：≤640px 收紧边距/字号/截断，避免标签互相重叠 */

const { width: chartWidth } = useWindowSize();

const isChartNarrow = computed(() => chartWidth.value > 0 && chartWidth.value <= 640);

/** 近 7 天请求趋势 */

const trendOption = computed(() => {
  const trend = statsLoading.data.value?.trend ?? [];

  return {
    color: CHART_COLORS,

    grid: isChartNarrow.value ? { left: 4, right: 8, top: 12, bottom: 4, containLabel: true } : GRID_STYLE,

    tooltip: { trigger: 'axis', ...tooltipStyle(chartTheme.value) },

    xAxis: {
      type: 'category',

      data: trend.map((item) => item.day.slice(5)),

      ...axisStyle(chartTheme.value),

      axisLabel: isChartNarrow.value ? { interval: 0, rotate: 40, fontSize: 10 } : { fontSize: 11 },

      splitLine: { show: false },
    },

    yAxis: { type: 'value', ...axisStyle(chartTheme.value) },

    series: [
      {
        name: '请求数',

        type: 'line',

        smooth: true,

        symbolSize: 6,

        areaStyle: {
          color: {
            type: 'linear',

            x: 0,

            y: 0,

            x2: 0,

            y2: 1,

            colorStops: [
              { offset: 0, color: 'rgba(64,158,255,0.32)' },

              { offset: 1, color: 'rgba(64,158,255,0.02)' },
            ],
          },
        },

        lineStyle: { width: 2 },

        data: trend.map((item) => item.count),
      },
    ],
  };
});

/** 状态码分布饼图 */

const statusOption = computed(() => {
  const rows = statsLoading.data.value?.statuses ?? [];

  return {
    color: CHART_COLORS,

    tooltip: { trigger: 'item', ...tooltipStyle(chartTheme.value) },

    legend: isChartNarrow.value
      ? { show: false }
      : {
          bottom: 0,

          icon: 'circle',

          itemWidth: 8,

          textStyle: { color: 'var(--el-text-color-secondary)', fontSize: 11 },
        },

    series: [
      {
        name: '状态码',

        type: 'pie',

        radius: ['48%', '70%'],

        center: ['50%', '44%'],

        itemStyle: { borderRadius: 4, borderColor: chartTheme.value.bg, borderWidth: 2 },

        label: { show: false },

        data: rows.map((row) => ({ name: String(row.status), value: row.count })),
      },
    ],
  };
});

/** 访问量 TOP 路径横向条形图 */

const pathOption = computed(() => {
  const rows = [...(statsLoading.data.value?.topPaths ?? [])].reverse();

  const truncate = isChartNarrow.value ? 14 : 26;

  return {
    color: CHART_COLORS,

    grid: isChartNarrow.value
      ? { left: 0, right: 16, top: 8, bottom: 0, containLabel: true }
      : { left: 8, right: 30, top: 10, bottom: 10, containLabel: true },

    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipStyle(chartTheme.value) },

    xAxis: {
      type: 'value',

      ...axisStyle(chartTheme.value),

      splitLine: { lineStyle: { color: 'var(--el-border-color-lighter)', type: 'dashed' } },
    },

    yAxis: {
      type: 'category',

      data: rows.map((row) => (row.path.length > truncate ? `${row.path.slice(0, truncate)}…` : row.path)),

      ...axisStyle(chartTheme.value),

      splitLine: { show: false },
    },

    series: [
      {
        name: '访问次数',

        type: 'bar',

        barWidth: 10,

        itemStyle: { borderRadius: [0, 5, 5, 0] },

        data: rows.map((row) => row.count),
      },
    ],
  };
});

/**



 * 访客归属地：中国地图实现。



 * 日志里的 location 形如「中国 浙江 杭州」/「中国 北京」/「内网地址」，



 * 这里取第二段（省份）聚合到省级；地级市边界数据来自



 * public/geo/china-cities.json（ip2region 原始 xdb 精确到城市）。



 */

const CHINA_MAP_NAME = 'china-cities';

const mapReady = ref(false);

/** 地图 GeoJSON 只在需要时加载一次，并注册到 echarts */

async function ensureChinaMap(): Promise<void> {
  if (mapReady.value) return;

  const { registerMap } = await import('echarts/core');

  const geo = await $fetch<never>('/geo/china-cities.json', { responseType: 'json' });

  registerMap(CHINA_MAP_NAME, geo as never);

  mapReady.value = true;
}

onMounted(() => {
  void ensureChinaMap();
});

/** 省份名归一：补「省/市/自治区」后缀，匹配 GeoJSON 的 province 字段 */

const PROVINCE_ALIASES: Record<string, string> = {
  内蒙古: '内蒙古自治区',

  广西: '广西壮族自治区',

  西藏: '西藏自治区',

  宁夏: '宁夏回族自治区',

  新疆: '新疆维吾尔自治区',

  香港: '香港特别行政区',

  澳门: '澳门特别行政区',
};

function normalizeProvince(raw: string): string {
  if (!raw) return '';

  if (PROVINCE_ALIASES[raw]) return PROVINCE_ALIASES[raw];

  // 已经是全称（含「省/市/自治区/特别行政区」）直接返回

  if (/(省|市|自治区|特别行政区)$/.test(raw)) return raw;

  // 简称兜底：ip2region 偶尔返回「河北」「山东」这类无后缀名，

  // 补「省」与 GeoJSON 的 province 字段对齐

  return `${raw}省`;
}

const locationOption = computed(() => {
  const rows = statsLoading.data.value?.locations ?? [];

  const counts = new Map<string, number>();

  for (const row of rows) {
    const parts = row.location.split(' ').filter(Boolean);

    // 「内网地址」/「未知」不参与地图着色

    if (!parts.length || parts[0] === '内网地址' || parts[0] === '未知') continue;

    const province = normalizeProvince(parts[1] ?? parts[0]);

    if (!province) continue;

    counts.set(province, (counts.get(province) ?? 0) + row.count);
  }

  const data = [...counts.entries()].map(([name, value]) => ({ name, value }));

  const max = Math.max(1, ...data.map((item) => item.value));

  const narrow = isChartNarrow.value;

  return {
    tooltip: {
      trigger: 'item',

      ...tooltipStyle(chartTheme.value),

      formatter: (params: { name: string; value?: number }) => `${params.name}<br/>访问 ${params.value ?? 0} 次`,
    },

    // 数据映射到蓝色色阶；无数据省份留灰底

    visualMap: {
      min: 0,

      max,

      show: false,

      inRange: {
        color: ['#e8f1fd', '#a8cbf8', '#5b9df3', '#2f7cf6'],
      },
    },

    series: [
      {
        name: '访客归属地',

        type: 'map',

        map: CHINA_MAP_NAME,

        // roam: 开启滚轮缩放与拖拽平移；scaleLimit 限定缩放范围

        // zoomOnMouseWheel: 'ctrl' —— 仅按住 Ctrl 的滚轮才缩放地图，

        // 否则滚轮照常滚动页面（否则用户滚到地图上就被「卡住」翻不了页）

        roam: true,

        scaleLimit: { min: 0.8, max: 12 },

        zoomOnMouseWheel: 'ctrl',

        moveOnMouseWheel: false,

        zoom: narrow ? 1.15 : 1.05,

        top: narrow ? 8 : 12,

        bottom: 8,

        // 地级市边界细分：图形本身是地级市，但着色按省份聚合

        selectedMode: false,

        label: { show: false },

        itemStyle: {
          areaColor: chartTheme.value.splitLine,

          borderColor: chartTheme.value.bg,

          borderWidth: 0.4,
        },

        emphasis: {
          label: { show: false },

          itemStyle: { areaColor: '#1f6fe0' },
        },

        data,
      },
    ],
  };
});

/** 操作类型分布 */

const actionOption = computed(() => {
  const rows = actionSummary.value;

  return {
    color: CHART_COLORS,

    tooltip: { trigger: 'item', ...tooltipStyle(chartTheme.value) },

    series: [
      {
        name: '操作类型',

        type: 'pie',

        radius: '62%',

        center: ['50%', '50%'],

        itemStyle: { borderRadius: 4, borderColor: chartTheme.value.bg, borderWidth: 2 },

        label: { show: false },

        data: rows.map((row) => ({ name: row.action, value: row.count })),
      },
    ],
  };
});

/** 状态码分布：只展示 4xx / 5xx，正常请求太多反而淹没重点 */

const errorOption = computed(() => {
  const rows = (statsLoading.data.value?.statuses ?? []).filter((row) => row.status >= 400);

  return {
    color: ['#f59e0b', '#f5222d'],

    tooltip: { trigger: 'item', ...tooltipStyle(chartTheme.value) },

    series: [
      {
        name: '异常状态码',

        type: 'pie',

        radius: '62%',

        center: ['50%', '50%'],

        itemStyle: { borderRadius: 4, borderColor: chartTheme.value.bg, borderWidth: 2 },

        label: { show: false },

        data: rows.map((row) => ({ name: String(row.status), value: row.count })),
      },
    ],
  };
});
</script>

<template>
  <div class="space-y-4">
    <!-- 统计卡片 -->

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div v-for="card in cards" :key="card.label" class="admin-card min-w-0 px-5 py-4">
        <p class="text-[12.5px] text-(--el-text-color-placeholder)">{{ card.label }}</p>

        <p class="mt-2 text-[26px] font-semibold leading-none text-(--el-text-color-primary)">{{ card.value }}</p>

        <p class="mt-3 text-[12px] text-(--el-text-color-placeholder)">{{ card.hint }}</p>
      </div>
    </div>

    <!-- 访客归属地地图：页面 C 位，最大视觉权重 -->

    <div class="admin-card min-w-0 overflow-hidden px-5 py-4">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <ElButton v-if="mapLevel === 'city'" text class="!px-1.5" @click="backToNation">
            <ElIcon><UIcon name="i-lucide-arrow-left" class="h-4 w-4" /></ElIcon>
            <span>全国</span>
          </ElButton>

          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-map-pinned" class="h-[18px] w-[18px] text-(--el-color-primary)" />

            <h2 class="truncate text-[15px] font-semibold text-(--el-text-color-primary)">
              {{ mapLevel === 'city' ? activeProvince : '访客归属地分布' }}
            </h2>
          </div>

          <ElTag v-if="mapLevel === 'city'" size="small" type="primary" effect="plain">地级市视图</ElTag>
        </div>

        <span class="text-[11.5px] text-(--el-text-color-placeholder)">
          {{
            mapLevel === 'city'
              ? '点击左上角返回全国 · Ctrl+滚轮缩放 / 拖拽平移'
              : '点击省份下钻查看地级市 · Ctrl+滚轮缩放 / 拖拽平移'
          }}
        </span>
      </div>

      <ClientOnly>
        <div class="relative w-full overflow-hidden rounded-lg h-80 sm:h-96 lg:h-112 xl:h-128">
          <VChart
            v-if="mapReady"
            :option="locationOption"
            class="absolute inset-0 h-full! w-full!"
            autoresize
            @click="onMapClick"
          />

          <div v-else class="flex h-full items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
            地图加载中…
          </div>
        </div>

        <template #fallback>
          <div class="flex h-80 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
            图表加载中…
          </div>
        </template>
      </ClientOnly>
    </div>

    <!-- 趋势 + 状态码 -->

    <div class="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div class="admin-card min-w-0 overflow-hidden px-5 py-4">
        <div class="mb-2 flex items-center justify-between">
          <h2 class="text-[14px] font-medium text-(--el-text-color-primary)">近 7 天请求趋势</h2>

          <span class="text-[12px] text-(--el-text-color-placeholder)">平均耗时 {{ averageDuration }}ms</span>
        </div>

        <ClientOnly>
          <div class="relative w-full overflow-hidden" style="height: 220px">
            <VChart :option="trendOption" class="absolute inset-0 h-full! w-full!" autoresize />
          </div>

          <template #fallback>
            <div class="flex h-55 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
      </div>

      <div class="admin-card min-w-0 overflow-hidden px-5 py-4">
        <h2 class="mb-2 text-[14px] font-medium text-(--el-text-color-primary)">状态码分布</h2>

        <ClientOnly>
          <div class="relative w-full overflow-hidden" style="height: 220px">
            <VChart :option="statusOption" class="absolute inset-0 h-full! w-full!" autoresize />
          </div>

          <template #fallback>
            <div class="flex h-55 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
      </div>
    </div>

    <!-- 异常码 + 操作类型 -->

    <div class="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div class="admin-card min-w-0 overflow-hidden px-5 py-4">
        <h2 class="mb-2 text-[14px] font-medium text-(--el-text-color-primary)">异常状态码分布</h2>

        <ClientOnly>
          <div class="relative w-full overflow-hidden" style="height: 240px">
            <VChart :option="errorOption" class="absolute inset-0 h-full! w-full!" autoresize />
          </div>

          <template #fallback>
            <div class="flex h-60 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
      </div>

      <div class="admin-card min-w-0 overflow-hidden px-5 py-4">
        <h2 class="mb-2 text-[14px] font-medium text-(--el-text-color-primary)">操作类型分布</h2>

        <ClientOnly>
          <div class="relative w-full overflow-hidden" style="height: 240px">
            <VChart :option="actionOption" class="absolute inset-0 h-full! w-full!" autoresize />
          </div>

          <template #fallback>
            <div class="flex h-60 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              图表加载中…
            </div>
          </template>
        </ClientOnly>
      </div>
    </div>

    <!-- 热门路径：全宽 -->

    <div class="admin-card min-w-0 overflow-hidden px-5 py-4">
      <h2 class="mb-2 text-[14px] font-medium text-(--el-text-color-primary)">热门访问路径</h2>

      <ClientOnly>
        <div class="relative w-full overflow-hidden" style="height: 240px">
          <VChart :option="pathOption" class="absolute inset-0 h-full! w-full!" autoresize />
        </div>

        <template #fallback>
          <div class="flex h-60 items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
            图表加载中…
          </div>
        </template>
      </ClientOnly>
    </div>

    <!-- 日志列表 -->

    <div class="admin-card">
      <div class="flex flex-wrap items-center gap-2 border-b border-(--el-border-color-lighter) px-5 py-3">
        <ElRadioGroup v-model="activeTab">
          <ElRadioButton value="request">HTTP 请求</ElRadioButton>

          <ElRadioButton value="login">登录日志</ElRadioButton>

          <ElRadioButton value="operation">操作日志</ElRadioButton>
        </ElRadioGroup>

        <div class="ml-auto flex flex-wrap items-center gap-2">
          <ElInput v-model="keyword" placeholder="搜索路径 / IP / UA" clearable class="w-47.5!" @keyup.enter="search" />

          <ElInput v-model="ipFilter" placeholder="IP 精确筛选" clearable class="w-35!" @keyup.enter="search" />

          <ElDatePicker
            v-model="dateRange"
            type="daterange"
            range-separator="~"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            class="w-57.5!"
          />

          <ElSelect
            v-if="activeTab === 'request'"
            v-model="statusFilter"
            placeholder="状态码"
            clearable
            class="w-27.5!"
          >
            <ElOption label="2xx" :value="200" />

            <ElOption label="3xx" :value="301" />

            <ElOption label="4xx" :value="404" />

            <ElOption label="5xx" :value="500" />
          </ElSelect>

          <ElSelect
            v-else-if="activeTab === 'login'"
            v-model="successFilter"
            placeholder="结果"
            clearable
            class="w-25!"
          >
            <ElOption label="成功" value="1" />

            <ElOption label="失败" value="0" />
          </ElSelect>

          <ElButton type="primary" @click="search">
            <ElIcon><UIcon name="i-lucide-search" class="h-3.5 w-3.5" /></ElIcon>

            <span>查询</span>
          </ElButton>

          <ElButton @click="resetFilters">重置</ElButton>

          <ElButton type="danger" plain @click="clearDialog = true">
            <ElIcon><UIcon name="i-lucide-trash-2" class="h-3.5 w-3.5" /></ElIcon>

            <span>清理</span>
          </ElButton>
        </div>
      </div>

      <!-- HTTP 请求日志（窄屏横向滚动，避免列被压扁） -->

      <div v-if="activeTab === 'request'" class="min-w-0 overflow-x-auto">
        <ElTable :data="requestItems" style="min-width: 860px" class="admin-table" size="default">
          <ElTableColumn label="方法" width="76">
            <template #default="{ row }">
              <ElTag :type="methodType(row.method)" size="small" effect="light">{{ row.method }}</ElTag>
            </template>
          </ElTableColumn>

          <ElTableColumn prop="path" label="请求路径" min-width="240" show-overflow-tooltip />

          <ElTableColumn label="状态码" width="88">
            <template #default="{ row }">
              <ElTag :type="statusType(row.status)" size="small" effect="light">{{ row.status }}</ElTag>
            </template>
          </ElTableColumn>

          <ElTableColumn label="耗时" width="88">
            <template #default="{ row }">
              <span :class="row.duration > 1000 ? 'text-orange-500' : 'text-(--el-text-color-secondary)'"
                >{{ row.duration }}ms</span
              >
            </template>
          </ElTableColumn>

          <ElTableColumn label="IP / 归属地" min-width="190">
            <template #default="{ row }">
              <div class="text-[12.5px] text-(--el-text-color-primary)">{{ row.ip }}</div>

              <div class="text-[11.5px] text-(--el-text-color-placeholder)">
                {{ row.location }}<template v-if="row.isp"> · {{ row.isp }}</template>
              </div>
            </template>
          </ElTableColumn>

          <ElTableColumn prop="ua" label="User-Agent" min-width="200" show-overflow-tooltip />

          <ElTableColumn prop="time" label="时间" width="160" />
        </ElTable>
      </div>

      <!-- 登录日志 -->

      <div v-else-if="activeTab === 'login'" class="min-w-0 overflow-x-auto">
        <ElTable :data="loginItems" style="min-width: 780px" class="admin-table" size="default">
          <ElTableColumn label="结果" width="90">
            <template #default="{ row }">
              <ElTag :type="row.success ? 'success' : 'danger'" size="small" effect="light">
                {{ row.success ? '成功' : '失败' }}
              </ElTag>
            </template>
          </ElTableColumn>

          <ElTableColumn prop="reason" label="说明" min-width="140" />

          <ElTableColumn label="IP / 归属地" min-width="190">
            <template #default="{ row }">
              <div class="text-[12.5px] text-(--el-text-color-primary)">{{ row.ip }}</div>

              <div class="text-[11.5px] text-(--el-text-color-placeholder)">
                {{ row.location }}<template v-if="row.isp"> · {{ row.isp }}</template>
              </div>
            </template>
          </ElTableColumn>

          <ElTableColumn prop="ua" label="User-Agent" min-width="220" show-overflow-tooltip />

          <ElTableColumn prop="time" label="时间" width="160" />
        </ElTable>
      </div>

      <!-- 操作日志 -->

      <div v-else class="min-w-0 overflow-x-auto">
        <ElTable :data="operationItems" style="min-width: 800px" class="admin-table" size="default">
          <ElTableColumn prop="action" label="操作" width="120">
            <template #default="{ row }">
              <ElTag size="small" effect="plain" type="primary">{{ row.action }}</ElTag>
            </template>
          </ElTableColumn>

          <ElTableColumn prop="target" label="对象" width="90" />

          <ElTableColumn label="方法" width="76">
            <template #default="{ row }">
              <ElTag :type="methodType(row.method)" size="small" effect="light">{{ row.method }}</ElTag>
            </template>
          </ElTableColumn>

          <ElTableColumn prop="path" label="接口" min-width="220" show-overflow-tooltip />

          <ElTableColumn label="结果" width="90">
            <template #default="{ row }">
              <ElTag :type="statusType(row.status)" size="small" effect="light">{{ row.status }}</ElTag>
            </template>
          </ElTableColumn>

          <ElTableColumn label="IP / 归属地" min-width="180">
            <template #default="{ row }">
              <div class="text-[12.5px] text-(--el-text-color-primary)">{{ row.ip }}</div>

              <div class="text-[11.5px] text-(--el-text-color-placeholder)">{{ row.location }}</div>
            </template>
          </ElTableColumn>

          <ElTableColumn prop="detail" label="详情" min-width="140" show-overflow-tooltip />

          <ElTableColumn prop="time" label="时间" width="160" />
        </ElTable>
      </div>

      <div class="flex items-center justify-between border-t border-(--el-border-color-lighter) px-5 py-3">
        <span class="text-[12.5px] text-(--el-text-color-placeholder)">共 {{ total }} 条记录</span>

        <AdminPagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[20, 50, 100]"
          layout="prev, pager, next"
          @current-change="() => refresh()"
          @size-change="() => refresh()"
        />
      </div>
    </div>

    <!-- 清理对话框 -->

    <ElDialog v-model="clearDialog" title="清理历史日志" width="420px">
      <p class="text-[13px] text-(--el-text-color-regular)">将删除早于指定天数之前的所有日志记录，操作不可撤销。</p>

      <div class="mt-4 flex items-center gap-3">
        <span class="text-[13px] text-(--el-text-color-secondary)">保留最近</span>

        <ElInputNumber v-model="clearDays" :min="1" :max="365" size="small" />

        <span class="text-[13px] text-(--el-text-color-secondary)">天</span>
      </div>

      <template #footer>
        <ElButton @click="clearDialog = false">取消</ElButton>

        <ElButton type="danger" @click="clearLogs">确认清理</ElButton>
      </template>
    </ElDialog>
  </div>
</template>
