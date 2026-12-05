<script setup lang="ts">
import type { ArticleSummary, Category, PagedResult } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '文章管理' });

const router = useRouter();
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

const { data, pending, refresh } = await useFetch<PagedResult<ArticleSummary>>('/api/admin/articles', { query });
const { data: categoryData } = await useFetch<{ tree: Category[]; flat: Category[] }>('/api/admin/categories');

const list = computed(() => data.value?.items ?? []);
const total = computed(() => data.value?.total ?? 0);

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
    await $fetch(`/api/admin/articles/${article.id}`, { method: 'DELETE' });
    ElMessage.success('已删除');
    void refresh();
  } catch {
    ElMessage.error('删除失败');
  }
}

watch([status, categoryId], () => search());
</script>

<template>
  <div class="space-y-4">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <h1 class="text-[17px] font-medium text-slate-800">文章管理</h1>
        <p class="mt-1 text-[12.5px] text-slate-400">共 {{ total }} 篇文章</p>
      </div>
      <ElButton type="primary" @click="router.push('/admin/articles/new')">
        <ElIcon><UIcon name="i-lucide-plus" class="h-4 w-4" /></ElIcon>
        <span>写文章</span>
      </ElButton>
    </div>

    <div class="admin-card">
      <div class="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
        <ElInput
          v-model="keyword"
          placeholder="搜索标题或摘要"
          clearable
          class="!w-64"
          size="default"
          @keyup.enter="search"
        >
          <template #prefix>
            <ElIcon><UIcon name="i-lucide-search" class="h-4 w-4" /></ElIcon>
          </template>
        </ElInput>
        <ElSelect v-model="status" placeholder="全部状态" clearable class="!w-32">
          <ElOption label="已发布" value="published" />
          <ElOption label="草稿" value="draft" />
        </ElSelect>
        <ElSelect v-model="categoryId" placeholder="全部分类" clearable class="!w-40">
          <ElOption v-for="item in categoryData?.flat ?? []" :key="item.id" :label="item.name" :value="item.id" />
        </ElSelect>
        <ElButton type="primary" @click="search">
          <ElIcon><UIcon name="i-lucide-search" class="h-4 w-4" /></ElIcon>
          <span>查询</span>
        </ElButton>
        <ElButton @click="reset">
          <ElIcon><UIcon name="i-lucide-rotate-ccw" class="h-4 w-4" /></ElIcon>
          <span>重置</span>
        </ElButton>
      </div>

      <ElTable v-loading="pending" :data="list" class="admin-table" row-key="id">
        <ElTableColumn label="封面" width="68">
          <template #default="{ row }">
            <div class="h-9 w-12 overflow-hidden rounded-md bg-slate-100">
              <img v-if="row.cover" :src="row.cover" alt="" class="h-full w-full object-cover" />
            </div>
          </template>
        </ElTableColumn>

        <ElTableColumn label="标题" min-width="200">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <ElTag v-if="row.isTop" type="danger" size="small" effect="plain">置顶</ElTag>
              <span class="truncate font-medium text-slate-700">{{ row.title }}</span>
            </div>
            <p class="mt-0.5 truncate text-[12px] text-slate-400">/articles/{{ row.slug }}</p>
          </template>
        </ElTableColumn>

        <ElTableColumn label="分类" width="88">
          <template #default="{ row }">
            <ElTag v-if="row.categoryName" size="small" effect="light">{{ row.categoryName }}</ElTag>
            <span v-else class="text-[12px] text-slate-400">未分类</span>
          </template>
        </ElTableColumn>

        <ElTableColumn label="标签" min-width="108">
          <template #default="{ row }">
            <div class="flex flex-wrap gap-1">
              <ElTag v-for="tag in row.tags.slice(0, 2)" :key="tag.slug" size="small" type="info" effect="plain">{{
                tag.name
              }}</ElTag>
              <span v-if="row.tags.length > 2" class="text-[12px] text-slate-400">+{{ row.tags.length - 2 }}</span>
              <span v-if="!row.tags.length" class="text-[12px] text-slate-400">—</span>
            </div>
          </template>
        </ElTableColumn>

        <ElTableColumn label="状态" width="80">
          <template #default="{ row }">
            <ElTag :type="row.status === 'published' ? 'success' : 'info'" size="small">
              {{ row.status === 'published' ? '已发布' : '草稿' }}
            </ElTag>
          </template>
        </ElTableColumn>

        <ElTableColumn prop="views" label="阅读" width="64" sortable />

        <ElTableColumn label="发布时间" width="100">
          <template #default="{ row }">
            <span class="text-[12.5px] text-slate-500">{{ formatDate(row.publishedAt) || '——' }}</span>
          </template>
        </ElTableColumn>

        <ElTableColumn label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <div class="flex items-center gap-0.5">
              <ElButton
                text
                size="small"
                title="编辑文章"
                aria-label="编辑文章"
                class="admin-icon-btn !text-blue-600"
                @click="router.push(`/admin/articles/${row.id}/edit`)"
              >
                <ElIcon><UIcon name="i-lucide-pencil" class="h-4 w-4" /></ElIcon>
              </ElButton>
              <ElButton
                text
                size="small"
                title="前台查看"
                aria-label="前台查看"
                class="admin-icon-btn !text-slate-500"
                @click="navigateTo(`/articles/${row.slug}`, { open: { target: '_blank' } })"
              >
                <ElIcon><UIcon name="i-lucide-external-link" class="h-4 w-4" /></ElIcon>
              </ElButton>
              <ElButton
                text
                size="small"
                title="删除"
                aria-label="删除"
                class="admin-icon-btn !text-red-500"
                @click="remove(row)"
              >
                <ElIcon><UIcon name="i-lucide-trash-2" class="h-4 w-4" /></ElIcon>
              </ElButton>
            </div>
          </template>
        </ElTableColumn>

        <template #empty>
          <ElEmpty description="还没有文章，去写第一篇吧" :image-size="80" />
        </template>
      </ElTable>
    </div>

    <div class="flex justify-end">
      <ElPagination
        v-model:current-page="page"
        v-model:page-size="pageSize"
        :total="total"
        :page-sizes="[10, 20, 30, 50]"
        layout="total, sizes, prev, pager, next, jumper"
        background
        @current-change="refresh"
        @size-change="search"
      />
    </div>
  </div>
</template>
