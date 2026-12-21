/**
 * 后台菜单自定义设置的存取与规范化（存 settings 表 key=adminMenu）。
 *
 * 只允许对默认菜单做三件事：分组内排序、重命名、更换图标；
 * 未知 path / 非法值一律静默丢弃，保证菜单演进后旧配置不会污染渲染。
 */
import { ADMIN_MENU_PATHS, type AdminMenuItemOverride, type AdminMenuSettings } from '#shared/utils/adminMenu';
import { readSetting, writeSetting } from './db';

const SETTINGS_KEY = 'adminMenu';
const MAX_TITLE = 40;
const MAX_ICON = 100;
const MAX_OVERRIDES = 50;

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** 读取并规范化：只认已知 path；order 去重后补齐为完整排列 */
export function getAdminMenuSettings(): AdminMenuSettings {
  const raw = readSetting<Partial<AdminMenuSettings> | undefined>(SETTINGS_KEY, undefined);
  const known = new Set(ADMIN_MENU_PATHS);
  const overrides: Record<string, AdminMenuItemOverride> = {};

  if (raw && typeof raw === 'object' && raw.overrides && typeof raw.overrides === 'object') {
    let count = 0;
    for (const [path, value] of Object.entries(raw.overrides as Record<string, unknown>)) {
      if (count >= MAX_OVERRIDES || !known.has(path) || !value || typeof value !== 'object') continue;
      const item = value as { title?: unknown; icon?: unknown };
      const title = cleanText(item.title, MAX_TITLE);
      const icon = cleanText(item.icon, MAX_ICON);
      if (!title && !icon) continue;
      overrides[path] = { ...(title ? { title } : {}), ...(icon ? { icon } : {}) };
      count += 1;
    }
  }

  const seen = new Set<string>();
  const order: string[] = [];
  const rawOrder = raw && typeof raw === 'object' && Array.isArray(raw.order) ? raw.order : [];
  for (const path of rawOrder) {
    if (typeof path !== 'string' || !known.has(path) || seen.has(path)) continue;
    seen.add(path);
    order.push(path);
  }
  for (const path of ADMIN_MENU_PATHS) {
    if (!seen.has(path)) order.push(path);
  }

  return { overrides, order };
}

/** 校验并写入；返回规范化后的结果 */
export function writeAdminMenuSettings(input: unknown): AdminMenuSettings {
  const known = new Set(ADMIN_MENU_PATHS);
  const body = (input && typeof input === 'object' ? input : {}) as { overrides?: unknown; order?: unknown };
  const overrides: Record<string, AdminMenuItemOverride> = {};

  if (body.overrides && typeof body.overrides === 'object' && !Array.isArray(body.overrides)) {
    let count = 0;
    for (const [path, value] of Object.entries(body.overrides as Record<string, unknown>)) {
      if (count >= MAX_OVERRIDES || !known.has(path) || !value || typeof value !== 'object') continue;
      const item = value as { title?: unknown; icon?: unknown };
      const title = cleanText(item.title, MAX_TITLE);
      const icon = cleanText(item.icon, MAX_ICON);
      if (!title && !icon) continue;
      overrides[path] = { ...(title ? { title } : {}), ...(icon ? { icon } : {}) };
      count += 1;
    }
  }

  const seen = new Set<string>();
  const order: string[] = [];
  const rawOrder = Array.isArray(body.order) ? body.order : [];
  for (const path of rawOrder) {
    if (typeof path !== 'string' || !known.has(path) || seen.has(path)) continue;
    seen.add(path);
    order.push(path);
  }
  for (const path of ADMIN_MENU_PATHS) {
    if (!seen.has(path)) order.push(path);
  }

  const settings: AdminMenuSettings = { overrides, order };
  writeSetting(SETTINGS_KEY, settings);
  return settings;
}
