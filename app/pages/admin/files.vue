<script setup lang="ts">
import { deleteFileApi, useFilesApi } from '~/api';
import type { StoredFile } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '文件管理' });

const { width } = useWindowSize();
const isMobile = computed(() => width.value < 768);

const activeTab = ref<'all' | 'image' | 'upload'>('all');
const keyword = ref('');
const filterType = ref('');
const filterPurpose = ref('');
const filterSort = ref('newest');
const page = ref(1);
const pageSize = 50;

const { data, refresh, pending } = await useFilesApi({
  q: keyword,
  type: filterType,
  purpose: filterPurpose,
  sort: filterSort,
  page,
  pageSize,
});
const loading = computed(() => pending.value);

const list = computed(() => data.value?.files ?? []);
const total = computed(() => data.value?.total ?? 0);
const totalSize = computed(() => (list.value.length ? list.value.reduce((sum, file) => sum + file.size, 0) : 0));

/** 选中（批量删除） */
const selected = ref<StoredFile[]>([]);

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
  if (file.mime.includes('zip') || file.mime.includes('7z') || file.mime.includes('rar'))
    return 'i-lucide-file-archive';
  if (file.mime.startsWith('video/')) return 'i-lucide-file-video';
  if (file.mime.startsWith('audio/')) return 'i-lucide-file-audio';
  return 'i-lucide-file';
}

/** 是否可在线预览：图片（走 viewer）、PDF、视频、音频、纯文本 */
function isPreviewable(file: StoredFile): boolean {
  const mime = file.mime.toLowerCase();
  return (
    mime.startsWith('image/') ||
    mime.startsWith('video/') ||
    mime.startsWith('audio/') ||
    mime.includes('pdf') ||
    mime.startsWith('text/') ||
    mime.includes('json') ||
    mime.includes('javascript') ||
    mime.includes('csv')
  );
}

/** 在线预览：图片走 ElImage viewer（点击缩略图），其余新窗口打开 */
function previewFile(file: StoredFile): void {
  // 图片：触发缩略图的 ElImage viewer（点缩略图也可直接打开）
  if (isImage(file)) {
    const image = document.querySelector<HTMLElement>(`[data-preview-id="${file.id}"]`);
    image?.click();
    return;
  }
  // PDF/视频/音频/文本：新窗口内联打开
  window.open(file.url, '_blank', 'noopener,noreferrer');
}

