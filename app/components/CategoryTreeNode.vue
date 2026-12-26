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
      class="group flex items-center gap-2.5 px-5 py-3 transition-colors hover:bg-(--ly-soft-bg)"
      :class="{ 'bg-primary/[.035]': !depth }"
      :style="{ paddingLeft: `${Math.min(12 + depth * 22, 116)}px` }"
    >
      <!-- 叶节点用连接线占据展开按钮的位置。 -->
      <button
        v-if="hasChildren"
        type="button"
        class="flex size-7 shrink-0 items-center justify-center rounded text-dimmed transition-colors hover:text-primary"
        :aria-label="isOpen ? '收起分类' : '展开分类'"
        :aria-expanded="isOpen"
        @click="emit('toggle', node.id)"
      >
        <UIcon
          name="i-lucide-chevron-right"
          class="h-3.5 w-3.5 transition-transform duration-200"
          :class="isOpen ? 'rotate-90' : ''"
        />
      </button>

      <span v-else aria-hidden="true" class="size-7 shrink-0">
        <span
          v-if="depth"
          class="ml-3 block h-7 w-4 -translate-y-3.5 rounded-bl-lg border-b border-l border-(--ly-card-border)"
        />
      </span>

      <svg
        viewBox="0 0 28 24"
        class="w-5 shrink-0"
        :class="depth ? 'text-[#36b4aa]' : 'text-primary'"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M1 4a3 3 0 0 1 3-3h6l4 4h10q3 0 3 3v11a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3Z" />
        <path d="M3 7H25V18H3Z" fill="white" opacity=".86" />
        <path d="M2 10H26Q28 10 28 12L26 20Q25 23 23 23H5Q2 23 2 20L0 12Q0 10 2 10" />
        <path d="M2 10H26Q28 10 28 12L26 20Q25 23 23 23H5Q2 23 2 20L0 12Q0 10 2 10" fill="white" opacity=".25" />
      </svg>

      <NuxtLink
        :to="`/categories/${node.slug}`"
        class="min-w-0 flex-1 truncate text-highlighted transition-colors hover:text-primary"
        :class="depth ? 'text-[14.5px]' : 'font-semibold'"
      >
        {{ node.name }}
      </NuxtLink>

      <span v-if="node.description" class="hidden max-w-70 truncate text-[12.5px] text-muted sm:inline">
        {{ node.description }}
      </span>

      <UBadge
        color="neutral"
        variant="soft"
        size="sm"
        class="shrink-0 rounded-lg bg-(--ly-soft-bg) px-2.5 py-1 text-muted tabular-nums"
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
