/** 仪表盘统计 */
import { useGet } from './request';

/** 后台首页统计响应 */
export interface DashboardData {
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

export function useDashboardApi() {
  return useGet<DashboardData>('/admin/stats');
}
