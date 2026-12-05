<script setup lang="ts">
import type { Album, Photo } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '相册照片', group: '相册管理' });

const route = useRoute();
const router = useRouter();
const albumId = computed(() => Number(route.params.id));

const { data: albums, refresh: refreshAlbums } = await useFetch<Album[]>('/api/admin/albums');
const { data: photos, refresh } = await useFetch<Photo[]>(() => `/api/admin/photos?albumId=${albumId.value}`, {
  key: 'admin-photos',
});

const album = computed(() => (albums.value ?? []).find((item) => item.id === albumId.value));

const fileInput = ref<HTMLInputElement>();
const uploading = ref(false);
const progress = ref({ done: 0, total: 0 });

const editVisible = ref(false);
const editing = reactive<{ id: number; name: string; description: string; sort: number }>({
  id: 0,
  name: '',
  description: '',
  sort: 0,
});

async function uploadFiles(event: Event): Promise<void> {
  const files = Array.from((event.target as HTMLInputElement).files ?? []);
  if (!files.length) return;

  uploading.value = true;
  progress.value = { done: 0, total: files.length };

  try {
    for (const file of files) {
      const payload = new FormData();
      payload.append('file', file);
      payload.append('purpose', 'album');
      const uploaded = await $fetch<{ file: { url: string } }>('/api/admin/upload', { method: 'POST', body: payload });
      await $fetch('/api/admin/photos', {
        method: 'POST',
        body: { albumId: albumId.value, url: uploaded.file.url, name: file.name.replace(/\.[^.]+$/, '') },
      });
      progress.value.done += 1;
    }
    ElMessage.success(`已上传 ${files.length} 张照片`);
    void refresh();
    void refreshAlbums();
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '上传失败');
  } finally {
    uploading.value = false;
    progress.value = { done: 0, total: 0 };
    if (fileInput.value) fileInput.value.value = '';
  }
}

function openEdit(photo: Photo): void {
  Object.assign(editing, { id: photo.id, name: photo.name, description: photo.description, sort: photo.sort });
  editVisible.value = true;
}

async function saveEdit(): Promise<void> {
  try {
    await $fetch(`/api/admin/photos/${editing.id}`, {
      method: 'PUT',
      body: { name: editing.name, description: editing.description, sort: editing.sort },
    });
    ElMessage.success('已更新');
    editVisible.value = false;
    void refresh();
  } catch {
    ElMessage.error('更新失败');
  }
}

async function removePhoto(photo: Photo): Promise<void> {
  try {
    await ElMessageBox.confirm('确定删除这张照片吗？', '删除照片', { type: 'warning' });
  } catch {
    return;
  }

  try {
    await $fetch(`/api/admin/photos/${photo.id}`, { method: 'DELETE' });
    ElMessage.success('已删除');
    void refresh();
    void refreshAlbums();
  } catch {
    ElMessage.error('删除失败');
  }
}

async function setCover(photo: Photo): Promise<void> {
  if (!album.value) return;
  try {
    await $fetch(`/api/admin/albums/${albumId.value}`, {
      method: 'PUT',
      body: { ...album.value, cover: photo.url },
    });
    ElMessage.success('已设为封面');
    void refreshAlbums();
  } catch {
    ElMessage.error('设置失败');
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div class="flex items-center gap-3">
        <ElButton text @click="router.push('/admin/albums')">
          <ElIcon><UIcon name="i-lucide-arrow-left" class="h-4 w-4" /></ElIcon>
        </ElButton>
        <div>
          <h1 class="text-[15px] font-semibold text-(--el-text-color-primary)">{{ album?.name || '相册' }}</h1>
          <p class="mt-0.5 text-[12.5px] text-(--el-text-color-placeholder)">
            {{ album?.description || '相册照片管理' }} · {{ photos?.length ?? 0 }} 张
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <ElButton type="primary" :loading="uploading" @click="fileInput?.click()">
          <ElIcon><UIcon name="i-lucide-upload" class="h-4 w-4" /></ElIcon>
          <span>{{ uploading ? `上传中 ${progress.done}/${progress.total}` : '上传照片' }}</span>
        </ElButton>
        <input ref="fileInput" type="file" accept="image/*" multiple class="hidden" @change="uploadFiles" />
      </div>
    </div>

    <div v-if="photos?.length" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      <div
        v-for="photo in photos"
        :key="photo.id"
        class="group relative overflow-hidden rounded-xl border border-(--el-border-color-light) bg-white"
      >
        <img :src="photo.url" :alt="photo.name" class="h-40 w-full object-cover" />
        <div
          class="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-900/0 opacity-0 transition-all group-hover:bg-slate-900/50 group-hover:opacity-100"
        >
          <div class="flex gap-1">
            <ElButton size="small" @click="setCover(photo)">设封面</ElButton>
            <ElButton size="small" @click="openEdit(photo)">编辑</ElButton>
          </div>
          <ElButton size="small" type="danger" @click="removePhoto(photo)">删除</ElButton>
        </div>
        <p class="truncate px-2 py-1.5 text-[12px] text-(--el-text-color-secondary)">{{ photo.name || '未命名' }}</p>
      </div>
    </div>

    <div v-else class="admin-card py-16">
      <ElEmpty description="相册还没有照片，点击右上角上传" :image-size="88" />
    </div>

    <ElDialog v-model="editVisible" title="编辑照片信息" width="440px">
      <ElForm label-width="70px">
        <ElFormItem label="名称">
          <ElInput v-model="editing.name" maxlength="60" />
        </ElFormItem>
        <ElFormItem label="描述">
          <ElInput v-model="editing.description" type="textarea" :rows="2" maxlength="120" />
        </ElFormItem>
        <ElFormItem label="排序">
          <ElInputNumber v-model="editing.sort" :min="0" :max="999" controls-position="right" class="w-32!" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="editVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveEdit">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>
