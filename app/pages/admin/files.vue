<script setup lang="ts">
import type { StoredFile } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '文件管理' });

const { width } = useWindowSize();
const isMobile = computed(() => width.value < 768);

const keyword = ref('');
const { data, refresh } = await useFetch<StoredFile[]>('/api/admin/files', { query: { q: keyword } });

const fileInput = ref<HTMLInputElement>();
const uploading = ref(false);

const list = computed(() => data.value ?? []);
const imageCount = computed(() => list.value.filter((file) => file.mime.startsWith('image/')).length);
const totalSize = computed(() => list.value.reduce((sum, file) => sum + file.size, 0));

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

function isImage(file: StoredFile): boolean {
  return file.mime.startsWith('image/');
}

function fileIcon(file: StoredFile): string {
  if (isImage(file)) return 'i-lucide-image';
  if (file.mime.includes('pdf')) return 'i-lucide-file-text';
  if (file.mime.includes('zip')) return 'i-lucide-file-archive';
  return 'i-lucide-file';
}

async function upload(event: Event): Promise<void> {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  if (!files.length) return;

  uploading.value = true;
  try {
    for (const file of files) {
      const payload = new FormData();
      payload.append('file', file);
      payload.append('purpose', 'file');
      await $fetch('/api/admin/upload', { method: 'POST', body: payload });
    }
    ElMessage.success(`已上传 ${files.length} 个文件`);
    void refresh();
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '上传失败');
  } finally {
    uploading.value = false;
    if (fileInput.value) fileInput.value.value = '';
  }
}

async function copyUrl(file: StoredFile): Promise<void> {
  try {
    await navigator.clipboard.writeText(file.url);
    ElMessage.success('链接已复制');
  } catch {
    ElMessage.warning('浏览器拒绝了剪贴板访问，请手动复制');
  }
}

async function remove(file: StoredFile): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除「${file.name}」吗？文件与引用链接都会失效。`, '删除文件', { type: 'warning' });
  } catch {
    return;
  }

  try {
    await $fetch(`/api/admin/files/${file.id}`, { method: 'DELETE' });
    ElMessage.success('已删除');
    void refresh();
  } catch {
    ElMessage.error('删除失败');
  }
}

function search(): void {
  void refresh();
}
</script>

<template>
  <div class="space-y-3">
    <div class="admin-card px-3 py-2.5 sm:px-4">
      <ElForm :inline="!isMobile" :label-position="isMobile ? 'top' : 'right'" class="admin-filter" @submit.prevent>
        <ElFormItem label="文件名" class="mb-0!">
          <ElInput v-model="keyword" placeholder="按文件名搜索" clearable @keyup.enter="search" @clear="search">
            <template #prefix>
              <ElIcon><UIcon name="i-lucide-search" class="h-4 w-4" /></ElIcon>
            </template>
          </ElInput>
        </ElFormItem>
        <ElFormItem class="mb-0!">
          <ElButton type="primary" class="w-full sm:w-auto" @click="search">查询</ElButton>
        </ElFormItem>
      </ElForm>
    </div>

    <div class="admin-card flex min-w-0 flex-col">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-y-2 px-4 py-3">
        <div class="flex min-w-0 items-center gap-2">
          <span class="text-[15px] font-semibold text-(--el-text-color-primary)">文件管理</span>
          <span class="text-[12px] text-(--el-text-color-placeholder)"
            >共 {{ list.length }} 个文件（{{ imageCount }} 张图片），合计 {{ formatSize(totalSize) }}</span
          >
        </div>
        <ElButton type="primary" :loading="uploading" @click="fileInput?.click()">
          <ElIcon><UIcon name="i-lucide-upload" class="h-4 w-4" /></ElIcon>
          <span>上传文件</span>
        </ElButton>
        <input ref="fileInput" type="file" multiple class="hidden" @change="upload" />
      </div>
      <div class="min-w-0 overflow-x-auto">
        <ElTable style="min-width: 820px" :data="list" class="admin-table" row-key="id">
          <ElTableColumn label="文件" min-width="300">
            <template #default="{ row }">
              <div class="flex items-center gap-3">
                <div
                  class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100"
                >
                  <img v-if="isImage(row)" :src="row.url" alt="" class="h-full w-full object-cover" />
                  <UIcon v-else :name="fileIcon(row)" class="h-4 w-4 text-slate-400" />
                </div>
                <div class="min-w-0">
                  <p class="truncate text-[13px] font-medium text-slate-700">{{ row.name }}</p>
                  <a
                    :href="row.url"
                    target="_blank"
                    class="block truncate text-[12px] text-slate-400 hover:text-blue-600"
                    >{{ row.url }}</a
                  >
                </div>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="类型" width="140">
            <template #default="{ row }">
              <span class="text-[12px] text-slate-500">{{ row.mime || '未知' }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="大小" width="110">
            <template #default="{ row }">
              <span class="text-[12.5px] text-slate-500">{{ formatSize(row.size) }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="createdAt" label="上传时间" width="170" />
          <ElTableColumn label="操作" width="170">
            <template #default="{ row }">
              <ElButton text size="small" class="text-blue-600!" @click="copyUrl(row)">复制链接</ElButton>
              <ElButton text size="small" class="text-red-500!" @click="remove(row)">删除</ElButton>
            </template>
          </ElTableColumn>
          <template #empty>
            <ElEmpty description="还没有上传文件" :image-size="80" />
          </template>
        </ElTable>
      </div>
    </div>
  </div>
</template>
