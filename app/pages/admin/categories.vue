<script setup lang="ts">
import type { Category, CategoryNode } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '分类管理' });

const { data, refresh } = await useFetch<{ tree: CategoryNode[]; flat: Category[] }>('/api/admin/categories');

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
      await $fetch(`/api/admin/categories/${editingId.value}`, { method: 'PUT', body: form });
    } else {
      await $fetch('/api/admin/categories', { method: 'POST', body: form });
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

async function remove(category: Category): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除分类「${category.name}」吗？`, '删除分类', { type: 'warning' });
  } catch {
    return;
  }

  try {
    const result = await $fetch<{ detachedArticles: number }>(`/api/admin/categories/${category.id}`, {
      method: 'DELETE',
    });
    ElMessage.success(result.detachedArticles ? `已删除，${result.detachedArticles} 篇文章变为未分类` : '已删除');
    void refresh();
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '删除失败');
  }
}
</script>

<template>
  <div>
    <div class="admin-card">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-y-2 px-4 py-3">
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
      <div class="min-w-0 overflow-x-auto">
        <ElTable
          style="min-width: 760px"
          :data="data?.tree ?? []"
          row-key="id"
          default-expand-all
          :tree-props="{ children: 'children' }"
          class="admin-table"
        >
          <ElTableColumn prop="name" label="分类名称" min-width="180">
            <template #default="{ row }">
              <div class="flex items-center gap-2">
                <UIcon
                  :name="row.children?.length ? 'i-lucide-folder' : 'i-lucide-file'"
                  class="h-4 w-4 text-slate-400"
                />
                <span class="font-medium text-slate-700">{{ row.name }}</span>
              </div>
            </template>
          </ElTableColumn>
          <ElTableColumn prop="slug" label="slug" width="110" />
          <ElTableColumn prop="description" label="描述" min-width="160" show-overflow-tooltip />
          <ElTableColumn prop="articleCount" label="文章" width="72" />
          <ElTableColumn prop="sort" label="排序" width="64" />
          <ElTableColumn label="操作" width="186">
            <template #default="{ row }">
              <ElButton text size="small" class="text-blue-600!" @click="openCreate(row.id)">添加子级</ElButton>
              <ElButton text size="small" class="text-blue-600!" @click="openEdit(row)">编辑</ElButton>
              <ElButton text size="small" class="text-red-500!" @click="remove(row)">删除</ElButton>
            </template>
          </ElTableColumn>
          <template #empty>
            <ElEmpty description="还没有分类" :image-size="80" />
          </template>
        </ElTable>
      </div>

      <div class="border-t border-slate-100 px-4 py-2 text-[12px] text-slate-400">
        提示：分类层级建议不超过三层，前台导航按层级自动缩进展示。
      </div>
    </div>

    <ElDialog v-model="dialogVisible" :title="editingId ? '编辑分类' : '新建分类'" width="480px" destroy-on-close>
      <ElForm label-width="76px" label-position="right">
        <ElFormItem label="名称" required>
          <ElInput v-model="form.name" placeholder="例如：技术" maxlength="60" />
        </ElFormItem>
        <ElFormItem label="slug">
          <ElInput v-model="form.slug" placeholder="留空则自动生成，如 frontend" />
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

      <template #footer>
        <ElButton @click="dialogVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="submit">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>
