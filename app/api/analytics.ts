import { useGet } from './request';

export interface AnalyticsOverview {
  readers: number;
  visitors: number;
  avgProgress: number;
  avgDuration: number;
  totalDuration: number;
  completionRate: number;
}

export interface AnalyticsData {
  overview: AnalyticsOverview;
  progress: Array<{ name: string; value: number }>;
  trend: Array<{ date: string; readers: number; duration: number }>;
  topArticles: Array<{
    id: number;
    title: string;
    slug: string;
    categoryName: string;
    readers: number;
    avgProgress: number;
    totalDuration: number;
    completionRate: number;
    score: number;
  }>;
  categories: Array<{ name: string; readers: number; duration: number }>;
}

/** 热门分析数据（管理接口，调用点必须 await） */
export function useAnalyticsApi() {
  return useGet<AnalyticsData>('/admin/analytics');
}
