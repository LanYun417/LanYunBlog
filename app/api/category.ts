/** 分类 / 标签 */
import { del, post, put, useGet } from './request';
import type { Category, CategoryNode, Tag } from '#shared/types/blog';

export interface CategoryTreeResult {
  tree: CategoryNode[];
  flat: Category[];
}

export function useAdminCategoriesApi() {
  return useGet<CategoryTreeResult>('/admin/categories');
}

export function createCategoryApi(data: unknown): Promise<Category> {
  return post('/admin/categories', data);
}

export function updateCategoryApi(id: number, data: unknown): Promise<Category> {
  return put(`/admin/categories/${id}`, data);
}

export function deleteCategoryApi(id: number): Promise<{ ok: boolean; detachedArticles: number }> {
  return del(`/admin/categories/${id}`);
}

export function useAdminTagsApi() {
  return useGet<Tag[]>('/admin/tags');
}

export function createTagApi(data: unknown): Promise<Tag> {
  return post('/admin/tags', data);
}

export function updateTagApi(id: number, data: unknown): Promise<Tag> {
  return put(`/admin/tags/${id}`, data);
}

export function deleteTagApi(id: number): Promise<{ ok: boolean }> {
  return del(`/admin/tags/${id}`);
}

/** 一键为未设颜色的标签自动分配颜色 */
export function autoColorTagsApi(): Promise<{ updated: number }> {
  return post('/admin/tags/auto-color', {});
}
