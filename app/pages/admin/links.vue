<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { createLinkApi, deleteLinkApi, updateLinkApi, uploadDirectApi, useAdminLinksApi } from '~/api';
import type { Link } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '友链管理' });

const { data, refresh } = await useAdminLinksApi();

const dialogVisible = ref(false);
const saving = ref(false);
const editingId = ref<number | null>(null);
const avatarInput = ref<HTMLInputElement>();
const uploading = ref(false);

const form = reactive({ name: '', url: '', avatar: '', description: '', email: '', sort: 0, visible: true });

function openCreate(): void {
  editingId.value = null;
  Object.assign(form, { name: '', url: '', avatar: '', description: '', email: '', sort: 0, visible: true });
  dialogVisible.value = true;
}

function openEdit(link: Link): void {
  editingId.value = link.id;
  Object.assign(form, { ...link });
  dialogVisible.value = true;
}

async function uploadAvatar(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploading.value = true;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'link');
    const result = await uploadDirectApi(payload);
    form.avatar = result.file.url;
  } catch {
    ElMessage.error('上传失败');
  } finally {
    uploading.value = false;
    if (avatarInput.value) avatarInput.value.value = '';
  }
}

async function submit(): Promise<void> {
  if (!form.name.trim() || !form.url.trim()) {
    ElMessage.warning('站点名称与链接为必填项');
    return;
  }

  saving.value = true;
  try {
    if (editingId.value) {
      await updateLinkApi(editingId.value, form);
    } else {
      await createLinkApi(form);
    }
    ElMessage.success('已保存');
    dialogVisible.value = false;
    void refresh();
  } catch (error: unknown) {
    const message = errorMessage(error);
    ElMessage.error(message || '保存失败');
  } finally {
    saving.value = false;
  }
}

/** 申请时间展示：便于人工判断「7 天内未回复视为放弃」——显示日期与距今天数 */
function formatAppliedAt(createdAt: string): string {
  if (!createdAt) return '-';
  const ms = new Date(createdAt.replace(' ', 'T')).getTime();
  if (Number.isNaN(ms)) return createdAt;
  const date = new Date(ms);
  const md = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  const ago = days <= 0 ? '今天' : days === 1 ? '昨天' : `${days} 天前`;
  return `${md} · ${ago}`;
}

async function toggleVisible(link: Link): Promise<void> {
  try {
    await updateLinkApi(link.id, { ...link, visible: !link.visible });
    void refresh();
  } catch {
    ElMessage.error('更新失败');
  }
}

