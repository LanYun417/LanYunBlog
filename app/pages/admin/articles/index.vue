<script setup lang="ts">
import {
  batchDeleteArticlesApi,
  clearArticlesApi,
  deleteArticleApi,
  useAdminArticlesApi,
  useAdminCategoriesApi,
} from '~/api';
import { errorMessage } from '~/utils/error';
import type { ArticleSummary } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '文章管理' });

const router = useRouter();
const { width } = useWindowSize();
const isMobile = computed(() => width.value < 768);

const keyword = ref('');
const status = ref('');
const categoryId = ref<number | ''>('');
const page = ref(1);
const pageSize = ref(10);

const query = computed(() => ({
  page: page.value,
  pageSize: pageSize.value,
  q: keyword.value || undefined,
  status: status.value || undefined,
  categoryId: categoryId.value || undefined,
}));

const { data, pending, refresh } = await useAdminArticlesApi(query);
const { data: categoryData } = await useAdminCategoriesApi();

const list = computed(() => data.value?.items ?? []);
const total = computed(() => data.value?.total ?? 0);
const selected = ref<ArticleSummary[]>([]);
const deleting = ref(false);

/** 删除后当前页若空了且不是第一页，退回上一页 */
async function afterDeleted(): Promise<void> {
  selected.value = [];
  await refresh();
  if (page.value > 1 && list.value.length === 0) {
    page.value -= 1;
    await refresh();
  }
}

function successMessage(result: { deleted: number; removedFiles: number }): string {
  return (
    `已删除 ${result.deleted} 篇文章` + (result.removedFiles ? `，清理 ${result.removedFiles} 个关联图片/文件` : '')
  );
}

function search(): void {
  page.value = 1;
  void refresh();
}

function reset(): void {
  keyword.value = '';
  status.value = '';
  categoryId.value = '';
  page.value = 1;
  void refresh();
}

async function remove(article: ArticleSummary): Promise<void> {
  try {
    await ElMessageBox.confirm(`确定删除《${article.title}》吗？该操作不可恢复。`, '删除文章', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }

  try {
    ElMessage.success(successMessage(await deleteArticleApi(article.id)));
    await afterDeleted();
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '删除失败');
  }
}

