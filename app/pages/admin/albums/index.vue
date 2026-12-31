<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { createPhotoApi, deletePhotoApi, updatePhotoApi, uploadDirectApi, useAdminPhotosApi } from '~/api';
import type { Photo } from '#shared/types/blog';

const { data, refresh } = await useAdminPhotosApi();

/** 单相册模式：本页直接管理全部照片（上传/编辑/删除），不再有相册层级 */
definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '照片管理' });

/**  humane 文件大小 */
function formatSize(bytes = 0): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

const totalSize = computed(() => (data.value ?? []).reduce((sum, photo) => sum + (photo.size ?? 0), 0));

const fileInput = ref<HTMLInputElement>();
const uploadVisible = ref(false);
const uploading = ref(false);
const progress = ref({ done: 0, total: 0 });
const failedCount = ref(0);

/** 待上传清单：选图后先预览、编辑名称与描述，确认时才真正上传 */
interface PendingUpload {
  file: File;
  preview: string;
  name: string;
  description: string;
}
const pendingUploads = ref<PendingUpload[]>([]);

const progressPercent = computed(() =>
  progress.value.total ? Math.round((progress.value.done / progress.value.total) * 100) : 0,
);

function openUploadDialog(): void {
  uploadVisible.value = true;
}

function onFilesSelected(event: Event): void {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  if (fileInput.value) fileInput.value.value = '';
  if (!files.length) return;
  for (const file of files) {
    pendingUploads.value.push({
      file,
      preview: URL.createObjectURL(file),
      name: file.name.replace(/\.[^.]+$/, ''),
      description: '',
    });
  }
}

function removePending(index: number): void {
  const [item] = pendingUploads.value.splice(index, 1);
  if (item) URL.revokeObjectURL(item.preview);
}

function clearPending(): void {
  pendingUploads.value.forEach((item) => URL.revokeObjectURL(item.preview));
  pendingUploads.value = [];
}

function closeUploadDialog(): void {
  uploadVisible.value = false;
  clearPending();
}

async function confirmUpload(): Promise<void> {
  if (!pendingUploads.value.length || uploading.value) return;
  uploading.value = true;
  failedCount.value = 0;
  progress.value = { done: 0, total: pendingUploads.value.length };

  for (const item of pendingUploads.value) {
    try {
      const payload = new FormData();
      payload.append('file', item.file);
      payload.append('purpose', 'album');
      payload.append('mode', uploadMode.value);
      const uploaded = await uploadDirectApi(payload);
      await createPhotoApi({ url: uploaded.file.url, name: item.name, description: item.description });
    } catch (error: unknown) {
      failedCount.value += 1;
      console.warn('[albums] 单张上传失败：', errorMessage(error));
    }
    progress.value.done += 1;
  }

  const succeeded = progress.value.total - failedCount.value;
  if (failedCount.value) {
    ElMessage.warning(`上传完成：成功 ${succeeded} 张，失败 ${failedCount.value} 张`);
  } else {
    ElMessage.success(`已上传 ${succeeded} 张照片`);
  }
  void refresh();
  clearPending();
  uploading.value = false;
  uploadVisible.value = false;
}

/** 上传处理模式：默认有损 WebP / 无损 WebP / 原图原格式；选择记忆在 localStorage */
type AlbumUploadMode = 'default' | 'lossless' | 'original';
const UPLOAD_MODE_KEY = 'lyblog-album-upload-mode';
const savedMode = localStorage.getItem(UPLOAD_MODE_KEY);
const uploadMode = ref<AlbumUploadMode>(savedMode === 'lossless' || savedMode === 'original' ? savedMode : 'default');
watch(uploadMode, (value) => {
  try {
    localStorage.setItem(UPLOAD_MODE_KEY, value);
  } catch {
    /* 存储不可用时仅本次生效 */
  }
});

const UPLOAD_MODE_TIPS: Array<{ label: string; text: string }> = [
  { label: '默认', text: '转为有损 WebP（质量 82）减小体积，转换后更大则保留原图' },
  { label: '无损上传', text: '转为无损 WebP，不损失任何像素；体积可能大于原图' },
  { label: '原图上传', text: '完全保留原始文件，不做任何转换或压缩（GIF 动画 / SVG 原样保留）' },
];