/** 下载：本站文件用 download 属性强制下载（浏览器不会因 MIME 内联而打开） */
function downloadFile(file: StoredFile): void {
  const a = document.createElement('a');
  a.href = file.url;
  a.download = displayName(file);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function displayName(file: StoredFile): string {
  return file.originalName || file.name;
}

async function copyUrl(file: StoredFile): Promise<void> {
  try {
    await navigator.clipboard.writeText(`${location.origin}${file.url}`);
    ElMessage.success('链接已复制');
  } catch {
    ElMessage.warning('浏览器拒绝了剪贴板访问，请手动复制');
  }
}

async function remove(file: StoredFile): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除「${displayName(file)}」吗？文件与引用链接都会失效。`, '删除文件', {
      type: 'warning',
    });
  } catch {
    return;
  }

  try {
    await deleteFileApi(file.id);
    ElMessage.success('已删除');
    selected.value = selected.value.filter((item) => item.id !== file.id);
    void refresh();
  } catch {
    ElMessage.error('删除失败');
  }
}

async function removeSelected(): Promise<void> {
  if (!selected.value.length) return;
  try {
    await ElMessageBox.confirm(`确定删除选中的 ${selected.value.length} 个文件吗？`, '批量删除', { type: 'warning' });
  } catch {
    return;
  }

  try {
    await Promise.all(selected.value.map((file) => deleteFileApi(file.id)));
    ElMessage.success(`已删除 ${selected.value.length} 个文件`);
    selected.value = [];
    void refresh();
  } catch {
    ElMessage.error('部分文件删除失败，请刷新后重试');
    void refresh();
  }
}

/** 切 tab 时同步后端类型筛选，保证分页/统计都是全库真实数据 */
watch(activeTab, (tab) => {
  if (tab !== 'upload') {
    filterType.value = tab === 'image' ? 'image' : '';
    page.value = 1;
    void refresh();
  }
});

/** 图片 tab 下 imageList 与后端筛选结果一致；保留 computed 兼容原用法 */
const imageList = computed(() =>
  filterType.value === 'image' ? list.value : list.value.filter((file) => isImage(file)),
);

function search(): void {
  page.value = 1;
  selected.value = [];
  void refresh();
}

function onPageChange(next: number): void {
  page.value = next;
  selected.value = [];
  void refresh();
}

/* ==================== 上传 ==================== */

const { tasks, uploadAll, removeTask, clearFinished } = useChunkUpload();
const dragOver = ref(false);
const fileInput = ref<HTMLInputElement>();

async function pickFiles(event: Event): Promise<void> {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  await runUpload(files);
  if (fileInput.value) fileInput.value.value = '';
}

async function runUpload(files: File[]): Promise<void> {
  if (!files.length) return;
  const uploaded = await uploadAll(files, 'file');
  if (uploaded.length) {
    ElMessage.success(
      `上传完成：成功 ${uploaded.length} 个${uploaded.some((f) => f.duplicated) ? '（含秒传去重）' : ''}`,
    );
    void refresh();
  }
  const failed = tasks.value.filter((task) => task.phase === 'error');
  if (failed.length) ElMessage.error(`${failed.length} 个文件上传失败，可在列表中重试`);
}

function onDrop(event: DragEvent): void {
  dragOver.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []);
  void runUpload(files);
}

const successCount = computed(() => tasks.value.filter((task) => task.phase === 'success').length);
const instantCount = computed(() => tasks.value.filter((task) => task.phase === 'success' && task.instant).length);

/** 失败任务重试 */
async function retry(task: { file: File }): Promise<void> {
  const uploaded = await uploadAll([task.file], 'file');
  if (uploaded.length) void refresh();
}
</script>

<template>
  <div class="space-y-3">
    <!-- tab 切换：全部文件 / 图片文件 / 上传 -->
    <div class="admin-card px-3 py-2 sm:px-4">
      <ElTabs v-model="activeTab" class="admin-tabs">
        <ElTabPane label="全部文件" name="all" />
        <ElTabPane label="图片文件" name="image" />
        <ElTabPane label="上传文件" name="upload" />
      </ElTabs>
    </div>

    <!-- 筛选 + 统计 -->
    <div v-if="activeTab !== 'upload'" class="admin-card px-3 py-2.5 sm:px-4">
      <ElForm :inline="!isMobile" :label-position="isMobile ? 'top' : 'right'" class="admin-filter" @submit.prevent>
        <ElFormItem label="文件名" class="mb-0!">
          <ElInput
            v-model="keyword"
            placeholder="按原文件名 / 内容哈希搜索"
            clearable
            @keyup.enter="search"
            @clear="search"
          >
            <template #prefix>
              <ElIcon><UIcon name="i-lucide-search" class="h-4 w-4" /></ElIcon>
            </template>
          </ElInput>
        </ElFormItem>
        <ElFormItem label="类型" class="mb-0!">
          <ElSelect v-model="filterType" placeholder="全部类型" clearable class="w-32!" @change="search">
            <ElOption label="图片" value="image" />
            <ElOption label="视频" value="video" />
            <ElOption label="音频" value="audio" />
            <ElOption label="PDF" value="pdf" />
            <ElOption label="压缩包" value="archive" />
            <ElOption label="其他" value="other" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="用途" class="mb-0!">
          <ElSelect v-model="filterPurpose" placeholder="全部用途" clearable class="w-32!" @change="search">
            <ElOption label="头像" value="avatar" />
            <ElOption label="封面" value="cover" />
            <ElOption label="正文" value="content" />
            <ElOption label="相册" value="album" />
            <ElOption label="站点" value="site" />
            <ElOption label="友链" value="link" />
            <ElOption label="通用" value="file" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="排序" class="mb-0!">
          <ElSelect v-model="filterSort" class="w-32!" @change="search">
            <ElOption label="最新上传" value="newest" />
            <ElOption label="最早上传" value="oldest" />
            <ElOption label="文件最大" value="largest" />
            <ElOption label="文件最小" value="smallest" />
            <ElOption label="文件名" value="name" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem class="mb-0!">
          <ElButton type="primary" class="w-full sm:w-auto" @click="search">查询</ElButton>
        </ElFormItem>
      </ElForm>
    </div>

    <!-- 文件表格 -->
    <div v-if="activeTab !== 'upload'" class="admin-card flex min-w-0 flex-col">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-y-2 px-4 py-3">
        <div class="flex min-w-0 items-center gap-2">
          <span class="text-[15px] font-semibold text-(--el-text-color-primary)">
            {{ activeTab === 'image' ? '图片文件' : '全部文件' }}
          </span>
          <span class="text-[12px] text-(--el-text-color-placeholder)">
            当前 {{ activeTab === 'image' ? imageList.length : list.length }} 个（全库 {{ total }} 个）· 合计
            {{ formatSize(totalSize) }}
          </span>
        </div>
        <div class="flex items-center gap-2">
          <ElButton v-if="selected.length" type="danger" plain @click="removeSelected">
            <ElIcon><UIcon name="i-lucide-trash-2" class="h-4 w-4" /></ElIcon>
            <span>删除选中（{{ selected.length }}）</span>
          </ElButton>
          <ElButton type="primary" @click="activeTab = 'upload'">
            <ElIcon><UIcon name="i-lucide-upload" class="h-4 w-4" /></ElIcon>
            <span>上传文件</span>
          </ElButton>
        </div>
      </div>
      <div class="min-w-0 overflow-x-auto">
        <ElTable
          style="min-width: 900px"
          :data="activeTab === 'image' ? imageList : list"
          :loading="loading"
          class="admin-table"
          row-key="id"
          @selection-change="(rows: StoredFile[]) => (selected = rows)"
        >
          <ElTableColumn type="selection" width="44" />
          <ElTableColumn label="文件" min-width="260">
            <template #default="{ row }">
              <div class="flex items-center gap-3">
                <div
                  class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100"
                >
                  <ElImage
                    v-if="isImage(row as StoredFile)"
                    :src="row.url"
                    :preview-src-list="[row.url]"
                    preview-teleported
                    fit="cover"
                    :data-preview-id="row.id"
                    class="h-full w-full cursor-zoom-in"
                  />
                  <UIcon v-else :name="fileIcon(row as StoredFile)" class="h-4 w-4 text-slate-400" />
                </div>
                <div class="min-w-0">
                  <p class="truncate text-[13px] font-medium text-slate-700">
                    {{ displayName(row as StoredFile) }}
                  </p>
                  <a
                    :href="row.url"
                    target="_blank"
                    class="block truncate text-[12px] text-slate-400 hover:text-blue-600"
                  >
                    {{ row.url }}
                  </a>
                </div>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn label="内容哈希（MD5/SHA-1）" min-width="200">
            <template #default="{ row }">
              <span class="block truncate font-mono text-[11.5px] text-slate-400">{{ row.hash || '-' }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="类型" width="150">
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
          <ElTableColumn label="操作" width="240">
            <template #default="{ row }">
              <ElButton
                v-if="isPreviewable(row as StoredFile)"
                text
                size="small"
                class="text-blue-600!"
                @click="previewFile(row as StoredFile)"
              >
                预览
              </ElButton>
              <ElButton text size="small" class="text-blue-600!" @click="downloadFile(row as StoredFile)"
                >下载</ElButton
              >
              <ElButton text size="small" class="text-blue-600!" @click="copyUrl(row as StoredFile)">复制链接</ElButton>
              <ElButton text size="small" class="text-red-500!" @click="remove(row as StoredFile)">删除</ElButton>
            </template>
          </ElTableColumn>
          <template #empty>
            <ElEmpty :description="keyword ? '没有匹配的文件' : '还没有上传文件'" :image-size="80" />
          </template>
        </ElTable>
      </div>
      <!-- 分页 -->
      <div v-if="total > pageSize" class="flex items-center justify-between px-4 py-3">
        <span class="text-[12px] text-(--el-text-color-placeholder)">共 {{ total }} 个文件</span>
        <AdminPagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="prev, pager, next"
          @current-change="onPageChange"
        />
      </div>
    </div>

    <!-- 上传 -->
    <div v-else class="admin-card min-w-0 p-4">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <span class="text-[15px] font-semibold text-(--el-text-color-primary)">上传文件</span>
          <span v-if="tasks.length" class="text-[12px] text-(--el-text-color-placeholder)">
            已完成 {{ successCount }} 个{{ instantCount ? `（其中 ${instantCount} 个秒传去重）` : '' }}
          </span>
        </div>
        <ElButton v-if="tasks.length" text @click="clearFinished">清除已完成记录</ElButton>
      </div>

      <!-- 操作说明 -->
      <p class="mb-3 text-[12px] leading-relaxed text-(--el-text-color-placeholder)">
        不限大小、不限格式：小于 5MB 单文件直传；大文件自动分片（5MB/片）上传，支持断点续传。
        相同内容自动秒传去重（内容哈希寻址）。可脚本化类型（SVG/HTML/XML）下载时自动挂沙箱防护。
      </p>

      <!-- 拖拽上传区 -->
      <div
        class="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-10 transition-colors"
        :class="dragOver ? 'border-(--el-color-primary) bg-blue-50/60' : 'border-slate-200'"
        @dragover.prevent="dragOver = true"
        @dragleave.prevent="dragOver = false"
        @drop.prevent="onDrop"
        @click="fileInput?.click()"
      >
        <UIcon name="i-lucide-upload-cloud" class="h-9 w-9 text-slate-300" />
        <p class="text-[13px] text-slate-500">点击选择文件，或拖拽文件到此处（可多选，不限大小与格式）</p>
        <input ref="fileInput" type="file" multiple class="hidden" @change="pickFiles" />
      </div>

      <!-- 上传任务列表 -->
      <div v-if="tasks.length" class="mt-4 space-y-2">
        <div
          v-for="task in tasks"
          :key="task.id"
          class="flex flex-wrap items-center gap-3 rounded-lg border border-slate-100 px-3 py-2.5"
        >
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
            <UIcon
              :name="
                task.phase === 'success'
                  ? task.instant
                    ? 'i-lucide-zap'
                    : 'i-lucide-check-circle-2'
                  : task.phase === 'error'
                    ? 'i-lucide-x-circle'
                    : 'i-lucide-file'
              "
              class="h-4 w-4"
              :class="
                task.phase === 'success'
                  ? 'text-emerald-500'
                  : task.phase === 'error'
                    ? 'text-red-500'
                    : 'text-slate-400'
              "
            />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <p class="truncate text-[13px] font-medium text-slate-700" :title="task.name">{{ task.name }}</p>
              <span class="shrink-0 text-[11.5px] text-slate-400">{{ formatSize(task.size) }}</span>
              <ElTag v-if="task.phase === 'success' && task.instant" size="small" type="success" effect="plain"
                >秒传</ElTag
              >
              <ElTag v-else-if="task.phase === 'success'" size="small" type="success">已上传</ElTag>
              <ElTag v-else-if="task.phase === 'error'" size="small" type="danger">失败</ElTag>
            </div>
            <ElProgress
              v-if="task.phase !== 'success' && task.phase !== 'error'"
              :percentage="task.progress"
              :stroke-width="6"
              :duration="0.2"
              class="mt-1"
            />
            <p
              v-else
              class="mt-0.5 text-[11.5px]"
              :class="task.phase === 'error' ? 'text-red-500' : 'text-emerald-600'"
            >
              {{ task.phase === 'error' ? task.error : task.message }}
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <ElButton v-if="task.result" text size="small" class="text-blue-600!" @click="copyUrl(task.result)">
              复制链接
            </ElButton>
            <ElButton v-if="task.phase === 'error'" text size="small" class="text-blue-600!" @click="retry(task)">
              重试
            </ElButton>
            <ElButton text size="small" @click="removeTask(task.id)">移除</ElButton>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
