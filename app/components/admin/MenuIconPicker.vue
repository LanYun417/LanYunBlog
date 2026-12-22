<script setup lang="ts">
/** 菜单图标选择器：预设网格 + 手输图标名；点「使用」回传所选图标 */
const props = defineProps<{ icon: string }>();

const emit = defineEmits<{ apply: [icon: string] }>();

const draft = ref(props.icon);

watch(
  () => props.icon,
  (value) => {
    draft.value = value;
  },
);

/** 预设图标（均为 lucide 有效名称，也可手输其他 i-lucide-* 图标名） */
const MENU_ICON_PRESETS = [
  'i-lucide-home',
  'i-lucide-layout-dashboard',
  'i-lucide-layout-grid',
  'i-lucide-gauge',
  'i-lucide-database',
  'i-lucide-pie-chart',
  'i-lucide-bar-chart-3',
  'i-lucide-trending-up',
  'i-lucide-activity',
  'i-lucide-inbox',
  'i-lucide-file-text',
  'i-lucide-folder',
  'i-lucide-folder-tree',
  'i-lucide-folder-open',
  'i-lucide-archive',
  'i-lucide-package',
  'i-lucide-tags',
  'i-lucide-tag',
  'i-lucide-bookmark',
  'i-lucide-book-open',
  'i-lucide-notebook-pen',
  'i-lucide-pen-line',
  'i-lucide-pencil-ruler',
  'i-lucide-scroll-text',
  'i-lucide-image',
  'i-lucide-images',
  'i-lucide-camera',
  'i-lucide-message-square-text',
  'i-lucide-mail',
  'i-lucide-link',
  'i-lucide-user-round',
  'i-lucide-users-round',
  'i-lucide-settings',
  'i-lucide-wrench',
  'i-lucide-shield',
  'i-lucide-key',
  'i-lucide-star',
  'i-lucide-heart',
  'i-lucide-calendar',
  'i-lucide-clock',
  'i-lucide-search',
  'i-lucide-terminal',
  'i-lucide-code',
  'i-lucide-cpu',
  'i-lucide-hard-drive',
  'i-lucide-cloud',
  'i-lucide-globe',
  'i-lucide-lightbulb',
  'i-lucide-rocket',
  'i-lucide-target',
  'i-lucide-layers',
  'i-lucide-list',
  'i-lucide-list-tree',
  'i-lucide-globe-2',
  'i-lucide-award',
  'i-lucide-zap',
  'i-lucide-sparkles',
  'i-lucide-eye',
  'i-lucide-flame',
  'i-lucide-gem',
  'i-lucide-feather',
  'i-lucide-monitor',
  'i-lucide-smartphone',
  'i-lucide-palette',
  'i-lucide-store',
  'i-lucide-wallet',
];

function apply(): void {
  const icon = draft.value.trim();
  if (icon) emit('apply', icon);
}
</script>

<template>
  <ElPopover :width="268" trigger="click" placement="bottom-start">
    <template #reference>
      <button
        type="button"
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-(--el-border-color) bg-(--el-bg-color) transition-colors hover:border-(--el-color-primary)"
        :title="icon"
        @click="draft = icon"
      >
        <UIcon :name="icon" class="h-4 w-4" />
      </button>
    </template>
    <div>
      <p class="mb-2 text-[12px] text-(--el-text-color-secondary)">选择图标（也可手输图标名）</p>
      <div class="grid grid-cols-9 gap-1">
        <button
          v-for="preset in MENU_ICON_PRESETS"
          :key="preset"
          type="button"
          class="flex h-6.5 w-6.5 items-center justify-center rounded transition-colors hover:bg-(--el-fill-color)"
          :class="
            draft === preset
              ? 'bg-(--el-color-primary-light-9) text-(--el-color-primary)'
              : 'text-(--el-text-color-regular)'
          "
          :title="preset"
          @click="draft = preset"
        >
          <UIcon :name="preset" class="h-4 w-4" />
        </button>
      </div>
      <div class="mt-2 flex items-center gap-1.5">
        <ElInput v-model="draft" size="small" placeholder="i-lucide-xxx" class="flex-1" @keyup.enter="apply" />
        <ElButton size="small" @click="apply">使用</ElButton>
      </div>
    </div>
  </ElPopover>
</template>
