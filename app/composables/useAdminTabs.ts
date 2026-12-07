import zhCn from 'element-plus/es/locale/lang/zh-cn';

interface AdminTab {
  path: string;
  title: string;
  /** 常驻标签：不可关闭、刷新/初始化时保证存在且位于首位（对齐 saf-web 的 affix） */
  affix?: boolean;
}

/** 后台首页：常驻标签，登录后或刷新落盘时始终第一个出现 */
const HOME_TAB: AdminTab = { path: '/admin', title: '首页', affix: true };

const tabs = useState<AdminTab[]>('admin-tabs', () => [HOME_TAB]);

/** 保证常驻标签存在且在最前（刷新落在子页面、或历史状态被清掉时兜底） */
function ensureAffix(): void {
  if (!tabs.value.some((tab) => tab.path === HOME_TAB.path)) {
    tabs.value.unshift(HOME_TAB);
  }
}

/** 后台标签页：记录访问过的页面，和 saf-web 一致的 TagsView 交互 */
export function useAdminTabs() {
  const route = useRoute();
  const router = useRouter();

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
