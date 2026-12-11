<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { createCategoryApi, deleteCategoryApi, updateCategoryApi, useAdminCategoriesApi } from '~/api';
import type { Category, CategoryNode } from '#shared/types/blog';

const { generating: aiGenerating, generate: aiGenerate } = useAiGenerate();

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '分类管理' });

const { data, refresh } = await useAdminCategoriesApi();

/** 顶部概览统计（扁平化整棵树计算） */
const allNodes = computed(() => {
  const walk = (nodes: CategoryNode[]): CategoryNode[] => nodes.flatMap((n) => [n, ...walk(n.children)]);
  return walk(data.value?.tree ?? []);
});
const rootCount = computed(() => data.value?.tree.length ?? 0);
const articleCount = computed(() => allNodes.value.reduce((sum, n) => sum + n.articleCount, 0));

const dialogVisible = ref(false);
const saving = ref(false);
const editingId = ref<number | null>(null);

const form = reactive({ name: '', slug: '', parentId: null as number | null, description: '', sort: 0 });

const parentOptions = computed(() => {
  const walk = (nodes: CategoryNode[], depth = 0): Array<{ id: number; label: string }> =>
    nodes.flatMap((node) => [
      { id: node.id, label: `${'　'.repeat(depth)}${node.name}` },
      ...walk(node.children, depth + 1),
    ]);
  return walk(data.value?.tree ?? []).filter((item) => item.id !== editingId.value);
});

/** AI：按分类名生成 slug */
function aiGenerateSlug(): void {
  if (!form.name.trim()) {
    ElMessage.warning('请先填写分类名称');
    return;
  }
  void aiGenerate({ type: 'slug', title: form.name, context: '博客分类的 URL 标识' }, (result) => {
    form.slug = result;
  });
}

function openCreate(parentId: number | null = null): void {
  editingId.value = null;
  Object.assign(form, { name: '', slug: '', parentId, description: '', sort: 0 });
  dialogVisible.value = true;
}

function openEdit(category: Category): void {
  editingId.value = category.id;
  Object.assign(form, {
    name: category.name,
    slug: category.slug,
    parentId: category.parentId,
    description: category.description,
    sort: category.sort,
  });
  dialogVisible.value = true;
}

async function submit(): Promise<void> {
  if (!form.name.trim()) {
    ElMessage.warning('请填写分类名称');
    return;
  }

  saving.value = true;
  try {
    if (editingId.value) {
      await updateCategoryApi(editingId.value, form);
    } else {
      await createCategoryApi(form);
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

async function remove(category: Category): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除分类「${category.name}」吗？`, '删除分类', { type: 'warning' });
  } catch {
    return;
  }

  try {
    const result = await deleteCategoryApi(category.id);
    ElMessage.success(result.detachedArticles ? `已删除，${result.detachedArticles} 篇文章变为未分类` : '已删除');
    void refresh();
  } catch (error: unknown) {
    const message = errorMessage(error);
    ElMessage.error(message || '删除失败');
  }
}
</script>

<template>
  <div>
    <!-- 概览统计 -->
    <div class="mb-4 grid gap-3 sm:grid-cols-3">
      <div class="admin-card px-5 py-4">
        <div class="flex items-start justify-between">
          <div>
            <p class="text-[12.5px] text-(--el-text-color-secondary)">一级分类</p>
            <p class="mt-2 text-[26px] font-semibold leading-none text-(--el-text-color-primary)">{{ rootCount }}</p>
          </div>
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-(--el-color-primary-light-9)">
            <UIcon name="i-lucide-folder-tree" class="h-4 w-4 text-(--el-color-primary)" />
          </span>
        </div>
        <p class="mt-3 text-[12px] text-(--el-text-color-placeholder)">顶层分类数量</p>
      </div>
      <div class="admin-card px-5 py-4">
        <div class="flex items-start justify-between">
          <div>
            <p class="text-[12.5px] text-(--el-text-color-secondary)">全部分类</p>
            <p class="mt-2 text-[26px] font-semibold leading-none text-(--el-text-color-primary)">
              {{ allNodes.length }}
            </p>
          </div>
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-(--el-color-primary-light-9)">
            <UIcon name="i-lucide-folders" class="h-4 w-4 text-(--el-color-primary)" />
          </span>
        </div>
        <p class="mt-3 text-[12px] text-(--el-text-color-placeholder)">含所有子分类</p>
      </div>
      <div class="admin-card px-5 py-4">
        <div class="flex items-start justify-between">
          <div>
            <p class="text-[12.5px] text-(--el-text-color-secondary)">归类文章</p>
            <p class="mt-2 text-[26px] font-semibold leading-none text-(--el-text-color-primary)">
              {{ articleCount }}
            </p>
          </div>
          <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-(--el-color-primary-light-9)">
            <UIcon name="i-lucide-file-text" class="h-4 w-4 text-(--el-color-primary)" />
          </span>
        </div>
        <p class="mt-3 text-[12px] text-(--el-text-color-placeholder)">已归入分类的文章</p>
      </div>
    </div>

    <!-- 分类层级列表 -->
    <div class="admin-card px-4 py-4">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-2">
          <span class="text-[15px] font-semibold text-(--el-text-color-primary)">分类管理</span>
          <span class="hidden text-[12px] text-(--el-text-color-placeholder) sm:inline"
            >支持多级分类，删除父级前需先清空子级</span
          >
        </div>
        <ElButton type="primary" @click="openCreate()">
          <ElIcon><UIcon name="i-lucide-plus" class="h-4 w-4" /></ElIcon>
          <span>新建分类</span>
        </ElButton>
      </div>

      <div v-if="data?.tree.length" class="space-y-3">
        <AdminCategoryNodeItem
          v-for="node in data.tree"
          :key="node.id"
          :node="node"
          @create-child="openCreate"
          @edit="openEdit"
          @remove="remove"
        />
      </div>
      <ElEmpty v-else description="还没有分类" :image-size="80" />

      <div class="mt-4 border-t border-(--el-border-color-lighter) pt-3 text-[12px] text-(--el-text-color-placeholder)">
        提示：分类层级建议不超过三层，前台导航按层级自动缩进展示。
      </div>
    </div>

    <AdminDialog
      v-model="dialogVisible"
      :title="editingId ? '编辑分类' : '新建分类'"
      width="480px"
      destroy-on-close
      confirm-text="保存"
      :confirm-loading="saving"
      @confirm="submit"
    >
      <ElForm label-width="76px" label-position="right">
        <ElFormItem label="名称" required>
          <ElInput v-model="form.name" placeholder="例如：技术" maxlength="60" />
        </ElFormItem>
        <ElFormItem label="slug">
          <div class="flex items-center gap-2">
            <ElInput v-model="form.slug" placeholder="留空则自动生成，如 frontend" class="flex-1" />
            <ElButton :loading="aiGenerating" :disabled="aiGenerating" @click="aiGenerateSlug">AI 生成</ElButton>
          </div>
        </ElFormItem>
        <ElFormItem label="父分类">
          <ElSelect v-model="form.parentId" placeholder="不选则为一级分类" clearable class="w-full!">
            <ElOption v-for="item in parentOptions" :key="item.id" :label="item.label" :value="item.id" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="描述">
          <ElInput v-model="form.description" type="textarea" :rows="3" maxlength="200" show-word-limit />
        </ElFormItem>
        <ElFormItem label="排序">
          <ElInputNumber v-model="form.sort" :min="0" :max="999" controls-position="right" class="w-32!" />
        </ElFormItem>
      </ElForm>
    </AdminDialog>
  </div>
</template>
