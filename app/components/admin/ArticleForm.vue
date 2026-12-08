<script setup lang="ts">
import type { Article, Category, Tag } from '#shared/types/blog';

const props = defineProps<{ id?: number }>();

const router = useRouter();
const saving = ref(false);
const loading = ref(false);
const coverInput = ref<HTMLInputElement>();
const uploadingCover = ref(false);

const { data: categoryData } = await useFetch<{ tree: Category[]; flat: Category[] }>('/api/admin/categories');
const { data: tags } = await useFetch<Tag[]>('/api/admin/tags');

const form = reactive({
  title: '',
  slug: '',
  summary: '',
  cover: '',
  content: '',
  categoryId: null as number | null,
  author: '',
  status: 'published' as 'draft' | 'published',
  isTop: false,
  publishedAt: '',
  tags: [] as number[],
});

const articleId = computed(() => props.id);

/** 分类下拉按层级缩进，父级在前，视觉上能看出多级结构 */
const categoryOptions = computed(() => {
  const flat = categoryData.value?.flat ?? [];
  const children = new Map<number | null, Category[]>();
  for (const item of flat) {
    const key = item.parentId ?? null;
    children.set(key, [...(children.get(key) ?? []), item]);
  }

  const options: Array<{ id: number; label: string }> = [];
  const walk = (parent: number | null, depth: number): void => {
    for (const item of children.get(parent) ?? []) {
      options.push({ id: item.id, label: `${'　'.repeat(depth)}${depth ? '└ ' : ''}${item.name}` });
      walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  return options;
});

if (articleId.value) {
  loading.value = true;
  try {
    const article = await $fetch<Article>(`/api/admin/articles/${articleId.value}`);
    Object.assign(form, {
      title: article.title,
      slug: article.slug,
      summary: article.summary,
      cover: article.cover,
      content: article.content,
      categoryId: article.categoryId,
      author: article.author,
      status: article.status,
      isTop: article.isTop,
      publishedAt: article.publishedAt ?? '',
      tags: [] as number[],
    });

    // 文章只返回标签的 name/slug，这里映射回 id 供多选使用
    const tagList = tags.value ?? [];
    form.tags = article.tags
      .map((item) => tagList.find((tag) => tag.slug === item.slug)?.id)
      .filter((value): value is number => typeof value === 'number');
  } catch {
    ElMessage.error('文章不存在或已被删除');
    await router.push('/admin/articles');
  } finally {
    loading.value = false;
  }
}

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return base || `post-${Date.now().toString(36)}`;
}

function generateSlug(): void {
  form.slug = slugify(form.title);
}

function extractSummary(): void {
  const text = form.content
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  form.summary = text.slice(0, 120);
}

function pickCover(): void {
  coverInput.value?.click();
}

async function uploadCover(event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploadingCover.value = true;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'cover');
    const result = await $fetch<{ file: { url: string } }>('/api/admin/upload', { method: 'POST', body: payload });
    form.cover = result.file.url;
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '封面上传失败');
  } finally {
    uploadingCover.value = false;
    if (coverInput.value) coverInput.value.value = '';
  }
}

