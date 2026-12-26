/** 文章：前台列表/详情 + 后台增删改查 */
import type { Ref } from 'vue';
import { apiFetch } from '~/utils/api';
import { del, post, put, useGet } from './request';
import type { ArticleDetailResponse, ArticleSummary, PagedResult } from '#shared/types/blog';

const BASE = '/api';

/** 列表筛选参数：支持直接传 ref（useGet 会解包，响应式变化自动重新请求） */
export interface ArticleQuery {
  page?: number | Ref<number>;
  pageSize?: number | Ref<number>;
  q?: string | Ref<string>;
  category?: string | Ref<string | undefined>;
  tag?: string | Ref<string | undefined>;
  month?: string | Ref<string | undefined>;
  day?: string | Ref<string | undefined>;
  sort?: 'views';
}

type PublicArticlePage = PagedResult<ArticleSummary> & { days?: Record<string, number> };

export function usePublicArticlesApi(query: ArticleQuery) {
  return useGet<PublicArticlePage>('/public/articles', { query });
}

export function useArticleDetailApi(slug: () => string) {
  return useGet<ArticleDetailResponse>(() => `/public/articles/${slug()}`);
}

export function useAdminArticlesApi(query: MaybeRef<Record<string, unknown>>) {
  return useGet<PagedResult<ArticleSummary>>('/admin/articles', { query });
}

/** 后台文章详情（编辑页回填） */
export function getArticleApi<T = unknown>(id: number): Promise<T> {
  return apiFetch<T>(`${BASE}/admin/articles/${id}`);
}

export function createArticleApi<T = unknown>(data: unknown): Promise<T> {
  return post<T>('/admin/articles', data);
}

export function updateArticleApi<T = unknown>(id: number, data: unknown): Promise<T> {
  return put<T>(`/admin/articles/${id}`, data);
}

export function deleteArticleApi(id: number): Promise<{ ok: boolean }> {
  return del(`/admin/articles/${id}`);
}
