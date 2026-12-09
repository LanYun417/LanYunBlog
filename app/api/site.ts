/** 站点 / 关于我 / 设置 */
import { put, useGet } from './request';
import type { SiteSettings, AuthorSettings } from '#shared/types/blog';

export interface SiteContext {
  site: SiteSettings;
  author: AuthorSettings;
  stats: Record<string, number>;
  categories: unknown[];
  tags: unknown[];
  archives: unknown[];
}

export function useSiteApi() {
  // 固定 key：布局与多个页面同时调用只发一次请求，SSR 结果随 payload 注水
  return useGet<SiteContext>('/public/site', { key: 'site-context' });
}

export function useSettingsApi() {
  return useGet<{ site: SiteSettings; author: AuthorSettings }>('/admin/settings');
}

export function updateSiteApi(site: Partial<SiteSettings>): Promise<{ site: SiteSettings; author: AuthorSettings }> {
  return put('/admin/settings', { site });
}

export function updateAuthorApi(
  author: Partial<AuthorSettings>,
): Promise<{ site: SiteSettings; author: AuthorSettings }> {
  return put('/admin/settings', { author });
}
