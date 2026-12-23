<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import {
  classifyArticleApi,
  createArticleApi,
  createTagApi,
  generateCoverApi,
  getArticleApi,
  updateArticleApi,
  uploadDirectApi,
  useAdminCategoriesApi,
  useAdminTagsApi,
} from '~/api';
import type { Article, Category } from '#shared/types/blog';

const { generating: aiGenerating, generate: aiGenerate } = useAiGenerate();

const props = defineProps<{ id?: number }>();

const router = useRouter();
const saving = ref(false);
const loading = ref(false);
const coverInput = ref<HTMLInputElement>();
const uploadingCover = ref(false);
const generatingCover = ref(false);

const { data: categoryData, refresh: refreshCategories } = await useAdminCategoriesApi();
const { data: tags, refresh: refreshTags } = await useAdminTagsApi();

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

/** 分类下拉用树形结构（可折叠展开的多级层级，不再靠空格缩进伪装） */
const categoryTree = computed<Array<Category & { children?: Category[] }>>(() => {
  const flat = categoryData.value?.flat ?? [];
  const byId = new Map<number, Category & { children?: Category[] }>();
  for (const item of flat) byId.set(item.id, { ...item, children: [] });
  const roots: Array<Category & { children?: Category[] }> = [];
  for (const node of byId.values()) {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    if (parent) parent.children?.push(node);
    else roots.push(node);
  }
  return roots;
});

/**
 * 标签多选支持直接输入：确认后若是不存在的标签（ElSelect allow-create 传入
 * 原始字符串），自动创建并拿真实 id 替换占位值。
 */
async function onTagsChange(): Promise<void> {
  const raw = form.tags as unknown as Array<string | number>;
  const newNames = raw.filter((value): value is string => typeof value === 'string');
  if (!newNames.length) return;

  // 先撤掉字符串占位，只留真实 id
  form.tags = raw.filter((value) => typeof value === 'number').map(Number);

  for (const name of newNames) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    try {
      const tag = await createTagApi({ name: trimmed });
      if (!form.tags.includes(tag.id)) form.tags.push(tag.id);
      ElMessage.success(`已创建标签「${tag.name}」`);
    } catch (error: unknown) {
      const message = errorMessage(error);
      ElMessage.error(message || `标签「${trimmed}」创建失败`);
    }
  }
  void refreshTags();
}

/** Ctrl/Cmd+S 保存为草稿：capture 阶段先于富文本编辑器处理 */
function onSaveShortcut(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (!saving.value && !loading.value) void save('draft');
  }
}

onMounted(() => window.addEventListener('keydown', onSaveShortcut, true));
onBeforeUnmount(() => window.removeEventListener('keydown', onSaveShortcut, true));

if (articleId.value) {
  loading.value = true;
  try {
    const article = await getArticleApi<Article>(articleId.value);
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

/** AI：按标题生成 slug */
function aiGenerateSlug(): void {
  if (!form.title.trim()) {
    ElMessage.warning('请先填写文章标题');
    return;
  }
  void aiGenerate({ type: 'slug', title: form.title, context: '文章 URL 标识' }, (result) => {
    form.slug = result;
  });
}

/** AI：按标题与正文生成摘要 */
function aiGenerateSummary(): void {
  if (!form.title.trim()) {
    ElMessage.warning('请先填写文章标题');
    return;
  }
  void aiGenerate(
    {
      type: 'summary',
      title: form.title,
      content: form.content
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    },
    (result) => {
      form.summary = result;
    },
  );
}

/** AI：自动分类与标签（优先匹配现有分类/标签，没有合适的自动创建） */
const classifying = ref(false);

async function aiClassify(): Promise<void> {
  if (!form.title.trim()) {
    ElMessage.warning('请先填写文章标题');
    return;
  }
  if (classifying.value) return;
  classifying.value = true;
  try {
    const result = await classifyArticleApi({ title: form.title, content: form.content });
    const parts: string[] = [];
    if (result.category) {
      form.categoryId = result.category.id;
      parts.push(`分类「${result.category.name}」${result.category.created ? '（新建）' : ''}`);
    }
    if (result.tags.length) {
      const ids = new Set<number>(form.tags);
      for (const tag of result.tags) ids.add(tag.id);
      form.tags = [...ids];
      const created = result.tags.filter((tag) => tag.created).map((tag) => tag.name);
      parts.push(
        `标签 ${result.tags.map((tag) => tag.name).join('、')}${created.length ? `（新建：${created.join('、')}）` : ''}`,
      );
    }
    // 新建的分类/标签要刷新下拉选项才能显示
    await Promise.all([refreshCategories(), refreshTags()]);
    ElMessage.success(parts.length ? `AI 已自动分类：${parts.join('；')}` : 'AI 未给出分类建议');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || 'AI 自动分类失败');
  } finally {
    classifying.value = false;
  }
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
    const result = await uploadDirectApi(payload);
    form.cover = result.file.url;
  } catch (error: unknown) {
    const message = errorMessage(error);
    ElMessage.error(message || '封面上传失败');
  } finally {
    uploadingCover.value = false;
    if (coverInput.value) coverInput.value.value = '';
  }
}

