<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { autoColorTagsApi, createTagApi, deleteTagApi, updateTagApi, useAdminTagsApi } from '~/api';
import { autoTagColor, TAG_PALETTE } from '#shared/utils/tagColor';
import type { Tag } from '#shared/types/blog';

const { generating: aiGenerating, generate: aiGenerate } = useAiGenerate();

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '标签管理' });

const { data, refresh } = await useAdminTagsApi();

const dialogVisible = ref(false);
const saving = ref(false);
const autoColoring = ref(false);
const editingId = ref<number | null>(null);
const form = reactive({ name: '', slug: '', color: '#2f7cf6' });
const colorTouched = ref(false);

const presets = TAG_PALETTE;

const total = computed(() => (data.value ?? []).reduce((sum, tag) => sum + tag.articleCount, 0));
/** 还有多少标签是「默认」未配色的 */
const defaultColorCount = computed(() => (data.value ?? []).filter((tag) => !tag.color).length);

/** 新建/改名时，若用户未手动选过颜色，按名称自动预填一个稳定色 */
watch(
  () => form.name,
  (name) => {
    if (!editingId.value && !colorTouched.value) form.color = autoTagColor(name);
  },
);

/** 一键给所有默认标签自动配色 */
async function autoColor(): Promise<void> {
  if (autoColoring.value) return;
  autoColoring.value = true;
  try {
    const result = await autoColorTagsApi();
    if (result.updated) {
      ElMessage.success(`已为 ${result.updated} 个标签自动配色`);
      void refresh();
    } else {
      ElMessage.info('所有标签都已设置颜色');
    }
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '自动配色失败');
  } finally {
    autoColoring.value = false;
  }
}

/** AI：按标签名生成 slug */
function aiGenerateSlug(): void {
  if (!form.name.trim()) {
    ElMessage.warning('请先填写标签名称');
    return;
  }
  void aiGenerate({ type: 'slug', title: form.name, context: '博客标签的 URL 标识' }, (result) => {
    form.slug = result;
  });
}

function openCreate(): void {
  editingId.value = null;
  colorTouched.value = false;
  Object.assign(form, { name: '', slug: '', color: '#2f7cf6' });
  dialogVisible.value = true;
}

function openEdit(tag: Tag): void {
  editingId.value = tag.id;
  colorTouched.value = Boolean(tag.color);
  Object.assign(form, { name: tag.name, slug: tag.slug, color: tag.color || autoTagColor(tag.name) });
  dialogVisible.value = true;
}

async function submit(): Promise<void> {
  if (!form.name.trim()) {
    ElMessage.warning('请填写标签名称');
    return;
  }

  saving.value = true;
  try {
    if (editingId.value) {
      await updateTagApi(editingId.value, form);
    } else {
      await createTagApi(form);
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

async function remove(tag: Tag): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除标签「${tag.name}」吗？关联文章不会被删除。`, '删除标签', { type: 'warning' });
  } catch {
    return;
  }

  try {
    await deleteTagApi(tag.id);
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
          <span class="text-[15px] font-semibold text-(--el-text-color-primary)">标签管理</span>
          <span class="text-[12px] text-(--el-text-color-placeholder)"
            >{{ data?.length ?? 0 }} 个标签，共关联 {{ total }} 次</span
          >
        </div>
        <div class="flex items-center gap-2">
          <ElButton v-if="defaultColorCount" :loading="autoColoring" @click="autoColor">
            <ElIcon><UIcon name="i-lucide-palette" class="h-4 w-4" /></ElIcon>
            <span>自动配色{{ defaultColorCount ? `（${defaultColorCount}）` : '' }}</span>
          </ElButton>
          <ElButton type="primary" @click="openCreate">
            <ElIcon><UIcon name="i-lucide-plus" class="h-4 w-4" /></ElIcon>
            <span>新建标签</span>
          </ElButton>
        </div>
      </div>
      <div class="min-w-0 overflow-x-auto">
        <ElTable style="min-width: 600px" :data="data ?? []" class="admin-table" row-key="id">
          <ElTableColumn label="标签" min-width="180">
            <template #default="{ row }">
              <span
                class="inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-[12.5px]"
                :style="{ background: `${row.color || '#2f7cf6'}14`, color: row.color || '#2f7cf6' }"
              >
                <span class="h-1.5 w-1.5 rounded-full" :style="{ background: row.color || '#2f7cf6' }" />
                {{ row.name }}
              </span>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="slug" label="slug" min-width="140" />
          <ElTableColumn label="颜色" width="140">
            <template #default="{ row }">
              <span class="inline-flex items-center gap-1.5 text-[12px] text-slate-500">
                <span class="h-3 w-3 rounded-full" :style="{ background: row.color || '#2f7cf6' }" />
                {{ row.color || '默认' }}
              </span>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="articleCount" label="文章数" width="100" sortable />
          <ElTableColumn label="操作" width="150">
            <template #default="{ row }">
              <ElButton text size="small" class="text-blue-600!" @click="openEdit(row as Tag)">编辑</ElButton>
              <ElButton text size="small" class="text-red-500!" @click="remove(row as Tag)">删除</ElButton>
            </template>
          </ElTableColumn>
          <template #empty>
            <ElEmpty description="还没有标签" :image-size="80" />
          </template>
        </ElTable>
      </div>
    </div>

    <AdminDialog
      v-model="dialogVisible"
      :title="editingId ? '编辑标签' : '新建标签'"
      width="440px"
      destroy-on-close
      confirm-text="保存"
      :confirm-loading="saving"
      @confirm="submit"
    >
      <ElForm label-width="70px">
        <ElFormItem label="名称" required>
          <ElInput v-model="form.name" placeholder="例如：Nuxt" maxlength="40" />
        </ElFormItem>
        <ElFormItem label="slug">
          <div class="flex items-center gap-2">
            <ElInput v-model="form.slug" placeholder="留空自动生成" class="flex-1" />
            <ElButton :loading="aiGenerating" :disabled="aiGenerating" @click="aiGenerateSlug">AI 生成</ElButton>
          </div>
        </ElFormItem>
        <ElFormItem label="颜色">
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-for="color in presets"
              :key="color"
              type="button"
              class="h-6 w-6 rounded-full ring-2 ring-offset-1 transition-transform hover:scale-110"
              :style="{ background: color }"
              :class="form.color === color ? 'ring-slate-400' : 'ring-transparent'"
              @click="((form.color = color), (colorTouched = true))"
            />
            <ElColorPicker v-model="form.color" size="small" @change="colorTouched = true" />
          </div>
        </ElFormItem>
      </ElForm>
    </AdminDialog>
  </div>
</template>
