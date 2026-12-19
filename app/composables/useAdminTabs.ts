import zhCn from 'element-plus/es/locale/lang/zh-cn';

interface AdminTab {
  path: string;
  title: string;
  /** 常驻标签：不可关闭、刷新/初始化时保证存在且位于首位（对齐 saf-web 的 affix） */
  affix?: boolean;
}

/** 后台首页：常驻标签，登录后或刷新落盘时始终第一个出现 */
const HOME_TAB: AdminTab = { path: '/admin', title: '首页', affix: true };

const STORAGE_KEY = 'ly-admin-tabs';

const tabs = useState<AdminTab[]>('admin-tabs', () => [HOME_TAB]);

/** 持久化监听只绑定一次（useAdminTabs 可能在多处调用） */
let persistenceBound = false;

/** 从 localStorage 读取已保存的标签；SSR 环境、隐私模式、脏数据均安全降级 */
function loadTabs(): AdminTab[] | null {
  if (!import.meta.client) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter(
      (item): item is AdminTab =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as AdminTab).path === 'string' &&
        typeof (item as AdminTab).title === 'string',
    );
    return valid.length ? valid : null;
  } catch {
    return null;
  }
}

/** 写入 localStorage；存储不可用时静默忽略，不影响后台使用 */
function saveTabs(list: AdminTab[]): void {
  if (!import.meta.client) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* 隐私模式 / 配额满：忽略 */
  }
}

/** 保证常驻标签存在且在最前（刷新落在子页面、或历史状态被清掉时兜底） */
function ensureAffix(): void {
  if (!tabs.value.some((tab) => tab.path === HOME_TAB.path)) {
    tabs.value.unshift(HOME_TAB);
  }
}

/** 恢复 localStorage 状态并把常驻首页提到首位（合并当前路由的标签，避免丢失） */
function restoreTabs(): void {
  const saved = loadTabs();
  if (!saved) return;
  const merged = [...saved];
  for (const tab of tabs.value) {
    if (!merged.some((item) => item.path === tab.path)) merged.push(tab);
  }
  const homeIndex = merged.findIndex((tab) => tab.path === HOME_TAB.path);
  if (homeIndex > 0) {
    const [home] = merged.splice(homeIndex, 1);
    if (home) merged.unshift(home);
  } else if (homeIndex === -1) merged.unshift(HOME_TAB);
  tabs.value = merged;
}

/** 后台标签页：记录访问过的页面，和 saf-web 一致的 TagsView 交互；localStorage 持久化 */
export function useAdminTabs() {
  const route = useRoute();
  const router = useRouter();

  onMounted(() => {
    // 水合完成后再恢复，避免 SSR/客户端首帧不一致
    restoreTabs();
    if (!persistenceBound) {
      persistenceBound = true;
      // 深度监听：新增 / 关闭 / 关闭其他 / 关闭侧边 / 重置都会自动落盘
      watch(tabs, (list) => saveTabs(list), { deep: true });
    }
  });

  function addTab(): void {
    if (route.path === '/admin/login') return;
    ensureAffix();
    const title = (route.meta.title as string) || route.name?.toString() || '页面';
    if (!tabs.value.some((tab) => tab.path === route.path)) {
      tabs.value.push({ path: route.path, title });
    }
  }

  function closeTab(path: string): void {
    const target = tabs.value.find((tab) => tab.path === path);
    if (!target || target.affix) return;
    const index = tabs.value.findIndex((tab) => tab.path === path);
    const wasActive = route.path === path;
    tabs.value.splice(index, 1);
    if (wasActive) {
      const next = tabs.value[index] ?? tabs.value[index - 1];
      void router.push(next ? next.path : '/admin');
    }
  }

  function closeOthers(path: string): void {
    tabs.value = tabs.value.filter((tab) => tab.path === path || tab.affix);
  }

  /** 关闭左侧 / 右侧标签 */
  function closeSide(path: string, side: 'left' | 'right'): void {
    const index = tabs.value.findIndex((tab) => tab.path === path);
    if (index === -1) return;
    const keep = tabs.value.filter((tab, i) =>
      side === 'left' ? i >= index || !!tab.affix : i <= index || !!tab.affix,
    );
    tabs.value = keep;
    if (!keep.some((tab) => tab.path === route.path)) {
      void router.push(path);
    }
  }

  function reset(): void {
    tabs.value = [HOME_TAB];
  }

  return { tabs, addTab, closeTab, closeOthers, closeSide, reset, locale: zhCn };
}
