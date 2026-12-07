import type { SiteContext } from '#shared/types/blog';

/**
 * 站点公共数据（站点信息、作者、统计、分类、标签、归档）。
 * 使用固定 key，布局与页面同时调用只会发起一次请求，SSR 期间结果随 payload 注水。
 */
export function useSiteContext() {
  return useAsyncData<SiteContext>('site-context', () => $fetch('/api/public/site'));
}

/** 日期 + 时间（到分钟）：用于「更新于」这类需要区分同一天内修改的场景 */
export function formatDateTime(value?: string | null): string {
  if (!value) return '';
  const parsed = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) return value;
  const time = `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
  return `${formatDate(value)} ${time}`;
}

/** 日期展示统一走这里，避免各页面格式不一致 */
export function formatDate(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatNumber(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
}
