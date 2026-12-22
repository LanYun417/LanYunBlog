/**
 * 后台菜单自定义设置的存取与规范化（存 settings 表 key=adminMenu）。
 *
 * 允许：菜单项分组内排序 / 重命名 / 更换图标；分组（子菜单父级）排序 / 重命名 / 更换图标。
 * 未知 path / 分组 / 非法值一律静默丢弃，保证菜单演进后旧配置不会污染渲染。
 */
import {
  ADMIN_MENU_GROUP_KEYS,
  ADMIN_MENU_PATHS,
  type AdminMenuItemOverride,
  type AdminMenuGroupOverride,
  type AdminMenuSettings,
} from '#shared/utils/adminMenu';
import { readSetting, writeSetting } from './db';

const SETTINGS_KEY = 'adminMenu';
const MAX_TITLE = 40;
const MAX_ICON = 100;
const MAX_OVERRIDES = 50;
const MAX_GROUP_OVERRIDES = 20;

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** 收集 item 覆盖（get / write 共用） */
function collectOverrides(source: unknown, known: Set<string>, limit: number): Record<string, AdminMenuItemOverride> {
  const overrides: Record<string, AdminMenuItemOverride> = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return overrides;
  let count = 0;
  for (const [path, value] of Object.entries(source as Record<string, unknown>)) {
    if (count >= limit || !known.has(path) || !value || typeof value !== 'object') continue;
    const item = value as { title?: unknown; icon?: unknown };
    const title = cleanText(item.title, MAX_TITLE);
    const icon = cleanText(item.icon, MAX_ICON);
    if (!title && !icon) continue;
    overrides[path] = { ...(title ? { title } : {}), ...(icon ? { icon } : {}) };
    count += 1;
  }
  return overrides;
}

/** 收集分组覆盖（以默认分组标题为标识） */
function collectGroupOverrides(
  source: unknown,
  known: Set<string>,
  limit: number,
): Record<string, AdminMenuGroupOverride> {
  const groupOverrides: Record<string, AdminMenuGroupOverride> = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return groupOverrides;
  let count = 0;
  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    if (count >= limit || !known.has(key) || !value || typeof value !== 'object') continue;
    const item = value as { title?: unknown; icon?: unknown };
    const title = cleanText(item.title, MAX_TITLE);
    const icon = cleanText(item.icon, MAX_ICON);
    if (!title && !icon) continue;
    groupOverrides[key] = { ...(title ? { title } : {}), ...(icon ? { icon } : {}) };
    count += 1;
  }
  return groupOverrides;
}

/** 收集顺序数组：去重 + 只认已知值 + 缺失的按默认顺序补齐 */
function collectOrder(rawOrder: unknown, known: Set<string>, defaults: string[]): string[] {
  const seen = new Set<string>();
  const order: string[] = [];
  for (const value of Array.isArray(rawOrder) ? rawOrder : []) {
    if (typeof value !== 'string' || !known.has(value) || seen.has(value)) continue;
    seen.add(value);
    order.push(value);
  }
  for (const value of defaults) {
    if (!seen.has(value)) order.push(value);
  }
  return order;
}

/** 读取并规范化：只认已知 path / 分组；顺序去重后补齐为完整排列 */
export function getAdminMenuSettings(): AdminMenuSettings {
  const raw = readSetting<Partial<AdminMenuSettings> | undefined>(SETTINGS_KEY, undefined);
  const known = new Set(ADMIN_MENU_PATHS);
  const knownGroups = new Set(ADMIN_MENU_GROUP_KEYS);

  const overrides = collectOverrides(raw?.overrides, known, MAX_OVERRIDES);
  const order = collectOrder(raw?.order, known, ADMIN_MENU_PATHS);
  const groupOverrides = collectGroupOverrides(raw?.groupOverrides, knownGroups, MAX_GROUP_OVERRIDES);
  const groupOrder = collectOrder(raw?.groupOrder, knownGroups, ADMIN_MENU_GROUP_KEYS);

  return { overrides, order, groupOrder, groupOverrides };
}

/** 校验并写入；返回规范化后的结果 */
export function writeAdminMenuSettings(input: unknown): AdminMenuSettings {
  const known = new Set(ADMIN_MENU_PATHS);
  const knownGroups = new Set(ADMIN_MENU_GROUP_KEYS);
  const body = (input && typeof input === 'object' ? input : {}) as {
    overrides?: unknown;
    order?: unknown;
    groupOrder?: unknown;
    groupOverrides?: unknown;
  };

  const overrides = collectOverrides(body.overrides, known, MAX_OVERRIDES);
  const order = collectOrder(body.order, known, ADMIN_MENU_PATHS);
  const groupOverrides = collectGroupOverrides(body.groupOverrides, knownGroups, MAX_GROUP_OVERRIDES);
  const groupOrder = collectOrder(body.groupOrder, knownGroups, ADMIN_MENU_GROUP_KEYS);

  const settings: AdminMenuSettings = { overrides, order, groupOrder, groupOverrides };
  writeSetting(SETTINGS_KEY, settings);
  return settings;
}