async function removeSelected(): Promise<void> {
  const ids = selected.value.map((item) => item.id);
  if (!ids.length || deleting.value) return;
  try {
    await ElMessageBox.confirm(
      `确定删除选中的 ${ids.length} 篇文章吗？会同时清理文章封面与正文中独占引用的图片，该操作不可恢复。`,
      '批量删除文章',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  deleting.value = true;
  try {
    ElMessage.success(successMessage(await batchDeleteArticlesApi(ids)));
    await afterDeleted();
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '批量删除失败');
  } finally {
    deleting.value = false;
  }
}

async function clearAll(): Promise<void> {
  if (!total.value || deleting.value) return;
  try {
    await ElMessageBox.confirm(
      `确定清空全部 ${total.value} 篇文章吗？会同时清理文章封面与正文中独占引用的图片，该操作不可恢复！文件管理里其他未被文章引用的文件不受影响。`,
      '清空所有文章',
      { type: 'error', confirmButtonText: '确认清空', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  deleting.value = true;
  try {
    ElMessage.success(successMessage(await clearArticlesApi()));
    page.value = 1;
    await afterDeleted();
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '清空失败');
  } finally {
    deleting.value = false;
  }
}

watch([status, categoryId], () => search());
</script>

<template>
  <div class="admin-fill flex flex-col gap-3">
    <!-- 筛选区：沿用 zyf 的「独立筛选栏 + 单卡片表格」结构 -->
    <div class="admin-card px-3 py-2.5 sm:px-4">
      <ElForm :inline="!isMobile" :label-position="isMobile ? 'top' : 'right'" class="admin-filter" @submit.prevent>
        <ElFormItem label="关键词" class="mb-0!">
          <ElInput v-model="keyword" placeholder="标题或摘要" clearable @keyup.enter="search">
            <template #prefix>
              <ElIcon><UIcon name="i-lucide-search" class="h-4 w-4" /></ElIcon>
            </template>
          </ElInput>
        </ElFormItem>
        <ElFormItem label="状态" class="mb-0!">
          <ElSelect v-model="status" placeholder="全部" clearable>
            <ElOption label="已发布" value="published" />
            <ElOption label="草稿" value="draft" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="分类" class="mb-0!">
          <ElSelect v-model="categoryId" placeholder="全部" clearable>
            <ElOption v-for="item in categoryData?.flat ?? []" :key="item.id" :label="item.name" :value="item.id" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem class="mb-0!">
          <div class="flex w-full gap-2">
            <ElButton type="primary" class="flex-1 sm:flex-none" @click="search">
              <ElIcon><UIcon name="i-lucide-search" class="h-4 w-4" /></ElIcon>
              <span>查询</span>
            </ElButton>
            <ElButton class="flex-1 sm:flex-none" @click="reset">
              <ElIcon><UIcon name="i-lucide-rotate-ccw" class="h-4 w-4" /></ElIcon>
              <span>重置</span>
            </ElButton>
          </div>
        </ElFormItem>
      </ElForm>
    </div>

    <div class="admin-card flex min-h-0 min-w-0 flex-1 flex-col">
      <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div class="flex min-w-0 items-center gap-2">
          <span class="text-[15px] font-semibold text-(--el-text-color-primary)">文章管理</span>
          <span class="hidden text-[12px] text-(--el-text-color-placeholder) sm:inline">共 {{ total }} 篇</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ElButton v-if="selected.length" type="danger" plain :loading="deleting" @click="removeSelected">
            <ElIcon><UIcon name="i-lucide-trash-2" class="h-4 w-4" /></ElIcon>
            <span>批量删除（{{ selected.length }}）</span>
          </ElButton>
          <ElButton v-if="total" type="danger" plain :loading="deleting" @click="clearAll">
            <ElIcon><UIcon name="i-lucide-trash-2" class="h-4 w-4" /></ElIcon>
            <span>清空文章</span>
          </ElButton>
          <ElButton type="primary" @click="router.push('/admin/articles/new')">
            <ElIcon><UIcon name="i-lucide-plus" class="h-4 w-4" /></ElIcon>
            <span>写文章</span>
          </ElButton>
        </div>
      </div>

      <!-- 窄屏横向滚动，避免列被压扁 -->
      <div class="min-h-0 min-w-0 flex-1 overflow-auto">
        <div class="min-w-213">
          <ElTable
            v-loading="pending"
            :data="list"
            row-key="id"
            border
            height="100%"
            class="admin-table w-full"
            table-layout="fixed"
            @selection-change="(rows: ArticleSummary[]) => (selected = rows)"
          >
            <ElTableColumn type="selection" width="44" />
            <ElTableColumn label="封面" width="150">
              <template #default="{ row }">
                <div class="mx-auto w-full overflow-hidden rounded-md bg-(--el-fill-color-light)">
                  <ElImage
                    v-if="row.cover"
                    :src="row.cover"
                    :preview-src-list="[row.cover]"
                    preview-teleported
                    lazy
                    class="cover-preview w-full cursor-zoom-in"
                  />
                </div>
              </template>
            </ElTableColumn>

            <ElTableColumn label="标题" min-width="180">
              <template #default="{ row }">
                <div class="flex items-center gap-2">
                  <ElTag v-if="row.isTop" type="danger" size="small" effect="plain">置顶</ElTag>
                  <span class="truncate font-medium">{{ row.title }}</span>
                </div>
                <p class="mt-0.5 truncate text-[12px] text-(--el-text-color-placeholder)">/articles/{{ row.slug }}</p>
              </template>
            </ElTableColumn>

            <ElTableColumn label="分类" width="100">
              <template #default="{ row }">
                <ElTag v-if="row.categoryName" size="small" effect="light">{{ row.categoryName }}</ElTag>
                <span v-else class="text-[12px] text-(--el-text-color-placeholder)">未分类</span>
              </template>
            </ElTableColumn>

            <ElTableColumn label="标签" width="90">
              <template #default="{ row }">
                <div class="flex flex-wrap gap-1">
                  <ElTag v-for="tag in row.tags.slice(0, 1)" :key="tag.slug" size="small" type="info" effect="plain">{{
                    tag.name
                  }}</ElTag>
                  <span v-if="row.tags.length > 1" class="text-[12px] text-(--el-text-color-placeholder)"
                    >+{{ row.tags.length - 1 }}</span
                  >
                  <span v-if="!row.tags.length" class="text-[12px] text-(--el-text-color-placeholder)">—</span>
                </div>
              </template>
            </ElTableColumn>

            <ElTableColumn label="状态" width="84">
              <template #default="{ row }">
                <ElTag :type="row.status === 'published' ? 'success' : 'info'" size="small">
                  {{ row.status === 'published' ? '已发布' : '草稿' }}
                </ElTag>
              </template>
            </ElTableColumn>

            <ElTableColumn prop="views" label="阅读" width="70" sortable />

            <ElTableColumn label="发布时间" width="90">
              <template #default="{ row }">
                <span class="text-[12.5px] text-(--el-text-color-regular)">{{
                  formatDate(row.publishedAt) || '——'
                }}</span>
              </template>
            </ElTableColumn>

            <ElTableColumn label="修改时间" width="90">
              <template #default="{ row }">
                <span
                  class="text-[12.5px]"
                  :class="
                    row.updatedAt && row.updatedAt !== row.publishedAt
                      ? 'text-(--el-text-color-regular)'
                      : 'text-(--el-text-color-placeholder)'
                  "
                  :title="row.updatedAt && row.updatedAt !== row.publishedAt ? '修改于' : '未修改过'"
                >
                  {{ row.updatedAt && row.updatedAt !== row.publishedAt ? formatDateTime(row.updatedAt) : '——' }}
                </span>
              </template>
            </ElTableColumn>

            <ElTableColumn label="操作" width="200" :fixed="width >= 1024 ? 'right' : false">
              <template #default="{ row }">
                <div class="op-actions flex items-center gap-0.5">
                  <ElButton
                    text
                    size="small"
                    title="编辑文章"
                    class="text-(--el-color-primary)!"
                    @click="router.push(`/admin/articles/${row.id}/edit`)"
                  >
                    <ElIcon><UIcon name="i-lucide-pencil" class="h-3.5 w-3.5" /></ElIcon>
                    编辑
                  </ElButton>
                  <ElButton
                    text
                    size="small"
                    title="前台查看"
                    class="text-(--el-text-color-secondary)!"
                    @click="navigateTo(`/articles/${row.slug}`, { open: { target: '_blank' } })"
                  >
                    <ElIcon><UIcon name="i-lucide-external-link" class="h-3.5 w-3.5" /></ElIcon>
                    查看
                  </ElButton>
                  <ElButton
                    text
                    size="small"
                    title="删除"
                    class="text-(--el-color-danger)!"
                    @click="remove(row as ArticleSummary)"
                  >
                    <ElIcon><UIcon name="i-lucide-trash-2" class="h-3.5 w-3.5" /></ElIcon>
                    删除
                  </ElButton>
                </div>
              </template>
            </ElTableColumn>

            <template #empty>
              <ElEmpty description="还没有文章，去写第一篇吧" :image-size="80" />
            </template>
          </ElTable>
        </div>
      </div>

      <div class="px-3 py-2.5">
        <AdminPagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[10, 20, 30, 50]"
          @current-change="() => refresh()"
          @size-change="search"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ElImage 内部 img 默认 height:100%，父容器高度 auto 时会压缩比例导致底部缺一条；
   同时 .el-image 是 inline-block、img 是行内元素，行盒基线会给图片下方留 ~4px
   白条（封面框底部那条白带）。这里把容器与图片都改成 block，按自然比例显示，
   点击预览仍走 EP 查看器 */
.cover-preview {
  display: block;
}

.cover-preview :deep(.el-image__inner) {
  display: block;
  height: auto;
}

/* 操作列 200px 要塞下三个图标+文字按钮：收紧按钮内边距，避免最后一个按钮的文字被表格右边界裁掉 */
.op-actions :deep(.el-button.el-button--small.is-text) {
  padding-inline: 4px;
}
</style>
