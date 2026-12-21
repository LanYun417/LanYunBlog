<script setup lang="ts">
import {
  CLEAR_LOGS_CONFIRM,
  CLEAR_LOCATIONS_CONFIRM,
  clearLogsApi,
  getLogSettingsApi,
  purgeLocationsApi,
  purgeLogsApi,
  updateLogSettingsApi,
  useGet,
  useLogStatsApi,
} from '~/api';
import { errorMessage } from '~/utils/error';
import { CHART_COLORS, GRID_STYLE, axisStyle, readChartTheme, tooltipStyle } from '~/utils/chart';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '日志管理', group: '数据与日志' });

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

  actionSummary: Array<{ action: string; count: number }>;

  averageDuration: number;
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

const actionSummary = ref<Array<{ action: string; count: number }>>([]);

const averageDuration = ref(0);

const statsLoading = useLogStatsApi<LogStats>({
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

const { data, refresh } = useGet<{
  items: Array<RequestItem | LoginItem | OperationItem>;

  total: number;

  statusSummary?: Array<{ status: number; count: number }>;

  actionSummary?: Array<{ action: string; count: number }>;

  averageDuration?: number;
}>(() => `/api/admin/log-center/${activeTab.value}`, {
  key: 'admin-logs',

  server: false,

  query,

  watch: [query],
});

watchEffect(() => {
  const payload = data.value;

  if (!payload) return;

  total.value = payload.total;

  if (activeTab.value === 'request') requestItems.value = payload.items as RequestItem[];
  else if (activeTab.value === 'login') loginItems.value = payload.items as LoginItem[];
  else operationItems.value = payload.items as OperationItem[];
});

/** 概览图表只依赖 stats，不跟随 tab 的列表接口，避免切 tab 后图表变空 */
watchEffect(() => {
  const stats = statsLoading.data.value;
  if (!stats) return;
  actionSummary.value = stats.actionSummary ?? [];
  averageDuration.value = stats.averageDuration ?? 0;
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
  await clearLogsApi(clearDays.value);

  clearDialog.value = false;

  await Promise.all([refresh(), statsLoading.refresh()]);

  ElMessage.success('历史日志已清理');
}

/** 清空全部日志：需输入确认文本，前端校验 + 后端二次校对 */
const purgeLogsDialog = ref(false);
const purgeLogsConfirm = ref('');
const purgeLogsSaving = ref(false);

async function purgeLogs(): Promise<void> {
  // 前端校对：与后端共用同一常量，不一致直接拦截
  if (purgeLogsConfirm.value.trim() !== CLEAR_LOGS_CONFIRM) {
    ElMessage.warning(`请输入「${CLEAR_LOGS_CONFIRM}」以确认`);
    return;
  }
  if (purgeLogsSaving.value) return;
  purgeLogsSaving.value = true;
  try {
    const result = await purgeLogsApi(purgeLogsConfirm.value.trim());
    purgeLogsDialog.value = false;
    purgeLogsConfirm.value = '';
    ElMessage.success(`已清空 ${result.total} 条日志（访客归属地已保留）`);
    await Promise.all([refresh(), statsLoading.refresh()]);
  } finally {
    purgeLogsSaving.value = false;
  }
}

/** 清空访客归属地：需输入确认文本，前端校验 + 后端二次校对 */
const purgeLocationsDialog = ref(false);
const purgeLocationsConfirm = ref('');
const purgeLocationsSaving = ref(false);

async function purgeLocations(): Promise<void> {
  if (purgeLocationsConfirm.value.trim() !== CLEAR_LOCATIONS_CONFIRM) {
    ElMessage.warning(`请输入「${CLEAR_LOCATIONS_CONFIRM}」以确认`);
    return;
  }
  if (purgeLocationsSaving.value) return;
  purgeLocationsSaving.value = true;
  try {
    const result = await purgeLocationsApi(purgeLocationsConfirm.value.trim());
    purgeLocationsDialog.value = false;
    purgeLocationsConfirm.value = '';
    ElMessage.success(`已清空 ${result.removed} 条访客归属地记录`);
    await statsLoading.refresh();
  } finally {
    purgeLocationsSaving.value = false;
  }
}

/** 日志设置：每张日志表最多保留条数（默认 10000，超出的按条数封顶清理） */

const settingsDialog = ref(false);

const settingsLoading = ref(false);

const settingsSaving = ref(false);

const settingsMaxRows = ref(10000);

const settingsMinRows = ref(100);

const settingsMaxRowsLimit = ref(1000000);

const backupKeepDays = ref(7);

async function openSettings(): Promise<void> {
  settingsDialog.value = true;
  settingsLoading.value = true;
  try {
    const settings = await getLogSettingsApi();
    settingsMaxRows.value = settings.maxRows;
    settingsMinRows.value = settings.limits.min;
    settingsMaxRowsLimit.value = settings.limits.max;
    backupKeepDays.value = settings.backupKeepDays;
  } catch (error) {
    ElMessage.error(errorMessage(error) || '读取日志设置失败');
  } finally {
    settingsLoading.value = false;
  }
}

async function saveSettings(): Promise<void> {
  const value = Math.round(Number(settingsMaxRows.value));
  if (!Number.isFinite(value) || value < settingsMinRows.value || value > settingsMaxRowsLimit.value) {
    ElMessage.warning(`保留条数需在 ${settingsMinRows.value} ~ ${settingsMaxRowsLimit.value} 之间`);
    return;
  }
  if (settingsSaving.value) return;
  settingsSaving.value = true;
  try {
    await updateLogSettingsApi(value);
    settingsDialog.value = false;
    ElMessage.success('日志设置已保存');
    await Promise.all([refresh(), statsLoading.refresh()]);
  } catch (error) {
    ElMessage.error(errorMessage(error) || '保存日志设置失败');
  } finally {
    settingsSaving.value = false;
  }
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

/**

 * 访客归属地：中国地图实现（交互参考 cloth-web-site 的客户分布地图）。

 *

 * - 省级视图用省级底图（34 个省份，区域名是短名「浙江」），数据按短名匹配；

 *   点击省份下钻到该省市级底图（按省过滤 china-cities 后 registerMap）。

 * - TOP5 常驻红点标注：数据项 label 自动落在区域中心，无需省会坐标；

 *   红点字号随排名递减，hideOverlap 防止东部密集标签互相压盖。

 * - 市级底图懒加载：只在首次下钻时才拉 550KB 的城市边界。

 */

/** 省级底图名（短名区域） */

const PROVINCE_MAP_NAME = 'china-provinces';

/** 市级底图注册名前缀 */

const CITY_MAP_PREFIX = 'province-';

/** ip2region 省份全称 → 省级底图区域短名 */

const PROVINCE_SHORT_NAMES: Record<string, string> = {
  北京市: '北京',
  天津市: '天津',
  河北省: '河北',
  山西省: '山西',
  内蒙古自治区: '内蒙古',
  辽宁省: '辽宁',
  吉林省: '吉林',
  黑龙江省: '黑龙江',
  上海市: '上海',
  江苏省: '江苏',
  浙江省: '浙江',
  安徽省: '安徽',
  福建省: '福建',
  江西省: '江西',
  山东省: '山东',
  河南省: '河南',
  湖北省: '湖北',
  湖南省: '湖南',
  广东省: '广东',
  广西壮族自治区: '广西',
  海南省: '海南',
  重庆市: '重庆',
  四川省: '四川',
  贵州省: '贵州',
  云南省: '云南',
  西藏自治区: '西藏',
  陕西省: '陕西',
  甘肃省: '甘肃',
  青海省: '青海',
  宁夏回族自治区: '宁夏',
  新疆维吾尔自治区: '新疆',
  台湾省: '台湾',
  香港特别行政区: '香港',
  澳门特别行政区: '澳门',
};

/** 反向索引：短名 → 全称，点击省级底图时反查 */

const SHORT_TO_FULL_NAME = new Map<string, string>(
  Object.entries(PROVINCE_SHORT_NAMES).map(([full, short]) => [short, full]),
);

/** 市级面要素：name/province 用于匹配，raw 保留原始几何供 registerMap */

interface GeoFeature {
  name: string;
  province: string;
  raw: Record<string, unknown>;
}

/** 当前视图：province=全国，city=某省地级市 */

type MapLevel = 'province' | 'city';

const mapReady = ref(false);

const mapLevel = ref<MapLevel>('province');

const activeProvince = ref('');

const cityMapLoading = ref(false);

/** 已注册的省级市级底图，避免重复注册 */

const registeredCityMaps = new Set<string>();

/** 市级面要素（首次下钻时才加载，约 550KB） */

let cityFeaturesPromise: Promise<GeoFeature[]> | null = null;

function loadCityFeatures(): Promise<GeoFeature[]> {
  cityFeaturesPromise ??= $fetch<never>('/geo/china-cities.json', { responseType: 'json' }).then((geo) => {
    interface RawFeature {
      properties?: { name?: string; province?: string };
    }

    return ((geo as { features?: RawFeature[] }).features ?? [])

      .map((feature) => ({
        name: feature.properties?.name ?? '',
        province: feature.properties?.province ?? '',
        raw: feature as unknown as Record<string, unknown>,
      }))
      .filter((feature) => feature.name && feature.province);
  });

  return cityFeaturesPromise;
}

/** 省级底图就绪（市级要素按需加载） */

async function ensureProvinceMap(): Promise<void> {
  if (mapReady.value) return;

  const { registerMap } = await import('echarts/core');

  const geo = await $fetch<never>('/geo/china-provinces.json', { responseType: 'json' });

  registerMap(PROVINCE_MAP_NAME, geo as never);

  mapReady.value = true;
}

onMounted(() => {
  void ensureProvinceMap();
});

/** 下钻加载序号：连续点击不同省份时丢弃过期结果 */

let drillSeq = 0;

async function drillProvince(shortName: string): Promise<void> {
  const full = SHORT_TO_FULL_NAME.get(shortName);

  if (!full) return;

  // 没有市级数据的省份不进入下钻，避免点了像没反应

  if (!geoSummary.value.get(full)?.cities.size) {
    ElMessage.info(`${full}暂无市级分布数据`);

    return;
  }

  const seq = ++drillSeq;

  cityMapLoading.value = true;

  try {
    const features = await loadCityFeatures();

    if (seq !== drillSeq) return;

    const picked = features.filter((feature) => feature.province === full);

    if (!picked.length) {
      ElMessage.info(`${full}暂无市级底图数据`);

      return;
    }

    const mapName = `${CITY_MAP_PREFIX}${full}`;

    if (!registeredCityMaps.has(mapName)) {
      const { registerMap } = await import('echarts/core');

      registerMap(mapName, {
        type: 'FeatureCollection',
        features: picked.map((feature) => ({
          type: 'Feature',
          properties: { name: feature.name },
          geometry: feature.raw.geometry,
        })),
      } as never);

      registeredCityMaps.add(mapName);
    }

    activeProvince.value = full;

    mapLevel.value = 'city';
  } finally {
    if (seq === drillSeq) cityMapLoading.value = false;
  }
}

function backToNation(): void {
  mapLevel.value = 'province';

  activeProvince.value = '';
}

/** 点击地图：全国视图下钻进对应省份 */

function onMapClick(params: { componentType?: string; name?: string }): void {
  if (mapLevel.value !== 'province' || params.componentType !== 'series') return;

  if (params.name) void drillProvince(params.name);
}

/** TOP 标注数量（省份 / 城市共用） */

const TOP_COUNT = 5;

/** 排名 1..5 对应的红点字号（排名越靠前点越大） */

const TOP_DOT_FONT_SIZES = [24, 20, 16, 13, 10];

/** TOP5 数据项的金色描边 */

const TOP_ITEM_STYLE = { borderColor: '#d4a017', borderWidth: 1.2 };

/** TOP 标注：红点 + 名称 + 数值；非 TOP 返回隐藏 */

function buildTopLabel(rank?: number): Record<string, unknown> {
  if (!rank) return { show: false };

  const dotSize = TOP_DOT_FONT_SIZES[rank - 1] ?? 10;

  const labelColor = isDark.value ? '#ffffff' : '#0f2f5e';

  const textBorder = isDark.value ? 'rgba(8, 20, 40, 0.9)' : 'rgba(255, 255, 255, 0.92)';

  return {
    show: true,
    formatter: '{dot|●}\n{b}\n{c}',
    color: labelColor,
    fontSize: 11,
    fontWeight: 'bold',
    textBorderColor: textBorder,
    textBorderWidth: 2,
    rich: {
      dot: {
        fontSize: dotSize,

        color: '#f5222d',

        lineHeight: dotSize,

        textBorderColor: textBorder,

        textBorderWidth: 2,
      },
    },
  };
}

/** 省级单位归一：补全后缀，匹配 GeoJSON 的 province 字段（全称） */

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

  if (/(省|市|自治区|特别行政区)$/.test(raw)) return raw;

  // 简称兜底：ip2region 偶尔返回「河北」这类无后缀名

  return `${raw}省`;
}

/**

 * 解析「中国 浙江省 杭州市」→ { province: 全称, city }。

 * 只统计中国境内地址：境外（United States / Japan …）与无法识别的如实排除，

 * 不做猜测性归类（否则「States」会被补成「States省」混进地图）。

 */

function parseGeo(raw: string): { province: string; city: string } {
  const parts = raw.split(' ').filter(Boolean);

  if (parts[0] !== '中国' || parts.length < 2) return { province: '', city: '' };

  return {
    province: normalizeProvince(parts[1] ?? parts[0]),

    // 只精确到省（如直辖市）时退回省份名，市级底图区域名与省同名，可匹配

    city: parts[2] ?? parts[1] ?? '',
  };
}

/** 聚合结果：省全称 → { total, cities: 市名 → 次数 } */

const geoSummary = computed(() => {
  const summary = new Map<string, { total: number; cities: Map<string, number> }>();

  for (const row of statsLoading.data.value?.locations ?? []) {
    const { province, city } = parseGeo(row.location);

    if (!province) continue;

    const entry = summary.get(province) ?? { total: 0, cities: new Map<string, number>() };

    entry.total += row.count;

    if (city) entry.cities.set(city, (entry.cities.get(city) ?? 0) + row.count);

    summary.set(province, entry);
  }

  return summary;
});

const locationOption = computed(() => {
  const summary = geoSummary.value;

  const narrow = isChartNarrow.value;

  const inCityView = mapLevel.value === 'city';

  // ---- data：全国视图用省短名匹配省级底图；市级视图用市名匹配市级底图 ----

  let data: Array<{
    name: string;

    value: number;

    label?: Record<string, unknown>;

    itemStyle?: Record<string, unknown>;
  }>;

  let max = 1;

  /** tooltip 里「省份全称 + 市级列表」的查询表（全国视图用） */

  let tipLookup: Map<string, { full: string; total: number; cities: Array<{ name: string; value: number }> }> | null =
    null;

  if (inCityView) {
    const cities = [...(summary.get(activeProvince.value)?.cities ?? new Map<string, number>())];

    max = Math.max(1, ...cities.map(([, value]) => value));

    const ranks = new Map<string, number>();

    cities

      .filter(([, value]) => value > 0)

      .sort((a, b) => b[1] - a[1])

      .slice(0, TOP_COUNT)

      .forEach(([name], index) => ranks.set(name, index + 1));

    data = cities.map(([name, value]) => {
      const rank = ranks.get(name);

      return { name, value, label: buildTopLabel(rank), itemStyle: rank ? TOP_ITEM_STYLE : undefined };
    });
  } else {
    tipLookup = new Map();

    const rows: Array<{ short: string; full: string; total: number; cities: Array<{ name: string; value: number }> }> =
      [];

    for (const [full, entry] of summary) {
      const short = PROVINCE_SHORT_NAMES[full] ?? full;

      const cities = [...entry.cities.entries()]

        .map(([name, value]) => ({ name, value }))

        .sort((a, b) => b.value - a.value);

      rows.push({ short, full, total: entry.total, cities });

      tipLookup.set(short, { full, total: entry.total, cities });
    }

    max = Math.max(1, ...rows.map((row) => row.total));

    const ranks = new Map<string, number>();

    rows

      .filter((row) => row.total > 0)

      .sort((a, b) => b.total - a.total)

      .slice(0, TOP_COUNT)

      .forEach((row, index) => ranks.set(row.short, index + 1));

    data = rows.map((row) => {
      const rank = ranks.get(row.short);

      return {
        name: row.short,

        value: row.total,

        label: buildTopLabel(rank),

        itemStyle: rank ? TOP_ITEM_STYLE : undefined,
      };
    });
  }

  // 无数据区域用中性底色（深色模式下不用亮色，避免刺眼）

  const areaColor = isDark.value ? '#232833' : '#eaeef5';

  const borderColor = isDark.value ? '#39425a' : '#c3cddd';

  return {
    tooltip: {
      trigger: 'item',

      //  confine：限制在地图区域内，否则卡片 overflow-hidden 会把 tooltip 裁掉

      confine: true,

      ...tooltipStyle(chartTheme.value),

      formatter: (params: { name: string; value?: number }) => {
        /*

         * 注意：底图「有该区域但数据里没有」时 echarts 给的 value 是 NaN

         * 而非 null/undefined，`?? 0` 拦不住它，必须用 Number.isFinite 判定。

         */

        const raw = Number(params.value);

        const count = Number.isFinite(raw) ? raw : 0;

        if (!inCityView && tipLookup) {
          const info = tipLookup.get(params.name);

          if (!info) return `${params.name}<br/>暂无访问记录`;

          const cityTip = info.cities.length
            ? '<br/>' +
              info.cities

                .slice(0, 4)

                .map((city) => `${city.name} ${city.value} 位`)

                .join('<br/>') +
              (info.cities.length > 4 ? `<br/>… 共 ${info.cities.length} 个地市` : '')
            : '';

          // 有市级数据才提示可下钻，避免点了像没反应

          const hint = info.cities.length ? '<br/><span style="color:#5d8cba">点击下钻市级分布</span>' : '';

          return `${info.full}<br/><b>${count}</b> 位访客${cityTip}${hint}`;
        }

        return `${params.name}<br/><b>${count}</b> 位访客`;
      },
    },

    visualMap: {
      show: false,

      // 显式从 0 起：否则少数有数据的区域会把色阶压成 [最小值, 最大值]

      min: 0,

      max,

      inRange: {
        color: ['#dbeafe', '#a8cbf8', '#5b9df3', '#2f7cf6'],
      },
    },

    series: [
      {
        name: '访客归属地',

        type: 'map',

        map: inCityView ? `${CITY_MAP_PREFIX}${activeProvince.value}` : PROVINCE_MAP_NAME,

        roam: true,

        scaleLimit: { min: inCityView ? 1 : 0.8, max: inCityView ? 24 : 12 },

        zoomOnMouseWheel: 'ctrl',

        moveOnMouseWheel: false,

        zoom: narrow ? 1.15 : 1.05,

        top: narrow ? 8 : 12,

        bottom: 8,

        selectedMode: false,

        label: { show: false },

        // TOP5 标签集中在东部时可能重叠：自动隐藏重叠标签

        labelLayout: { hideOverlap: true },

        itemStyle: { areaColor, borderColor, borderWidth: 0.6 },

        emphasis: {
          label: {
            show: true,

            fontSize: 11,

            color: isDark.value ? '#ffffff' : '#0f2f5e',

            fontWeight: 'bold',

            textBorderColor: isDark.value ? 'rgba(8,20,40,0.9)' : 'rgba(255,255,255,0.92)',

            textBorderWidth: 2,
          },

          itemStyle: { areaColor: '#1f6fe0' },
        },

        data,
      },
    ],
  };
});

/** 视图标识：切换视图时作为 VChart 的 key 强制重建实例。

 *  只合并 option 的话，echarts 会沿用上一次的漫游状态（center / zoom），

 *  下钻后省份会偏离画布中心；重建让新地图按自身边界重新居中。 */

const mapViewKey = computed<string>(() => (mapLevel.value === 'city' ? `city-${activeProvince.value}` : 'nation'));

/** 横向条形分布：比无标签环形图更易读，长操作名也不会挤在一起 */
function distributionOption(
  rows: Array<{ name: string; value: number }>,
  colorFor: (name: string) => string,
  emptyText: string,
) {
  const theme = chartTheme.value;
  const data = rows.slice(0, 10).reverse();

  return {
    grid: { left: 8, right: 52, top: 8, bottom: 8, containLabel: true },

    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, ...tooltipStyle(theme) },

    xAxis: { type: 'value', show: false },

    yAxis: {
      type: 'category',
      data: data.map((item) => item.name),
      ...axisStyle(theme, false),
      axisLabel: { color: theme.textSecondary, fontSize: 11, width: 92, overflow: 'truncate' },
    },

    series: [
      {
        type: 'bar',
        barWidth: 14,
        showBackground: true,
        backgroundStyle: { color: theme.splitLine, borderRadius: [0, 6, 6, 0] },
        data: data.map((item) => ({
          value: item.value,
          itemStyle: { color: colorFor(item.name), borderRadius: [0, 6, 6, 0] },
        })),
        label: { show: true, position: 'right', color: theme.textSecondary, fontSize: 11 },
        emphasis: { itemStyle: { opacity: 0.85 } },
      },
    ],

    graphic: data.length
      ? []
      : [
          {
            type: 'text',
            left: 'center',
            top: 'middle',
            style: { text: emptyText, fill: theme.textSecondary, fontSize: 12 },
          },
        ],
  };
}

/** 操作类型分布：数据来自 stats，切任何 tab 都不会变空 */
const actionOption = computed(() =>
  distributionOption(
    actionSummary.value.map((row) => ({ name: row.action, value: row.count })),
    () => '#409eff',
    '暂无操作日志',
  ),
);

/** 状态码分布：4xx 橙、5xx 红，正常请求太多反而淹没重点 */
const errorOption = computed(() =>
  distributionOption(
    (statsLoading.data.value?.statuses ?? [])
      .filter((row) => row.status >= 400)
      .map((row) => ({ name: String(row.status), value: row.count })),
    (name) => (Number(name) >= 500 ? '#f5222d' : '#f59e0b'),
    '暂无异常请求',
  ),
);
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
          <ElButton v-if="mapLevel === 'city'" text class="px-1.5!" @click="backToNation">
            <ElIcon><UIcon name="i-lucide-arrow-left" class="h-4 w-4" /></ElIcon>

            <span>全国</span>
          </ElButton>

          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-map-pinned" class="h-4.5 w-4.5 text-(--el-color-primary)" />

            <h2 class="truncate text-[15px] font-semibold text-(--el-text-color-primary)">
              {{ mapLevel === 'city' ? activeProvince : '访客归属地分布' }}
            </h2>
          </div>

          <ElTag v-if="mapLevel === 'city'" size="small" type="primary" effect="plain">地级市视图</ElTag>
        </div>

        <div class="flex items-center gap-3">
          <ElButton v-if="mapLevel !== 'city'" type="danger" plain size="small" @click="purgeLocationsDialog = true">
            <ElIcon><UIcon name="i-lucide-map-pinned-off" class="h-3.5 w-3.5" /></ElIcon>

            <span>清空归属地</span>
          </ElButton>

          <span class="text-[11.5px] text-(--el-text-color-placeholder)">
            {{
              mapLevel === 'city'
                ? '红点越大排名越前（TOP5） · Ctrl+滚轮缩放 / 拖拽平移'
                : '按省份着色 · 红点越大排名越前（TOP5） · 点击省份下钻'
            }}
          </span>
        </div>
      </div>

      <div class="relative w-full overflow-hidden rounded-lg h-80 sm:h-96 lg:h-112 xl:h-128">
        <ClientOnly>
          <VChart
            v-if="mapReady"
            :key="mapViewKey"
            :option="locationOption"
            class="absolute inset-0 h-full! w-full!"
            autoresize
            @click="onMapClick"
          />

          <div v-else class="flex h-full items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
            地图加载中…
          </div>

          <template #fallback>
            <div class="flex h-full items-center justify-center text-[13px] text-(--el-text-color-placeholder)">
              地图加载中…
            </div>
          </template>
        </ClientOnly>

        <!-- 下钻加载遮罩 -->

        <div
          v-if="cityMapLoading"
          class="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-black/40"
        >
          <span class="flex items-center gap-2 text-[13px] text-(--el-text-color-secondary)">
            <UIcon name="i-lucide-loader-2" class="h-4 w-4 animate-spin" />

            正在加载市级地图…
          </span>
        </div>
      </div>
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

          <ElButton @click="openSettings">
            <ElIcon><UIcon name="i-lucide-settings-2" class="h-3.5 w-3.5" /></ElIcon>

            <span>日志设置</span>
          </ElButton>

          <ElButton type="danger" plain @click="clearDialog = true">
            <ElIcon><UIcon name="i-lucide-trash-2" class="h-3.5 w-3.5" /></ElIcon>

            <span>清理</span>
          </ElButton>

          <ElButton type="danger" plain @click="purgeLogsDialog = true">
            <ElIcon><UIcon name="i-lucide-eraser" class="h-3.5 w-3.5" /></ElIcon>

            <span>清空日志</span>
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

    <!-- 日志设置 -->

    <AdminDialog v-model="settingsDialog" title="日志设置" width="470px">
      <p class="text-[13px] text-(--el-text-color-regular)">
        三张日志表（HTTP 请求 / 登录 / 操作）各自最多保留最新的 N 条记录，超出部分自动清理，避免日志被刷爆。
      </p>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <span class="text-[13px] text-(--el-text-color-secondary)">每张表最多保留</span>

        <ElInputNumber
          v-model="settingsMaxRows"
          :min="settingsMinRows"
          :max="settingsMaxRowsLimit"
          :step="1000"
          :disabled="settingsLoading"
          size="small"
        />

        <span class="text-[13px] text-(--el-text-color-secondary)">条</span>
      </div>

      <p class="mt-4 text-[12px] leading-relaxed text-(--el-text-color-placeholder)">
        每天 00:00 自动将昨日日志打包备份为 YYYY-MM-DD-logs.tar.gz（内含 runtime.log / request.log / operation.log /
        login.log），备份只保留最近 {{ backupKeepDays }} 天。
      </p>

      <template #footer>
        <ElButton @click="settingsDialog = false">取消</ElButton>

        <ElButton type="primary" :loading="settingsSaving" @click="saveSettings">保存</ElButton>
      </template>
    </AdminDialog>

    <!-- 清理对话框 -->

    <AdminDialog v-model="clearDialog" title="清理历史日志" width="420px">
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
    </AdminDialog>

    <!-- 清空全部日志（需输入确认文本） -->
    <AdminDialog v-model="purgeLogsDialog" title="清空全部日志" width="440px">
      <p class="text-[13px] leading-relaxed text-(--el-text-color-regular)">
        将删除 HTTP 请求 / 登录 / 操作三张日志表的<b>全部记录</b>，操作不可撤销。
        <b>访客归属地分布不受影响</b>，会继续保留。
      </p>

      <p class="mt-3 text-[13px] text-(--el-text-color-secondary)">
        请输入
        <code class="rounded bg-(--el-fill-color-light) px-1.5 py-0.5 font-mono">{{ CLEAR_LOGS_CONFIRM }}</code>
        以确认：
      </p>

      <ElInput v-model="purgeLogsConfirm" class="mt-2" size="small" :placeholder="CLEAR_LOGS_CONFIRM" clearable />

      <template #footer>
        <ElButton @click="purgeLogsDialog = false">取消</ElButton>

        <ElButton
          type="danger"
          :disabled="purgeLogsConfirm.trim() !== CLEAR_LOGS_CONFIRM"
          :loading="purgeLogsSaving"
          @click="purgeLogs"
        >
          确认清空
        </ElButton>
      </template>
    </AdminDialog>

    <!-- 清空访客归属地（需输入确认文本） -->
    <AdminDialog v-model="purgeLocationsDialog" title="清空访客归属地分布" width="440px">
      <p class="text-[13px] leading-relaxed text-(--el-text-color-regular)">
        将删除全部访客归属地记录，地图数据清空，操作不可撤销。<b>日志不受影响</b>。清空后新访客访问会重新记录。
      </p>

      <p class="mt-3 text-[13px] text-(--el-text-color-secondary)">
        请输入
        <code class="rounded bg-(--el-fill-color-light) px-1.5 py-0.5 font-mono">{{ CLEAR_LOCATIONS_CONFIRM }}</code>
        以确认：
      </p>

      <ElInput
        v-model="purgeLocationsConfirm"
        class="mt-2"
        size="small"
        :placeholder="CLEAR_LOCATIONS_CONFIRM"
        clearable
      />

      <template #footer>
        <ElButton @click="purgeLocationsDialog = false">取消</ElButton>

        <ElButton
          type="danger"
          :disabled="purgeLocationsConfirm.trim() !== CLEAR_LOCATIONS_CONFIRM"
          :loading="purgeLocationsSaving"
          @click="purgeLocations"
        >
          确认清空
        </ElButton>
      </template>
    </AdminDialog>
  </div>
</template>
