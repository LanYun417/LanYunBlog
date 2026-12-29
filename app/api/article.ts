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

export interface ArticleDeleteResult {
  ok: boolean;
  deleted: number;
  removedFiles: number;
}

export function deleteArticleApi(id: number): Promise<ArticleDeleteResult> {
  return del(`/admin/articles/${id}`);
}

/** 批量删除文章（同时清理独占的封面与正文图片） */
export function batchDeleteArticlesApi(ids: number[]): Promise<ArticleDeleteResult> {
  return post('/admin/articles/batch-delete', { ids });
}

/** 一键清空全部文章（同时清理独占的封面与正文图片） */
export function clearArticlesApi(): Promise<ArticleDeleteResult> {
  return post('/admin/articles/clear');
}
