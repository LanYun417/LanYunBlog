/**
 * 分片上传 + 秒传。
 *
 * 上传流程（对照服务端四个接口）：
 * 1. **秒传预检**：<SECRET_7a212b28>），整个文件一次算；
 *    命中 → 直接返回已有记录，零字节传输。>50MB 的文件跳过预检
 *    （浏览器一次性读入内存压力大），改由服务端合并时判定秒传。
 * 2. **分片传输**：默认 5MB/片，每片独立 POST /api/admin/upload/chunk。
 *    上传前先查 /chunks 拿已传分片，实现断点续传。
 * 3. **合并**：POST /api/admin/upload/merge，服务端拼接、算 sha1、入库
 *    （合并时若命中同内容文件同样走秒传，返回 duplicated）。
 *
 * uploadId 由内容哈希 + 时间戳生成：同一文件重传会复用同一 uploadId，
 * 天然续传；不同文件互不干扰。
 */
export const CHUNK_SIZE = 5 * 1024 * 1024;
const INSTANT_CHECK_MAX = 50 * 1024 * 1024;

export type UploadPhase = 'pending' | 'hashing' | 'instant' | 'uploading' | 'merging' | 'success' | 'error';

export interface UploadTask {
  id: number;
  file: File;
  name: string;
  size: number;
  /** 0-100 */
  progress: number;
  phase: UploadPhase;
  message: string;
  /** 秒传命中标记 */
  instant: boolean;
  /** 成功后的文件记录 */
  result: StoredFile | null;
  error: string;
}

export function useChunkUpload() {
  const tasks = ref<UploadTask[]>([]);
  let seq = 0;

  const busy = computed(() =>
    tasks.value.some(
      (task) =>
        task.phase === 'uploading' || task.phase === 'merging' || task.phase === 'hashing' || task.phase === 'instant',
    ),
  );

  /** 计算整个文件的内容哈希（Web Crypto，秒传预检用） */
  async function hashFile(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-1', buffer);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function patch(id: number, payload: Partial<UploadTask>): void {
    const task = tasks.value.find((item) => item.id === id);
    if (task) Object.assign(task, payload);
  }

  /** 上传单个文件（分片 + 秒传 + 续传） */
  async function uploadFile(file: File, purpose = 'file'): Promise<StoredFile | null> {
    const id = ++seq;
    const task: UploadTask = {
      id,
      file,
      name: file.name,
      size: file.size,
      progress: 0,
      phase: 'pending',
      message: '等待中',
      instant: false,
      result: null,
      error: '',
    };
    tasks.value = [task, ...tasks.value];

    try {
      // ---- 1. 秒传预检 ----
      let hash = '';
      if (file.size <= INSTANT_CHECK_MAX) {
        patch(id, { phase: 'hashing', message: '计算文件指纹…' });
        hash = await hashFile(file);
        patch(id, { phase: 'instant', message: '检查是否已存在…' });
        const check = await $fetch<{ hit: boolean; file: StoredFile | null }>('/api/admin/upload/instant', {
          method: 'POST',
          body: { hash, name: file.name },
        });
        if (check.hit && check.file) {
          patch(id, {
            phase: 'success',
            progress: 100,
            instant: true,
            message: '秒传成功（服务器已有同内容文件）',
            result: check.file,
          });
          return check.file;
        }
      }

      // ---- 2. 分片传输 ----
      const uploadId = `${hash || 'chunk'}-${Date.now().toString(36)}`;
      const total = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
      const uploaded = await $fetch<{ uploaded: number[] }>('/api/admin/upload/chunks', { query: { uploadId } });
      const done = new Set(uploaded.uploaded);

      patch(id, { phase: 'uploading', message: done.size ? `继续上传（已完成 ${done.size}/${total} 片）` : '上传中' });

      for (let index = 0; index < total; index++) {
        if (done.has(index)) {
          patch(id, { progress: Math.round(((index + 1) / total) * 100) });
          continue;
        }
        const start = index * CHUNK_SIZE;
        const chunk = file.slice(start, Math.min(start + CHUNK_SIZE, file.size));
        const body = new FormData();
        body.append('chunk', chunk, `${file.name}.part`);
        body.append('uploadId', uploadId);
        body.append('index', String(index));
        body.append('total', String(total));
        await $fetch('/api/admin/upload/chunk', { method: 'POST', body });
        patch(id, {
          progress: Math.round(((index + 1) / total) * 100),
          message: `上传中 ${index + 1}/${total} 片`,
        });
      }

      // ---- 3. 合并 ----
      patch(id, { phase: 'merging', message: '合并分片…' });
      const merged = await $fetch<{ file: StoredFile }>('/api/admin/upload/merge', {
        method: 'POST',
        body: { uploadId, total, name: file.name, type: file.type || 'application/octet-stream', purpose },
      });
      patch(id, {
        phase: 'success',
        progress: 100,
        message: merged.file.duplicated ? '秒传成功（合并时发现同内容文件）' : '上传成功',
        instant: Boolean(merged.file.duplicated),
        result: merged.file,
      });
      return merged.file;
    } catch (error: unknown) {
      const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
      patch(id, {
        phase: 'error',
        error: message || '上传失败，请重试',
        message: '上传失败',
      });
      return null;
    }
  }

  /** 批量上传（串行：进度可读，避免大文件并发把内存打满） */
  async function uploadAll(files: File[], purpose = 'file'): Promise<StoredFile[]> {
    const done: StoredFile[] = [];
    for (const file of files) {
      const result = await uploadFile(file, purpose);
      if (result) done.push(result);
    }
    return done;
  }

  function removeTask(id: number): void {
    tasks.value = tasks.value.filter((task) => task.id !== id);
  }

  function clearFinished(): void {
    tasks.value = tasks.value.filter((task) => task.phase !== 'success' && task.phase !== 'error');
  }

  return { tasks, busy, uploadFile, uploadAll, removeTask, clearFinished };
}