async function generateCover(): Promise<void> {
  if (!form.title.trim()) {
    ElMessage.warning('请先填写文章标题');
    return;
  }
  if (!form.content.trim()) {
    ElMessage.warning('请先填写文章正文，AI 才能根据内容生成封面');
    return;
  }
  generatingCover.value = true;
  try {
    const result = await generateCoverApi({
      title: form.title,
      content: form.content,
      previousUrl: form.cover,
      articleId: articleId.value ?? undefined,
    });
    form.cover = result.url;
    ElMessage.success('封面已生成并转为 WebP');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || 'AI 生成封面失败');
  } finally {
    generatingCover.value = false;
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
      ? await updateArticleApi<Article>(articleId.value, payload)
      : await createArticleApi<Article>(payload);

    ElMessage.success(form.status === 'draft' ? '已保存为草稿' : '文章已发布');
    await router.push(`/admin/articles/${saved.id}/edit`);
  } catch (error: unknown) {
    const message = errorMessage(error);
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

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_500px]">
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
            <ElInput v-model="form.slug" placeholder="留空则自动生成，例如 build-blog-with-nuxt" class="flex-1" />
            <ElButton @click="generateSlug">由标题生成</ElButton>
            <ElButton :loading="aiGenerating" :disabled="aiGenerating" @click="aiGenerateSlug">AI 生成</ElButton>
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
              <ElRadioGroup v-model="form.status">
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
              />
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[12.5px] text-(--el-text-color-secondary)">置顶</span>
              <ElSwitch v-model="form.isTop" />
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[12.5px] text-(--el-text-color-secondary)">作者</span>
              <ElInput v-model="form.author" placeholder="默认站长" class="w-40!" />
            </div>
          </div>
        </div>

        <div class="admin-card px-4 py-4">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-[13.5px] font-medium text-(--el-text-color-primary)">分类与标签</h2>
            <ElButton text class="text-blue-600!" :loading="classifying" :disabled="classifying" @click="aiClassify"
              >AI 自动分类</ElButton
            >
          </div>
          <div class="space-y-3">
            <!-- 分类：树形下拉，保留多级层级；check-strictly 允许直接选父级 -->
            <ElTreeSelect
              v-model="form.categoryId"
              :data="categoryTree"
              node-key="id"
              :props="{ label: 'name', children: 'children' }"
              check-strictly
              clearable
              filterable
              placeholder="选择分类"
              class="w-full!"
            />

            <!-- 标签：可直接输入，回车确认；不存在的自动创建 -->
            <ElSelect
              v-model="form.tags"
              multiple
              filterable
              allow-create
              default-first-option
              :reserve-keyword="false"
              collapse-tags
              collapse-tags-tooltip
              placeholder="输入标签，回车确认（不存在则自动创建）"
              class="w-full!"
              @change="onTagsChange"
            >
              <ElOption v-for="tag in tags ?? []" :key="tag.id" :label="tag.name" :value="tag.id" />
            </ElSelect>
          </div>
        </div>

        <div class="admin-card px-4 py-4">
          <div class="mb-2 flex items-center justify-between">
            <h2 class="text-[13.5px] font-medium text-(--el-text-color-primary)">封面</h2>
            <div class="flex items-center gap-1">
              <ElButton
                text
                class="text-blue-600!"
                :loading="generatingCover"
                :disabled="uploadingCover"
                @click="generateCover"
                >AI 生成</ElButton
              >
              <ElButton
                text
                class="text-blue-600!"
                :loading="uploadingCover"
                :disabled="generatingCover"
                @click="pickCover"
                >上传</ElButton
              >
            </div>
          </div>

          <div
            class="overflow-hidden rounded-lg border border-dashed border-(--el-border-color-light) bg-(--el-fill-color-lighter)"
          >
            <!-- img 用 block + h-auto：高度按图片自然比例计算，宽度随右栏自适应；
                行内元素会带基线空隙，block 可消除封面框底部浅色条带 -->
            <img v-if="form.cover" :src="form.cover" alt="封面预览" class="block h-auto w-full" />
            <div v-else class="flex h-32 items-center justify-center text-[12.5px] text-(--el-text-color-placeholder)">
              暂无封面
            </div>
          </div>

          <ElInput v-model="form.cover" placeholder="也可直接填写图片地址" class="mt-2" />
          <input ref="coverInput" type="file" accept="image/*" class="hidden" @change="uploadCover" />
        </div>

        <div class="admin-card px-4 py-4">
          <div class="mb-2 flex items-center justify-between">
            <h2 class="text-[13.5px] font-medium text-(--el-text-color-primary)">摘要</h2>
            <div class="flex items-center gap-2">
              <ElButton text class="text-blue-600!" @click="extractSummary">从正文提取</ElButton>
              <ElButton
                text
                class="text-blue-600!"
                :loading="aiGenerating"
                :disabled="aiGenerating"
                @click="aiGenerateSummary"
                >AI 生成</ElButton
              >
            </div>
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
