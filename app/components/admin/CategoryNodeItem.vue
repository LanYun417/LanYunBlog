<script setup lang="ts">
/**
 * 分类树节点（递归组件，支持任意层级）。
 *
 * - 一级节点渲染为分组卡片，子级渲染为缩进列表行；
 * - 事件逐级向上冒泡，由页面统一处理新建/编辑/删除；
 * - 视觉用 el 设计令牌（与后台其余页面一致），不写死 slate 色。
 */
import type { Category, CategoryNode } from '#shared/types/blog';

defineOptions({ name: 'CategoryNodeItem' });

withDefaults(
  defineProps<{
    node: CategoryNode;
    depth?: number;
  }>(),
  { depth: 0 },
);

const emit = defineEmits<{
  (e: 'create-child', id: number): void;
  (e: 'edit' | 'remove', node: Category): void;
}>();
</script>

<template>
  <!-- 一级分类：分组卡片 -->
  <div
    v-if="depth === 0"
    class="admin-card overflow-hidden transition-shadow hover:shadow-[var(--el-box-shadow-light)]"
  >
    <div class="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
      <div class="flex min-w-0 items-start gap-3">
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-(--el-color-primary-light-9)">
          <UIcon name="i-lucide-folder" class="h-[18px] w-[18px] text-(--el-color-primary)" />
        </span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-[14px] font-semibold text-(--el-text-color-primary)">{{ node.name }}</span>
            <code
              class="rounded bg-(--el-fill-color-light) px-1.5 py-0.5 text-[11px] text-(--el-text-color-secondary)"
              >{{ node.slug }}</code
            >
          </div>
          <p class="mt-1 truncate text-[12px] text-(--el-text-color-placeholder)">
            {{ node.description || '暂无描述' }}
          </p>
        </div>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        <span
          class="mr-1 rounded-full bg-(--el-color-primary-light-9) px-2 py-0.5 text-[11px] text-(--el-color-primary)"
          >{{ node.articleCount }} 篇</span
        >
        <ElButton text size="small" class="text-blue-600!" @click="emit('create-child', node.id)">添加子级</ElButton>
        <ElButton text size="small" class="text-blue-600!" @click="emit('edit', node)">编辑</ElButton>
        <ElButton text size="small" class="text-red-500!" @click="emit('remove', node)">删除</ElButton>
      </div>
    </div>

    <!-- 子级列表 -->
    <div
      v-if="node.children.length"
      class="border-t border-(--el-border-color-lighter) bg-(--el-fill-color-blank) px-4 py-2"
    >
      <CategoryNodeItem
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :depth="depth + 1"
        @create-child="emit('create-child', $event)"
        @edit="emit('edit', $event)"
        @remove="emit('remove', $event)"
      />
    </div>
  </div>

  <!-- 子级分类：缩进列表行 -->
  <div v-else class="group flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 pl-3">
    <span
      class="h-4 w-px shrink-0 bg-(--el-border-color)"
      :style="{ marginLeft: `${(depth - 1) * 16}px` }"
      aria-hidden="true"
    />
    <UIcon name="i-lucide-corner-down-right" class="h-3.5 w-3.5 shrink-0 text-(--el-text-color-placeholder)" />
    <span class="text-[13px] font-medium text-(--el-text-color-regular)">{{ node.name }}</span>
    <code class="text-[11px] text-(--el-text-color-placeholder)">{{ node.slug }}</code>
    <span v-if="node.articleCount" class="text-[11px] text-(--el-text-color-placeholder)"
      >{{ node.articleCount }} 篇</span
    >
    <div class="ml-auto flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
      <ElButton text size="small" class="text-blue-600!" @click="emit('create-child', node.id)">添加子级</ElButton>
      <ElButton text size="small" class="text-blue-600!" @click="emit('edit', node)">编辑</ElButton>
      <ElButton text size="small" class="text-red-500!" @click="emit('remove', node)">删除</ElButton>
    </div>

    <!-- 三级及以下继续递归 -->
    <template v-if="node.children.length">
      <CategoryNodeItem
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :depth="depth + 1"
        class="w-full"
        @create-child="emit('create-child', $event)"
        @edit="emit('edit', $event)"
        @remove="emit('remove', $event)"
      />
    </template>
  </div>
</template>
