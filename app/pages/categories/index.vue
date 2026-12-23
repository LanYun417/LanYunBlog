<script setup lang="ts">
import type { CategoryNode } from '#shared/types/blog';

const { data } = await useSiteContext();
const tree = computed(() => data.value?.categories ?? []);
const tags = computed(() => [...(data.value?.tags ?? [])].sort((a, b) => b.articleCount - a.articleCount));

/** 展开状态：默认全部展开，直观看到层级关系 */
const expanded = ref<Set<number>>(new Set());

/** 首次拿到数据后展开所有有子级的节点 */
watch(
  tree,
  (nodes) => {
    if (!nodes.length || expanded.value.size) return;
    const next = new Set<number>();
    const walk = (list: CategoryNode[]): void => {
      for (const node of list) {
        if (node.children.length) {
          next.add(node.id);
          walk(node.children);
        }
      }
    };
    walk(nodes);
    expanded.value = next;
  },
  { immediate: true },
);

function toggle(id: number): void {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = next;
}

function expandAll(): void {
  const next = new Set<number>();
  const walk = (list: CategoryNode[]): void => {
    for (const node of list) {
      if (node.children.length) {
        next.add(node.id);
        walk(node.children);
      }
    }
  };
  walk(tree.value);
  expanded.value = next;
}

function collapseAll(): void {
  expanded.value = new Set();
}

/** 树的最大层级，用于页面说明 */
function depthOf(node: CategoryNode, level = 1): number {
  if (!node.children.length) return level;
  return Math.max(...node.children.map((child) => depthOf(child, level + 1)));
}

const maxDepth = computed(() => Math.max(1, ...tree.value.map((node) => depthOf(node))));

/** 搜索分类：命中自身或任一后代时保留该节点及其路径 */
const keyword = ref('');

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return tree.value;

  const match = (node: CategoryNode): CategoryNode | null => {
    const children = node.children.map(match).filter((item): item is CategoryNode => item !== null);
    const selfHit = node.name.toLowerCase().includes(kw);
    if (!selfHit && !children.length) return null;
    return { ...node, children };
  };

  return tree.value.map(match).filter((item): item is CategoryNode => item !== null);
});

/** 标签字号分档：文章越多字号越大，形成轻量标签云 */
function tagSize(count: number): string {
  if (count >= 5) return 'text-[17px] font-medium';
  if (count >= 3) return 'text-[15.5px]';
  if (count >= 2) return 'text-[14.5px]';
  return 'text-[13.5px]';
}

const abs = useSeoUrl();

usePageSeo({
  title: '分类与标签',
  description: '按分类与标签浏览文章',
  path: '/categories',
  jsonLd: [
    collectionPageJsonLd('分类与标签', '按分类与标签浏览文章'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '分类与标签', path: '/categories' },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8" data-reveal>
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">分类与标签</h1>
        <p class="mt-1.5 text-[14px] text-muted">
          共 {{ tree.length }} 个一级分类<template v-if="maxDepth > 1"> · {{ maxDepth }} 层结构</template>
          <template v-if="tags.length"> · {{ tags.length }} 个标签</template>
        </p>
      </header>

      <!-- ============ 分类 ============ -->
      <section class="mb-12" aria-labelledby="section-categories">
        <div class="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div class="flex items-center gap-3">
            <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UIcon name="i-lucide-folder-tree" class="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 id="section-categories" class="text-[17px] font-semibold text-highlighted">分类</h2>
              <p class="mt-0.5 text-[12.5px] text-dimmed">树状结构，点击进入对应文章列表</p>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <UInput
              v-model="keyword"
              icon="i-lucide-search"
              placeholder="搜索分类"
              size="sm"
              class="w-42.5"
              aria-label="搜索分类"
            />
            <UButton size="sm" variant="ghost" color="neutral" icon="i-lucide-chevrons-down" @click="expandAll">
              全部展开
            </UButton>
            <UButton size="sm" variant="ghost" color="neutral" icon="i-lucide-chevrons-up" @click="collapseAll">
              全部收起
            </UButton>
          </div>
        </div>

        <div
          v-if="filtered.length"
          data-reveal="left"
          class="overflow-hidden rounded-2xl border border-black/5 bg-white dark:border-white/10 dark:bg-(--ly-card-bg)"
        >
          <CategoryTreeNode
            v-for="node in filtered"
            :key="node.id"
            :node="node"
            :depth="0"
            :expanded="expanded"
            @toggle="toggle"
          />
        </div>

        <UEmpty
          v-else
          icon="i-lucide-folder-open"
          :title="keyword ? '没有匹配的分类' : '还没有分类'"
          :description="keyword ? '换个关键词试试。' : '登录后台即可创建第一个分类。'"
          class="rounded-2xl border border-dashed border-black/10 bg-white py-16 dark:border-white/10 dark:bg-(--ly-card-bg)"
        />
      </section>

      <!-- ============ 标签 ============ -->
      <section aria-labelledby="section-tags">
        <div class="mb-4 flex items-center gap-3">
          <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UIcon name="i-lucide-tags" class="h-4.5 w-4.5" />
          </span>
          <div>
            <h2 id="section-tags" class="text-[17px] font-semibold text-highlighted">标签</h2>
            <p class="mt-0.5 text-[12.5px] text-dimmed">字号越大，关联的文章越多</p>
          </div>
        </div>

        <div
          v-if="tags.length"
          data-reveal="right"
          class="rounded-2xl border border-black/5 bg-white px-6 py-7 dark:border-white/10 dark:bg-(--ly-card-bg)"
        >
          <div data-reveal-group data-reveal-stagger="0.04" class="flex flex-wrap items-center gap-x-5 gap-y-3.5">
            <NuxtLink v-for="tag in tags" :key="tag.id" :to="`/tags/${tag.slug}`" data-reveal-item>
              <span
                class="inline-flex items-center gap-2 rounded-full border border-black/6 px-3.5 py-1.5 text-muted transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/30 hover:text-primary hover:shadow-sm dark:border-white/10"
                :class="tagSize(tag.articleCount)"
              >
                <span class="h-2 w-2 shrink-0 rounded-full" :style="{ background: tag.color || '#2f7cf6' }" />
                {{ tag.name }}
                <span class="text-[11.5px] text-dimmed tabular-nums">{{ tag.articleCount }}</span>
              </span>
            </NuxtLink>
          </div>
        </div>

        <UEmpty
          v-else
          icon="i-lucide-tags"
          title="还没有标签"
          description="登录后台即可创建第一个标签。"
          class="rounded-2xl border border-dashed border-black/10 bg-white py-16 dark:border-white/10 dark:bg-(--ly-card-bg)"
        />
      </section>
    </UContainer>
  </div>
</template>
