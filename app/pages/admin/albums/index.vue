<script setup lang="ts">
import type { Album } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '相册管理' });

const router = useRouter();
const { data, refresh } = await useFetch<Album[]>('/api/admin/albums');

const dialogVisible = ref(false);
const saving = ref(false);
const editingId = ref<number | null>(null);
const coverInput = ref<HTMLInputElement>();
const uploading = ref(false);
const form = reactive({ name: '', description: '', cover: '', sort: 0 });

function openCreate(): void {
  editingId.value = null;
  Object.assign(form, { name: '', description: '', cover: '', sort: 0 });
  dialogVisible.value = true;
}

function openEdit(album: Album): void {
  editingId.value = album.id;
  Object.assign(form, { name: album.name, description: album.description, cover: album.cover, sort: album.sort });
  dialogVisible.value = true;
}

async function uploadCover(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploading.value = true;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'album');
    const result = await $fetch<{ file: { url: string } }>('/api/admin/upload', { method: 'POST', body: payload });
    form.cover = result.file.url;
  } catch {
    ElMessage.error('上传失败');
  } finally {
    uploading.value = false;
    if (coverInput.value) coverInput.value.value = '';
  }
}

async function submit(): Promise<void> {
  if (!form.name.trim()) {
    ElMessage.warning('请填写相册名称');
    return;
  }

  saving.value = true;
  try {
    if (editingId.value) {
      await $fetch(`/api/admin/albums/${editingId.value}`, { method: 'PUT', body: form });
    } else {
      await $fetch('/api/admin/albums', { method: 'POST', body: form });
    }
    ElMessage.success('已保存');
    dialogVisible.value = false;
    void refresh();
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '保存失败');
  } finally {
    saving.value = false;
  }
}

async function remove(album: Album): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除相册「${album.name}」及其 ${album.photoCount} 张照片记录吗？`, '删除相册', {
      type: 'warning',
    });
  } catch {
    return;
  }

  try {
    await $fetch(`/api/admin/albums/${album.id}`, { method: 'DELETE' });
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
        <h1 class="text-[15px] font-semibold text-(--el-text-color-primary)">相册管理</h1>
        <p class="mt-1 text-[12.5px] text-(--el-text-color-placeholder)">共 {{ data?.length ?? 0 }} 个相册</p>
      </div>
      <ElButton type="primary" @click="openCreate">
        <ElIcon><UIcon name="i-lucide-plus" class="h-4 w-4" /></ElIcon>
        <span>新建相册</span>
      </ElButton>
    </div>

    <div v-if="data?.length" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <div v-for="album in data" :key="album.id" class="admin-card group overflow-hidden">
        <div class="relative h-36 bg-(--el-fill-color-light)">
          <img v-if="album.cover" :src="album.cover" alt="" class="h-full w-full object-cover" />
          <div
            class="absolute inset-0 flex items-center justify-center bg-slate-900/0 opacity-0 transition-all group-hover:bg-slate-900/40 group-hover:opacity-100"
          >
            <ElButton type="primary" size="small" @click="router.push(`/admin/albums/${album.id}`)">管理照片</ElButton>
          </div>
          <span class="absolute right-2 top-2 rounded-md bg-black/50 px-1.5 py-0.5 text-[11px] text-white"
            >{{ album.photoCount }} 张</span
          >
        </div>
        <div class="px-4 py-3">
          <p class="truncate text-[14px] font-medium text-(--el-text-color-primary)">{{ album.name }}</p>
          <p class="mt-1 line-clamp-1 text-[12px] text-(--el-text-color-placeholder)">
            {{ album.description || '暂无描述' }}
          </p>
          <div class="mt-2 flex items-center gap-1">
            <ElButton text size="small" class="text-blue-600!" @click="router.push(`/admin/albums/${album.id}`)"
              >照片</ElButton
            >
            <ElButton text size="small" class="text-(--el-text-color-secondary)!" @click="openEdit(album)"
              >编辑</ElButton
            >
            <ElButton text size="small" class="text-red-500!" @click="remove(album)">删除</ElButton>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="admin-card py-16">
      <ElEmpty description="还没有相册，创建一个开始记录吧" :image-size="88" />
    </div>

    <ElDialog v-model="dialogVisible" :title="editingId ? '编辑相册' : '新建相册'" width="480px" destroy-on-close>
      <ElForm label-width="76px">
        <ElFormItem label="名称" required>
          <ElInput v-model="form.name" placeholder="例如：城市碎片" maxlength="60" />
        </ElFormItem>
        <ElFormItem label="描述">
          <ElInput v-model="form.description" type="textarea" :rows="2" maxlength="200" show-word-limit />
        </ElFormItem>
        <ElFormItem label="封面">
          <div class="flex w-full items-center gap-3">
            <div class="h-16 w-24 overflow-hidden rounded-lg bg-(--el-fill-color-light)">
              <img v-if="form.cover" :src="form.cover" alt="" class="h-full w-full object-cover" />
            </div>
            <ElButton :loading="uploading" @click="coverInput?.click()">上传封面</ElButton>
            <ElButton v-if="form.cover" text class="text-red-500!" @click="form.cover = ''">移除</ElButton>
          </div>
          <input ref="coverInput" type="file" accept="image/*" class="hidden" @change="uploadCover" />
        </ElFormItem>
        <ElFormItem label="排序">
          <ElInputNumber v-model="form.sort" :min="0" :max="999" controls-position="right" class="w-32!" />
        </ElFormItem>
      </ElForm>

      <template #footer>
        <ElButton @click="dialogVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="submit">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>
