/**
 * 社交方式（联系方式）统一口径。
 *
 * 后台「关于我」里填了邮箱 / 微信 / GitHub / 微博 / X，
 * 客户端各处（首页横幅、侧栏作者卡、关于页）都从这里取同一份列表，
 * 避免「配置了三个，横幅只显示两个」这类前后台不一致。
 *
 * - 邮箱、微信：点击复制到剪贴板；
 * - GitHub、微博、X：跳转外链（新窗口打开）。
 */
import type { AuthorSettings } from '#shared/types/blog';

export interface SocialContact {
  /** 唯一标识（用于 v-for key） */
  key: string;
  /** 展示名称 */
  label: string;
  /** 图标（lucide） */
  icon: string;
  /** 展示值 */
  value: string;
  /** true = 点击复制；false = 跳转外链 */
  copy: boolean;
  /** 外链地址（非复制型才有） */
  href?: string;
}

/** 社交方式定义（顺序即展示顺序） */
const SOCIAL_DEFINITIONS: Array<{
  key: keyof Pick<AuthorSettings, 'email' | 'wechat' | 'github' | 'weibo' | 'twitter'>;
  label: string;
  icon: string;
  copy: boolean;
}> = [
  { key: 'email', label: '邮箱', icon: 'i-lucide-mail', copy: true },
  { key: 'wechat', label: '微信', icon: 'i-lucide-message-circle', copy: true },
  { key: 'github', label: 'GitHub', icon: 'i-lucide-github', copy: false },
  { key: 'weibo', label: '微博', icon: 'i-lucide-message-circle', copy: false },
  { key: 'twitter', label: 'X', icon: 'i-lucide-at-sign', copy: false },
];

/** 按作者设置生成社交方式列表（未填写的自动跳过） */
export function buildSocialContacts(author?: AuthorSettings | null): SocialContact[] {
  if (!author) return [];
  const list: SocialContact[] = [];
  for (const definition of SOCIAL_DEFINITIONS) {
    const value = (author[definition.key] ?? '').trim();
    if (!value) continue;
    list.push({
      key: definition.key,
      label: definition.label,
      icon: definition.icon,
      value,
      copy: definition.copy,
      href: definition.copy ? undefined : value,
    });
  }
  return list;
}