/** 查看大图：点击卡片打开灯箱（支持缩放/拖拽/键盘切图） */
const lightboxIndex = ref(-1);
const lightboxImages = computed(() =>
  (data.value ?? []).map((photo) => ({ src: photo.url, alt: photo.name || photo.description || '相册照片' })),
);

const editVisible = ref(false);
const saving = ref(false);
const editing = reactive<{ id: number; name: string; description: string; sort: number }>({
  id: 0,
  name: '',
  description: '',
  sort: 0,
});

function openEdit(photo: Photo): void {
  Object.assign(editing, { id: photo.id, name: photo.name, description: photo.description, sort: photo.sort });
  editVisible.value = true;
}

async function saveEdit(): Promise<void> {
  saving.value = true;
  try {
    await updatePhotoApi(editing.id, { name: editing.name, description: editing.description, sort: editing.sort });
    ElMessage.success('已更新');
    editVisible.value = false;
    void refresh();
  } catch (error: unknown) {
    const message = errorMessage(error);
    ElMessage.error(message || '更新失败');
  } finally {
    saving.value = false;
  }
}

async function removePhoto(photo: Photo): Promise<void> {
  try {
    await ElMessageBox.confirm('确定删除这张照片吗？图片文件会保留在文件管理中。', '删除照片', { type: 'warning' });
  } catch {
    return;
  }
  try {
    await deletePhotoApi(photo.id);
    ElMessage.success('已删除');
    void refresh();
  } catch {
    ElMessage.error('删除失败');
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <h1 class="text-[15px] font-semibold text-(--el-text-color-primary)">照片管理</h1>
        <p class="mt-1 text-[12.5px] text-(--el-text-color-placeholder)">
          共 {{ data?.length ?? 0 }} 张照片 · 总占用 {{ formatSize(totalSize) }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <span v-if="uploading" class="text-[12.5px] text-(--el-text-color-secondary)">
          上传中 {{ progress.done }}/{{ progress.total }}
        </span>
        <div class="flex items-center gap-1.5">
          <ElRadioGroup v-model="uploadMode">
            <ElRadioButton value="default">默认</ElRadioButton>
            <ElRadioButton value="lossless">无损上传</ElRadioButton>
            <ElRadioButton value="original">原图上传</ElRadioButton>
          </ElRadioGroup>
          <ElTooltip placement="top" :show-after="100" width="340">
            <template #content>
              <div class="space-y-1.5">
                <p v-for="tip in UPLOAD_MODE_TIPS" :key="tip.label">
                  <b>{{ tip.label }}：</b>{{ tip.text }}
                </p>
                <p class="opacity-75">
                  GIF 动画与 SVG 在无损 / 原图模式下原样保留；默认模式下 GIF 不转、SVG 按封面用途才栅格化。
                </p>
              </div>
            </template>
            <UIcon
              name="i-lucide-circle-help"
              class="cursor-help text-[15px] text-(--el-text-color-placeholder) transition-colors hover:text-(--el-color-primary)"
            />
          </ElTooltip>
        </div>
        <ElButton type="primary" @click="openUploadDialog">
          <ElIcon><UIcon name="i-lucide-upload" class="h-4 w-4" /></ElIcon>
          <span>上传照片</span>
        </ElButton>
        <input ref="fileInput" type="file" accept="image/*" multiple class="hidden" @change="onFilesSelected" />
      </div>
    </div>

    <div v-if="data?.length" class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      <div v-for="(photo, index) in data" :key="photo.id" class="admin-card admin-photo-card group overflow-hidden">
        <div
          class="relative aspect-square cursor-zoom-in bg-(--el-fill-color-light)"
          title="点击查看大图"
          @click="lightboxIndex = index"
        >
          <img
            :src="thumbUrlWidth(photo.url, 640)"
            :alt="photo.name"
            loading="lazy"
            decoding="async"
            draggable="false"
            class="h-full w-full object-cover"
          />
          <!-- 悬浮遮罩只做 opacity 过渡（可合成层），避免整块图片区域反复重绘 -->
          <div
            class="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 bg-black/45 opacity-0 transition-opacity duration-150 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
          >
            <ElButton size="small" @click.stop="openEdit(photo)">编辑</ElButton>
            <ElButton type="danger" size="small" @click.stop="removePhoto(photo)">删除</ElButton>
          </div>
        </div>
        <div class="px-3 py-2">
          <p class="truncate text-[13px] text-(--el-text-color-primary)">{{ photo.name || '未命名' }}</p>
          <p v-if="photo.description" class="mt-0.5 line-clamp-1 text-[11.5px] text-(--el-text-color-placeholder)">
            {{ photo.description }}
          </p>
          <p class="mt-1 flex items-center gap-1 text-[11px] text-(--el-text-color-placeholder)">
            <UIcon name="i-lucide-hard-drive" class="h-3 w-3" />
            {{ formatSize(photo.size) }}
          </p>
        </div>
      </div>
    </div>

    <div v-else class="admin-card py-16">
      <ElEmpty description="还没有照片，上传几张开始记录吧" :image-size="88" />
    </div>

    <AdminDialog
      v-model="editVisible"
      title="编辑照片"
      width="480px"
      destroy-on-close
      confirm-text="保存"
      :confirm-loading="saving"
      @confirm="saveEdit"
    >
      <ElForm label-width="76px">
        <ElFormItem label="名称">
          <ElInput v-model="editing.name" placeholder="例如：海边的傍晚" maxlength="60" />
        </ElFormItem>
        <ElFormItem label="描述">
          <ElInput v-model="editing.description" type="textarea" :rows="2" maxlength="200" show-word-limit />
        </ElFormItem>
        <ElFormItem label="排序">
          <ElInputNumber v-model="editing.sort" :min="0" :max="999" controls-position="right" class="w-32!" />
        </ElFormItem>
      </ElForm>
    </AdminDialog>

    <!-- 上传弹窗：先选图预览并填写名称/描述，确认后才真正上传 -->
    <AdminDialog
      v-model="uploadVisible"
      title="上传照片"
      width="760px"
      scrollable
      :close-on-click-modal="!uploading"
      :close-on-press-escape="!uploading"
      :show-close="!uploading"
      @closed="closeUploadDialog"
    >
      <div class="space-y-4">
        <div class="flex items-center gap-3">
          <ElButton :disabled="uploading" @click="fileInput?.click()">
            <ElIcon><UIcon name="i-lucide-image-plus" class="h-4 w-4" /></ElIcon>
            选择图片
          </ElButton>
          <span class="text-[12px] text-(--el-text-color-placeholder)">
            已选 {{ pendingUploads.length }} 张，可填写名称与描述后统一上传
          </span>
        </div>

        <div
          v-if="!pendingUploads.length"
          class="rounded-lg border border-dashed border-(--el-border-color-light) py-10 text-center text-[13px] text-(--el-text-color-placeholder)"
        >
          还没有选择图片
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="(item, index) in pendingUploads"
            :key="item.preview"
            class="flex items-start gap-3 rounded-lg border border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/60 p-3"
          >
            <img :src="item.preview" :alt="item.name" class="size-20 shrink-0 rounded-md object-cover" />
            <div class="min-w-0 flex-1 space-y-2">
              <ElInput v-model="item.name" :disabled="uploading" maxlength="60" placeholder="照片名称" />
              <ElInput
                v-model="item.description"
                :disabled="uploading"
                type="textarea"
                :rows="2"
                maxlength="200"
                placeholder="描述（可选）"
              />
            </div>
            <ElButton text type="danger" :disabled="uploading" class="shrink-0!" @click="removePending(index)">
              移除
            </ElButton>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <ElProgress
              v-if="uploading"
              :percentage="progressPercent"
              :stroke-width="10"
              :format="() => `${progress.done}/${progress.total}`"
            />
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <ElButton :disabled="uploading" @click="uploadVisible = false">取消</ElButton>
            <ElButton type="primary" :loading="uploading" :disabled="!pendingUploads.length" @click="confirmUpload">
              开始上传
            </ElButton>
          </div>
        </div>
      </template>
    </AdminDialog>

    <PhotoLightbox v-model="lightboxIndex" :images="lightboxImages" />
  </div>
</template>

<style scoped>
/* 图片网格：离屏卡片跳过布局/绘制，长列表滚动时只处理视口附近几张 */
.admin-photo-card {
  content-visibility: auto;
  contain-intrinsic-size: auto 320px;
}
</style>
