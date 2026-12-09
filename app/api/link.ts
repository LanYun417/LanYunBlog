/** 友链：前台列表/申请 + 后台增删改查 */
import { del, post, put, useGet } from './request';
import type { Link } from '#shared/types/blog';

export function usePublicLinksApi() {
  return useGet<Link[]>('/public/links');
}

export function applyLinkApi(data: unknown): Promise<{ ok: boolean; message: string }> {
  return post('/public/links/apply', data);
}

export function useAdminLinksApi() {
  return useGet<Link[]>('/admin/links');
}

export function createLinkApi(data: unknown): Promise<Link> {
  return post('/admin/links', data);
}

export function updateLinkApi(id: number, data: unknown): Promise<Link> {
  return put(`/admin/links/${id}`, data);
}

export function deleteLinkApi(id: number): Promise<{ ok: boolean }> {
  return del(`/admin/links/${id}`);
}
