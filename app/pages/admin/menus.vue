<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { updateAdminMenuSettingsApi, useAdminMenuSettingsApi } from '~/api';
import {
  DEFAULT_ADMIN_MENU,
  DEFAULT_ADMIN_MENU_SETTINGS,
  defaultMenuIcon,
  defaultMenuTitle,
  mergeAdminMenu,
  type AdminMenuSettings,
} from '#shared/utils/adminMenu';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '菜单管理', group: '站点' });

const { data: menuSettings, refresh: refreshMenuSettings } = await useAdminMenuSettingsApi();
const menuSaving = ref(false);

/** 分组默认图标（按分组标识查基线） */
function defaultGroupIcon(key: string): string {
  return DEFAULT_ADMIN_MENU.find((group) => group.key === key)?.icon ?? '';
}

interface MenuEditItem {
  path: string;
  title: string;
  icon: string;
}

interface MenuEditGroup {
  /** 分组标识（默认分组标题，重命名不影响） */
  key: string;
  title: string;
  icon: string;
  items: MenuEditItem[];
}

const menuEditGroups = ref<MenuEditGroup[]>([]);

/** 由服务端配置重建编辑视图（当前生效值） */
function rebuildMenuEdits(source?: AdminMenuSettings): void {
  const merged = mergeAdminMenu(source ?? menuSettings.value ?? DEFAULT_ADMIN_MENU_SETTINGS);
  menuEditGroups.value = merged.map((group) => ({
    key: group.key,
    title: group.title,
    icon: group.icon,
    items: group.items.map((item) => ({ path: item.path, title: item.title, icon: item.icon })),
  }));
}
rebuildMenuEdits();

/** 把编辑视图转回设置结构：与默认值一致的名称/图标不产生覆盖 */
function menuEditsToSettings(): AdminMenuSettings {
  const overrides: AdminMenuSettings['overrides'] = {};
  const order: string[] = [];
  const groupOverrides: AdminMenuSettings['groupOverrides'] = {};
  const groupOrder: string[] = [];

  for (const group of menuEditGroups.value) {
    groupOrder.push(group.key);

    const groupTitle = group.title !== group.key ? group.title.trim() : '';
    const groupIcon = group.icon !== defaultGroupIcon(group.key) ? group.icon.trim() : '';
    if (groupTitle || groupIcon) {
      groupOverrides[group.key] = {
        ...(groupTitle ? { title: groupTitle } : {}),
        ...(groupIcon ? { icon: groupIcon } : {}),
      };
    }

    for (const item of group.items) {
      order.push(item.path);
      const title = item.title !== defaultMenuTitle(item.path) ? item.title.trim() : '';
      const icon = item.icon !== defaultMenuIcon(item.path) ? item.icon.trim() : '';
      if (title || icon) overrides[item.path] = { ...(title ? { title } : {}), ...(icon ? { icon } : {}) };
    }
  }

  return { overrides, order, groupOrder, groupOverrides };
}

/** 是否有未保存修改：与共享缓存中的规范结果比较 */
const menuDirty = computed(() => {
  const saved = menuSettings.value ?? DEFAULT_ADMIN_MENU_SETTINGS;
  return JSON.stringify(menuEditsToSettings()) !== JSON.stringify(saved);
});

/** 分组排序（上移 / 下移） */
function moveGroup(index: number, delta: -1 | 1): void {
  const target = index + delta;
  const current = menuEditGroups.value[index];
  const next = menuEditGroups.value[target];
  if (!current || !next) return;
  menuEditGroups.value[index] = next;
  menuEditGroups.value[target] = current;
}

/** 子菜单在分组内排序（上移 / 下移） */
function moveMenuItem(group: MenuEditGroup, index: number, delta: -1 | 1): void {
  const target = index + delta;
  const current = group.items[index];
  const next = group.items[target];
  if (!current || !next) return;
  group.items[index] = next;
  group.items[target] = current;
}

async function saveMenu(): Promise<void> {
  if (menuSaving.value) return;
  menuSaving.value = true;
  try {
    const result = await updateAdminMenuSettingsApi(menuEditsToSettings());
    await refreshMenuSettings();
    rebuildMenuEdits(result);
    ElMessage.success('菜单设置已保存');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '菜单设置保存失败');
  } finally {
    menuSaving.value = false;
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <h1 class="text-[15px] font-semibold text-(--el-text-color-primary)">菜单管理</h1>
        <p class="mt-1 text-[12.5px] text-(--el-text-color-placeholder)">
          调整后台侧栏菜单：分组与子菜单均可排序、重命名、更换图标；不支持新增 / 删除或修改路径。
        </p>
      </div>
      <ElButton type="primary" :loading="menuSaving" :disabled="!menuDirty" @click="saveMenu">保存菜单</ElButton>
    </div>

    <div class="space-y-4">
      <div v-for="(group, groupIndex) in menuEditGroups" :key="group.key" class="admin-card min-w-0 px-5 py-4">
        <!-- 分组头：图标 / 名称 / 排序 -->
        <div class="flex flex-wrap items-center gap-2">
          <AdminMenuIconPicker :icon="group.icon" @apply="group.icon = $event" />

          <ElInput v-model="group.title" size="small" class="max-w-44!" maxlength="20" />

          <span class="ml-auto min-w-0 text-[11px] text-(--el-text-color-placeholder)">
            分组 · {{ group.items.length }} 个子菜单
          </span>

          <div class="flex shrink-0 items-center gap-0.5">
            <ElButton
              text
              size="small"
              class="px-1!"
              :disabled="groupIndex === 0"
              aria-label="分组上移"
              @click="moveGroup(groupIndex, -1)"
            >
              <UIcon name="i-lucide-arrow-up" class="h-3.5 w-3.5" />
            </ElButton>
            <ElButton
              text
              size="small"
              class="px-1!"
              :disabled="groupIndex === menuEditGroups.length - 1"
              aria-label="分组下移"
              @click="moveGroup(groupIndex, 1)"
            >
              <UIcon name="i-lucide-arrow-down" class="h-3.5 w-3.5" />
            </ElButton>
          </div>
        </div>

        <!-- 子菜单列表 -->
        <div class="mt-3 space-y-1.5 md:pl-6">
          <div
            v-for="(item, index) in group.items"
            :key="item.path"
            class="flex flex-wrap items-center gap-2 rounded-lg border border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/40 px-2.5 py-1.5"
          >
            <AdminMenuIconPicker :icon="item.icon" @apply="item.icon = $event" />

            <ElInput v-model="item.title" size="small" class="max-w-40!" maxlength="40" />
            <span class="ml-auto min-w-0 truncate text-[11px] text-(--el-text-color-placeholder)">
              {{ item.path }}
            </span>

            <div class="flex shrink-0 items-center gap-0.5">
              <ElButton
                text
                size="small"
                class="px-1!"
                :disabled="index === 0"
                aria-label="上移"
                @click="moveMenuItem(group, index, -1)"
              >
                <UIcon name="i-lucide-arrow-up" class="h-3.5 w-3.5" />
              </ElButton>
              <ElButton
                text
                size="small"
                class="px-1!"
                :disabled="index === group.items.length - 1"
                aria-label="下移"
                @click="moveMenuItem(group, index, 1)"
              >
                <UIcon name="i-lucide-arrow-down" class="h-3.5 w-3.5" />
              </ElButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