async function remove(link: Link): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除友链「${link.name}」吗？`, '删除友链', { type: 'warning' });
  } catch {
    return;
  }

  try {
    await deleteLinkApi(link.id);
    ElMessage.success('已删除');
    void refresh();
  } catch {
    ElMessage.error('删除失败');
  }
}
</script>

<template>
  <div>
    <div class="admin-card">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-y-2 px-4 py-3">
        <div class="flex min-w-0 items-center gap-2">
          <span class="text-[15px] font-semibold text-(--el-text-color-primary)">友链管理</span>
          <span class="hidden text-[12px] text-(--el-text-color-placeholder) sm:inline"
            >审核通过（打开「显示」）后请主动发邮件联系，7 天内未回复视为放弃</span
          >
        </div>
        <ElButton type="primary" @click="openCreate">
          <ElIcon><UIcon name="i-lucide-plus" class="h-4 w-4" /></ElIcon>
          <span>新增友链</span>
        </ElButton>
      </div>
      <div class="min-w-0 overflow-x-auto">
        <ElTable style="min-width: 760px" :data="data ?? []" class="admin-table" row-key="id">
          <ElTableColumn label="站点" min-width="220">
            <template #default="{ row }">
              <div class="flex items-center gap-3">
                <img v-if="row.avatar" :src="row.avatar" alt="" class="h-9 w-9 rounded-lg object-cover" />
                <span
                  v-else
                  class="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-[13px] font-medium text-blue-600"
                >
                  {{ row.name.slice(0, 1) }}
                </span>
                <div class="min-w-0">
                  <p class="flex items-center gap-1.5 truncate text-[13.5px] font-medium text-slate-700">
                    {{ row.name }}
                    <span
                      v-if="!row.visible"
                      class="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-normal text-amber-600"
                      >待审核</span
                    >
                  </p>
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
          <ElTableColumn prop="description" label="描述" min-width="180" show-overflow-tooltip />
          <ElTableColumn label="联系邮箱" min-width="180">
            <template #default="{ row }">
              <a
                v-if="row.email"
                :href="`mailto:${row.email}`"
                class="block truncate text-[12px] text-slate-500 hover:text-blue-600"
                :title="row.email"
                >{{ row.email }}</a
              >
              <span v-else class="text-[12px] text-slate-400">-</span>
            </template>
          </ElTableColumn>
          <ElTableColumn label="申请时间" width="150">
            <template #default="{ row }">
              <span class="text-[12px] text-slate-500">{{ formatAppliedAt(row.createdAt) }}</span>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="sort" label="排序" width="80" />
          <ElTableColumn label="显示" width="90">
            <template #default="{ row }">
              <ElSwitch :model-value="row.visible" size="small" @change="toggleVisible(row as Link)" />
            </template>
          </ElTableColumn>
          <ElTableColumn label="操作" width="150">
            <template #default="{ row }">
              <ElButton text size="small" class="text-blue-600!" @click="openEdit(row as Link)">编辑</ElButton>
              <ElButton text size="small" class="text-red-500!" @click="remove(row as Link)">删除</ElButton>
            </template>
          </ElTableColumn>
          <template #empty>
            <ElEmpty description="还没有友链" :image-size="80" />
          </template>
        </ElTable>
      </div>
    </div>

    <AdminDialog
      v-model="dialogVisible"
      :title="editingId ? '编辑友链' : '新增友链'"
      width="500px"
      destroy-on-close
      confirm-text="保存"
      :confirm-loading="saving"
      @confirm="submit"
    >
      <ElForm label-width="76px">
        <ElFormItem label="名称" required>
          <ElInput v-model="form.name" placeholder="站点名称" maxlength="40" />
        </ElFormItem>
        <ElFormItem label="链接" required>
          <ElInput v-model="form.url" placeholder="https://example.com" maxlength="300" />
        </ElFormItem>
        <ElFormItem label="头像">
          <div class="flex w-full items-center gap-3">
            <img v-if="form.avatar" :src="form.avatar" alt="" class="h-12 w-12 rounded-lg object-cover" />
            <ElButton :loading="uploading" @click="avatarInput?.click()">上传图片</ElButton>
            <ElButton v-if="form.avatar" text class="text-red-500!" @click="form.avatar = ''">移除</ElButton>
          </div>
          <input ref="avatarInput" type="file" accept="image/*" class="hidden" @change="uploadAvatar" />
          <ElInput
            v-model="form.avatar"
            size="small"
            placeholder="也可直接填写图标 URL，例如 https://example.com/favicon.png"
            class="mt-3!"
          />
        </ElFormItem>
        <ElFormItem label="描述">
          <ElInput v-model="form.description" type="textarea" :rows="2" maxlength="120" show-word-limit />
        </ElFormItem>
        <ElFormItem label="联系邮箱">
          <ElInput v-model="form.email" placeholder="审核通过后用于发邮件联系" maxlength="120" />
        </ElFormItem>
        <ElFormItem label="排序">
          <ElInputNumber v-model="form.sort" :min="0" :max="999" controls-position="right" class="w-32!" />
        </ElFormItem>
        <ElFormItem label="显示">
          <ElSwitch v-model="form.visible" />
        </ElFormItem>
      </ElForm>
    </AdminDialog>
  </div>
</template>
