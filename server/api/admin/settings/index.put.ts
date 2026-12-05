import type { AuthorSettings, SiteSettings } from '#shared/types/blog';

interface SettingsInput {
  site?: Partial<SiteSettings>;
  author?: Partial<AuthorSettings>;
}

const SITE_TEXT_FIELDS: Array<keyof SiteSettings> = [
  'name',
  'title',
  'banner',
  'logo',
  'favicon',
  'keywords',
  'description',
  'footerText',
  'icp',
  'startDate',
  'globalJs',
  'globalCss',
];

const AUTHOR_TEXT_FIELDS: Array<keyof AuthorSettings> = [
  'nickname',
  'avatar',
  'bio',
  'email',
  'github',
  'twitter',
  'weibo',
];

/** 只接受白名单字段，避免前端把任意键写进设置表 */
function pickSite(input: Partial<SiteSettings>, base: SiteSettings): SiteSettings {
  const next = { ...base };
  for (const field of SITE_TEXT_FIELDS) {
    const value = input[field];
    if (typeof value === 'string') next[field] = value;
  }
  return next;
}

function pickAuthor(input: Partial<AuthorSettings>, base: AuthorSettings): AuthorSettings {
  const next = { ...base };
  for (const field of AUTHOR_TEXT_FIELDS) {
    const value = input[field];
    if (typeof value === 'string') next[field] = value;
  }
  if (Array.isArray(input.socials)) {
    next.socials = input.socials
      .filter((item) => item && typeof item.url === 'string' && typeof item.name === 'string')
      .slice(0, 12)
      .map((item) => ({ name: item.name, icon: item.icon ?? '', url: item.url }));
  }
  return next;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const body = await readJson<SettingsInput>(event);

  if (body.site) {
    const site = pickSite(body.site, getSiteSettings());
    for (const field of ['globalJs', 'globalCss'] as const) {
      assertLength(site[field], 100_000, field === 'globalJs' ? '全局脚本' : '全局样式');
    }
    writeSetting('site', site);
  }

  if (body.author) {
    writeSetting('author', pickAuthor(body.author, getAuthor()));
  }

  return { site: getSiteSettings(), author: getAuthor() };
});
