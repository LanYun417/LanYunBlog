/**
 * 后台侧栏菜单的默认定义（前后端共用基线）。
 *
 * 菜单管理（后台「菜单管理」页）只允许基于这份基线做：
 * - 菜单项（子菜单）：分组内排序、重命名、更换图标；
 * - 分组（子菜单的父级）：排序、重命名、更换图标；
 * 不支持新增/删除菜单项或修改路径。
 */
export interface AdminMenuItem {
  path: string;
  title: string;
  icon: string;
}

export interface AdminMenuGroup {
  /** 分组标识：固定为默认分组标题（重命名不影响标识） */
  key: string;
  /** 分组默认标题（已合并覆盖后的展示标题见 mergeAdminMenu） */
  title: string;
  /** 分组默认图标 */
  icon: string;
  items: AdminMenuItem[];
}

/** 后台默认菜单（代码基线） */
export const DEFAULT_ADMIN_MENU: AdminMenuGroup[] = [
  {
    // 单页分组会渲染成独立菜单项，不显示父级，也不会出现子菜单
    key: '首页',
    title: '首页',
    icon: 'i-lucide-home',
    items: [{ path: '/admin', title: '首页', icon: 'i-lucide-home' }],
  },
  {
    key: '数据与日志',
    title: '数据与日志',
    icon: 'i-lucide-database',
    items: [
      { path: '/admin/analytics', title: '热门分析', icon: 'i-lucide-trending-up' },
      { path: '/admin/logs', title: '日志管理', icon: 'i-lucide-scroll-text' },
    ],
  },
  {
    key: '内容',
    title: '内容',
    icon: 'i-lucide-file-text',
    items: [
      { path: '/admin/articles', title: '文章管理', icon: 'i-lucide-file-text' },
      { path: '/admin/categories', title: '分类管理', icon: 'i-lucide-folder-tree' },
      { path: '/admin/tags', title: '标签管理', icon: 'i-lucide-tags' },
    ],
  },
  {
    key: 'AI',
    title: 'AI',
    icon: 'i-lucide-sparkles',
    items: [{ path: '/admin/chat', title: 'AI 对话', icon: 'i-lucide-message-square-text' }],
  },
  {
    key: '资源',
    title: '资源',
    icon: 'i-lucide-images',
    items: [
      { path: '/admin/albums', title: '照片管理', icon: 'i-lucide-images' },
      { path: '/admin/files', title: '文件管理', icon: 'i-lucide-folder-open' },
    ],
  },
  {
    key: '站点',
    title: '站点',
    icon: 'i-lucide-settings',
    items: [
      { path: '/admin/links', title: '友链管理', icon: 'i-lucide-link' },
      { path: '/admin/about', title: '关于我', icon: 'i-lucide-user-round' },
      { path: '/admin/settings', title: '站点设置', icon: 'i-lucide-settings' },
      { path: '/admin/ai', title: 'AI 助手', icon: 'i-lucide-bot' },
      { path: '/admin/menus', title: '菜单管理', icon: 'i-lucide-list-tree' },
    ],
  },
];

/** 全部菜单项 path 平铺（默认顺序） */
export const ADMIN_MENU_PATHS: string[] = DEFAULT_ADMIN_MENU.flatMap((group) => group.items.map((item) => item.path));

/** 全部分组标识（默认标题） */
export const ADMIN_MENU_GROUP_KEYS: string[] = DEFAULT_ADMIN_MENU.map((group) => group.key);

/** 按 path 覆盖名称与图标；字段缺省表示沿用默认 */
export interface AdminMenuItemOverride {
  title?: string;
  icon?: string;
}

/** 分组级覆盖：重命名分组 / 更换分组图标（以默认分组标题为标识） */
export interface AdminMenuGroupOverride {
  title?: string;
  icon?: string;
}

/** 菜单自定义设置：名称/图标覆盖 + 显示顺序（完整排列，缺失项按默认顺序补齐） */
export interface AdminMenuSettings {
  overrides: Record<string, AdminMenuItemOverride>;
  order: string[];
  /** 分组显示顺序（默认分组标题排列，缺失的分组按默认顺序补齐） */
  groupOrder: string[];
  /** 分组标题 / 图标覆盖 */
  groupOverrides: Record<string, AdminMenuGroupOverride>;
}

/** 默认菜单设置（未自定义时） */
export const DEFAULT_ADMIN_MENU_SETTINGS: AdminMenuSettings = {
  overrides: {},
  order: [...ADMIN_MENU_PATHS],
  groupOrder: [...ADMIN_MENU_GROUP_KEYS],
  groupOverrides: {},
};

/** 菜单项默认名称 */
export function defaultMenuTitle(path: string): string {
  for (const group of DEFAULT_ADMIN_MENU) {
    for (const item of group.items) {
      if (item.path === path) return item.title;
    }
  }
  return '';
}

/** 菜单项默认图标 */
export function defaultMenuIcon(path: string): string {
  for (const group of DEFAULT_ADMIN_MENU) {
    for (const item of group.items) {
      if (item.path === path) return item.icon;
    }
  }
  return '';
}

/**
 * 把自定义设置合并进默认菜单：
 * - 菜单项按覆盖改名称/图标，按 order 调整分组内顺序；
 * - 分组按覆盖改标题/图标，按 groupOrder 调整分组顺序。
 * 只认已知 path / 分组；未知项静默丢弃（菜单演进后旧配置自动失效）。
 */
export function mergeAdminMenu(settings: AdminMenuSettings): AdminMenuGroup[] {
  const orderIndex = new Map<string, number>();
  settings.order.forEach((path, index) => orderIndex.set(path, index));
  const groupOrderIndex = new Map<string, number>();
  (settings.groupOrder ?? []).forEach((key, index) => groupOrderIndex.set(key, index));

  const groups = DEFAULT_ADMIN_MENU.map((group) => {
    const groupOverride = settings.groupOverrides?.[group.key];
    return {
      key: group.key,
      title: groupOverride?.title?.trim() || group.title,
      icon: groupOverride?.icon?.trim() || group.icon,
      items: group.items
        .map((item) => {
          const override = settings.overrides[item.path];
          return {
            path: item.path,
            title: override?.title?.trim() || item.title,
            icon: override?.icon?.trim() || item.icon,
          };
        })
        .sort(
          (a, b) =>
            (orderIndex.get(a.path) ?? Number.MAX_SAFE_INTEGER) - (orderIndex.get(b.path) ?? Number.MAX_SAFE_INTEGER),
        ),
    };
  });

  return groups.sort(
    (a, b) =>
      (groupOrderIndex.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (groupOrderIndex.get(b.key) ?? Number.MAX_SAFE_INTEGER),
  );
}
