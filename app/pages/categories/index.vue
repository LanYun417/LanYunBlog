<script setup lang="ts">
import type { CategoryNode } from '#shared/types/blog';

const { data } = await useSiteContext();
const tree = computed(() => data.value?.categories ?? []);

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

const abs = useSeoUrl();

usePageSeo({
  title: '文章分类',
  description: '按分类浏览文章',
  path: '/categories',
  jsonLd: [
    collectionPageJsonLd('文章分类', '按分类浏览文章'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '文章分类', path: '/categories' },
    ]),
  ],
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">文章分类</h1>
          <p class="mt-1.5 text-[14px] text-muted">
            共 {{ tree.length }} 个一级分类
            <template v-if="maxDepth > 1"> · {{ maxDepth }} 层结构</template>
          </p>
        </div>

        <div class="flex items-center gap-2">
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
      </header>

      <div
        v-if="filtered.length"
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
    </UContainer>
  </div>
</template>
