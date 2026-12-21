/** 后台菜单自定义设置：排序 / 重命名 / 图标覆盖（不支持新增删除与修改路径） */
import { put, useGet } from './request';
import type { AdminMenuSettings } from '#shared/utils/adminMenu';

/** 固定 key：布局与设置页共享同一份 useAsyncData 缓存，保存后刷新即同步侧栏 */
const CACHE_KEY = 'admin-menu-settings';

export function useAdminMenuSettingsApi() {
  return useGet<AdminMenuSettings>('/admin/menu-settings', { key: CACHE_KEY });
}

export function updateAdminMenuSettingsApi(settings: AdminMenuSettings): Promise<AdminMenuSettings> {
  return put('/admin/menu-settings', settings);
}