async function save(status?: 'draft' | 'published'): Promise<void> {
  if (!form.title.trim()) {
    ElMessage.warning('请先填写文章标题');
    return;
  }
  if (status && status !== form.status) {
    form.status = status;
  }

  saving.value = true;
  try {
    const payload = { ...form, slug: form.slug || slugify(form.title) };
    const saved = articleId.value
      ? await $fetch<Article>(`/api/admin/articles/${articleId.value}`, { method: 'PUT', body: payload })
      : await $fetch<Article>('/api/admin/articles', { method: 'POST', body: payload });

    ElMessage.success(form.status === 'draft' ? '已保存为草稿' : '文章已发布');
    await router.push(`/admin/articles/${saved.id}/edit`);
  } catch (error: unknown) {
    const message = (error as { data?: { statusMessage?: string } })?.data?.statusMessage;
    ElMessage.error(message || '保存失败');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div v-loading="loading" class="space-y-4">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div class="flex items-center gap-3">
        <ElButton text @click="router.push('/admin/articles')">
          <ElIcon><UIcon name="i-lucide-arrow-left" class="h-4 w-4" /></ElIcon>
        </ElButton>
        <div>
          <h1 class="text-[17px] font-medium text-(--el-text-color-primary)">
            {{ articleId ? '编辑文章' : '写文章' }}
          </h1>
          <p class="mt-0.5 text-[12.5px] text-(--el-text-color-placeholder)">
            {{ articleId ? '修改后记得保存' : '标题与正文是必填项，其余可稍后补充' }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <ElButton
          v-if="articleId && form.status === 'published'"
          @click="navigateTo(`/articles/${form.slug}`, { open: { target: '_blank' } })"
        >
          预览
        </ElButton>
        <ElButton :loading="saving" @click="save('draft')">存草稿</ElButton>
        <ElButton type="primary" :loading="saving" @click="save('published')">发布</ElButton>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div class="space-y-4">
        <div class="admin-card px-5 py-4">
          <ElInput
            v-model="form.title"
            placeholder="请输入文章标题"
            size="large"
            class="text-[18px]!"
            maxlength="200"
            show-word-limit
          />
          <div class="mt-3 flex items-center gap-2">
            <span class="text-[12.5px] text-(--el-text-color-placeholder)">slug</span>
            <ElInput
              v-model="form.slug"
              placeholder="留空则自动生成，例如 build-blog-with-nuxt"
              size="small"
              class="flex-1"
            />
            <ElButton size="small" @click="generateSlug">由标题生成</ElButton>
          </div>
        </div>

        <AdminRichEditor v-model="form.content" />
      </div>

      <aside class="space-y-4">
        <div class="admin-card px-4 py-4">
          <h2 class="mb-3 text-[13.5px] font-medium text-(--el-text-color-primary)">发布设置</h2>

          <div class="space-y-3">
            <div>
              <label class="mb-1.5 block text-[12.5px] text-(--el-text-color-secondary)">状态</label>
              <ElRadioGroup v-model="form.status" size="small">
                <ElRadioButton value="published">已发布</ElRadioButton>
                <ElRadioButton value="draft">草稿</ElRadioButton>
              </ElRadioGroup>
            </div>

            <div>
              <label class="mb-1.5 block text-[12.5px] text-(--el-text-color-secondary)">发布时间</label>
              <ElDatePicker
                v-model="form.publishedAt"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                placeholder="留空则使用当前时间"
                class="w-full!"
                size="small"
              />
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[12.5px] text-(--el-text-color-secondary)">置顶</span>
              <ElSwitch v-model="form.isTop" size="small" />
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[12.5px] text-(--el-text-color-secondary)">作者</span>
              <ElInput v-model="form.author" placeholder="默认站长" size="small" class="w-40!" />
            </div>
          </div>
        </div>

        <div class="admin-card px-4 py-4">
          <h2 class="mb-3 text-[13.5px] font-medium text-(--el-text-color-primary)">分类与标签</h2>
          <div class="space-y-3">
            <ElSelect v-model="form.categoryId" placeholder="选择分类" clearable class="w-full!" size="small">
              <ElOption v-for="item in categoryOptions" :key="item.id" :label="item.label" :value="item.id" />
            </ElSelect>

            <ElSelect
              v-model="form.tags"
              multiple
              collapse-tags
              collapse-tags-tooltip
              placeholder="选择标签"
              class="w-full!"
              size="small"
            >
              <ElOption v-for="tag in tags ?? []" :key="tag.id" :label="tag.name" :value="tag.id" />
            </ElSelect>
          </div>
        </div>

        <div class="admin-card px-4 py-4">
          <div class="mb-2 flex items-center justify-between">
            <h2 class="text-[13.5px] font-medium text-(--el-text-color-primary)">封面</h2>
            <ElButton text size="small" class="text-blue-600!" :loading="uploadingCover" @click="pickCover"
              >上传</ElButton
            >
          </div>

          <div
            class="overflow-hidden rounded-lg border border-dashed border-(--el-border-color-light) bg-(--el-fill-color-lighter)"
          >
            <img v-if="form.cover" :src="form.cover" alt="封面预览" class="h-36 w-full object-cover" />
            <div v-else class="flex h-36 items-center justify-center text-[12.5px] text-(--el-text-color-placeholder)">
              暂无封面
            </div>
          </div>

          <ElInput v-model="form.cover" placeholder="也可直接填写图片地址" size="small" class="mt-2" />
          <input ref="coverInput" type="file" accept="image/*" class="hidden" @change="uploadCover" />
        </div>

        <div class="admin-card px-4 py-4">
          <div class="mb-2 flex items-center justify-between">
            <h2 class="text-[13.5px] font-medium text-(--el-text-color-primary)">摘要</h2>
            <ElButton text size="small" class="text-blue-600!" @click="extractSummary">从正文提取</ElButton>
          </div>
          <ElInput
            v-model="form.summary"
            type="textarea"
            :rows="4"
            maxlength="300"
            show-word-limit
            placeholder="列表页与 SEO 描述会用到"
          />
        </div>
      </aside>
    </div>
  </div>
</template>
