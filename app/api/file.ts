/** 文件管理 + 分片上传（后端见 server/api/admin/upload/*） */
import { apiFetch } from '~/utils/api';
import { del, useGet } from './request';
import type { StoredFile } from '#shared/types/blog';

const BASE = '/api';

export interface FilePage {
  files: StoredFile[];
  total: number;
  page: number;
  pageSize: number;
}

export function useFilesApi(query: Record<string, unknown>) {
  return useGet<FilePage>('/admin/files', { query });
}

export function deleteFileApi(id: number): Promise<{ ok: boolean }> {
  return del(`/admin/files/${id}`);
}

/** 秒传预检：只发哈希，不发文件字节 */
export function checkInstantApi(hash: string, name?: string): Promise<{ hit: boolean; file: StoredFile | null }> {
  return apiFetch(`${BASE}/admin/upload/instant`, {
    method: 'POST',
    body: { hash, name },
  });
}

/** 上传单个分片 */
export function uploadChunkApi(form: FormData): Promise<{ received: number; total: number }> {
  return apiFetch(`${BASE}/admin/upload/chunk`, { method: 'POST', body: form });
}

/** 查询已接收的分片（断点续传） */
export function listChunksApi(uploadId: string): Promise<{ uploaded: number[] }> {
  return apiFetch(`${BASE}/admin/upload/chunks`, { query: { uploadId } });
}

/** 合并分片 */
export function mergeChunksApi(payload: {
  uploadId: string;
  total: number;
  name: string;
  type: string;
  purpose: string;
}): Promise<{ file: StoredFile }> {
  return apiFetch(`${BASE}/admin/upload/merge`, { method: 'POST', body: payload });
}

/** 直传（编辑器内嵌图片等小文件） */
export function uploadDirectApi(form: FormData): Promise<{ files: StoredFile[]; file: StoredFile }> {
  return apiFetch(`${BASE}/admin/upload`, { method: 'POST', body: form });
}
