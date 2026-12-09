/** 相册 / 照片 */
import { del, post, put, useGet } from './request';
import type { Photo } from '#shared/types/blog';

export function usePublicPhotosApi() {
  return useGet<Photo[]>('/public/photos');
}

export function usePublicAlbumsApi() {
  return useGet<unknown[]>('/public/albums');
}

export function useAdminPhotosApi() {
  return useGet<Photo[]>('/admin/photos');
}

export function createPhotoApi(data: unknown): Promise<{ id: number; albumId: number; url: string }> {
  return post('/admin/photos', data);
}

export function updatePhotoApi(id: number, data: unknown): Promise<{ ok: boolean }> {
  return put(`/admin/photos/${id}`, data);
}

export function deletePhotoApi(id: number): Promise<{ ok: boolean }> {
  return del(`/admin/photos/${id}`);
}
