<script setup lang="ts">
/**
 * 标签栏右侧的「搜索菜单」入口（参考 zyf 的 TagsView/MenuSearch）。
 * 数据取后台菜单中「有标题、未隐藏」的页面，支持模糊搜索，点击即跳转。
 */
interface MenuSearchItem {
  path: string;
  title: string;
  icon: string;
  group: string;
}

const props = defineProps<{
  items: MenuSearchItem[];
}>();

const visible = ref(false);
const keyword = ref('');

const results = computed<MenuSearchItem[]>(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return props.items;
  return props.items.filter((item) => item.title.toLowerCase().includes(kw) || item.path.toLowerCase().includes(kw));
});

function open(): void {
  visible.value = true;
  keyword.value = '';
}

function go(item: MenuSearchItem): void {
  visible.value = false;
  void navigateTo(item.path);
}

function onEnter(): void {
  const first = results.value[0];
  if (first) go(first);
}
</script>

<template>
  <ElTooltip content="搜索页面" placement="bottom" :show-after="300">
    <button type="button" class="admin-menu-search" aria-label="搜索页面" @click="open">
      <UIcon name="i-lucide-search" class="h-4 w-4" />
    </button>
  </ElTooltip>

  <AdminDialog v-model="visible" title="搜索页面" width="520px" :show-close="true" :show-footer="false">
    <ElInput v-model="keyword" placeholder="输入页面名称或路径搜索" clearable autofocus @keyup.enter="onEnter">
      <template #prefix>
        <UIcon name="i-lucide-search" class="h-4 w-4" />
      </template>
    </ElInput>

    <ElScrollbar class="mt-3" max-height="320px">
      <button v-for="item in results" :key="item.path" type="button" class="admin-menu-search-item" @click="go(item)">
        <UIcon :name="item.icon" class="h-4 w-4 shrink-0 text-(--el-text-color-secondary)" />
        <span class="flex-1 truncate text-left">{{ item.title }}</span>
        <span class="shrink-0 text-[12px] text-(--el-text-color-placeholder)">{{ item.path }}</span>
      </button>

      <ElEmpty v-if="!results.length" description="无匹配页面" :image-size="60" />
    </ElScrollbar>
  </AdminDialog>
</template>

<style scoped>
.admin-menu-search {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin-left: 6px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 4px;
  transition:
    color 0.2s ease,
    background-color 0.2s ease;
}

.admin-menu-search:hover {
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}

.admin-menu-search-item {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
  padding: 8px 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 4px;
}

.admin-menu-search-item:hover {
  color: var(--el-color-primary);
  background: var(--el-fill-color-light);
}
</style>
