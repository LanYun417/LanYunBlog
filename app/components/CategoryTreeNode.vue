<script setup lang="ts">
import type { CategoryNode } from '#shared/types/blog';

/**
 * 分类树的递归节点。
 * 用自引用组件表达多级结构，展开状态由父级统一管理，方便做「全部展开 / 收起」。
 */
const props = defineProps<{
  node: CategoryNode;
  depth: number;
  expanded: Set<number>;
}>();

const emit = defineEmits<{
  toggle: [id: number];
}>();

const isOpen = computed(() => props.expanded.has(props.node.id));
const hasChildren = computed(() => props.node.children.length > 0);

/** 自身与后代的文章总数 */
const totalCount = computed(() => {
  const walk = (item: CategoryNode): number =>
    item.articleCount + item.children.reduce((sum, child) => sum + walk(child), 0);
  return walk(props.node);
});
</script>

<template>
  <div>
    <!-- 节点行 -->
    <div
      class="group flex items-center gap-2.5 border-b border-black/5 px-3 py-2.5 transition-colors last:border-b-0 hover:bg-elevated/60 dark:border-white/5 dark:hover:bg-white/5"
      :style="{ paddingLeft: `${12 + depth * 22}px` }"
    >
      <!-- 展开箭头：没有子级时留空占位，保持对齐 -->
      <button
        type="button"
        class="flex h-5 w-5 shrink-0 items-center justify-center rounded text-dimmed transition-colors hover:text-primary disabled:cursor-default disabled:opacity-0"
        :aria-label="isOpen ? '收起分类' : '展开分类'"
        :disabled="!hasChildren"
        @click="emit('toggle', node.id)"
      >
        <UIcon
          name="i-lucide-chevron-right"
          class="h-3.5 w-3.5 transition-transform duration-200"
          :class="isOpen ? 'rotate-90' : ''"
        />
      </button>

      <!-- 层级标记线 -->
      <span v-if="depth > 0" class="h-4 w-px shrink-0 bg-black/10 dark:bg-white/10" aria-hidden="true" />

      <UIcon name="i-lucide-folder" class="h-4 w-4 shrink-0" :class="depth === 0 ? 'text-primary' : 'text-dimmed'" />

      <NuxtLink
        :to="`/categories/${node.slug}`"
        class="min-w-0 flex-1 truncate text-[14.5px] font-medium text-highlighted transition-colors hover:text-primary"
      >
        {{ node.name }}
      </NuxtLink>

      <span v-if="node.description" class="hidden max-w-[280px] truncate text-[12.5px] text-dimmed sm:inline">
        {{ node.description }}
      </span>

      <UBadge
        color="neutral"
        variant="soft"
        size="sm"
        class="shrink-0 tabular-nums"
        :title="`含子分类共 ${totalCount} 篇`"
      >
        {{ totalCount }}
      </UBadge>
    </div>

    <!-- 子节点 -->
    <template v-if="hasChildren && isOpen">
      <CategoryTreeNode
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :depth="depth + 1"
        :expanded="expanded"
        @toggle="(id: number) => emit('toggle', id)"
      />
    </template>
  </div>
</template>
