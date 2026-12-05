import zhCn from 'element-plus/es/locale/lang/zh-cn';

interface AdminTab {
  path: string;
  title: string;
}

const tabs = useState<AdminTab[]>('admin-tabs', () => []);

/** 后台标签页：记录访问过的页面，和 saf-web 一致的 TagsView 交互 */
export function useAdminTabs() {
  const route = useRoute();
  const router = useRouter();

  function addTab(): void {
    const title = (route.meta.title as string) || route.name?.toString() || '页面';
    if (route.path === '/admin/login') return;
    if (!tabs.value.some((tab) => tab.path === route.path)) {
      tabs.value.push({ path: route.path, title });
    }
  }

  function closeTab(path: string): void {
    const index = tabs.value.findIndex((tab) => tab.path === path);
    if (index === -1) return;
    const wasActive = route.path === path;
    tabs.value.splice(index, 1);
    if (wasActive) {
      const next = tabs.value[index] ?? tabs.value[index - 1];
      void router.push(next ? next.path : '/admin');
    }
  }

  function closeOthers(path: string): void {
    tabs.value = tabs.value.filter((tab) => tab.path === path || tab.path === '/admin');
  }

  /** 关闭左侧 / 右侧标签 */
  function closeSide(path: string, side: 'left' | 'right'): void {
    const index = tabs.value.findIndex((tab) => tab.path === path);
    if (index === -1) return;
    const keep = tabs.value.filter((tab, i) =>
      side === 'left' ? i >= index || tab.path === '/admin' : i <= index || tab.path === '/admin',
    );
    tabs.value = keep;
    if (!keep.some((tab) => tab.path === route.path)) {
      void router.push(path);
    }
  }

  function reset(): void {
    tabs.value = [];
  }

  return { tabs, addTab, closeTab, closeOthers, closeSide, reset, locale: zhCn };
}
