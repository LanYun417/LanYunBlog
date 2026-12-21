import type { AuthorSettings, SiteSettings } from '#shared/types/blog';

interface SettingsInput {
  site?: Partial<SiteSettings>;
  author?: Partial<AuthorSettings>;
}

const SITE_TEXT_FIELDS: Array<Exclude<keyof SiteSettings, 'articleTypewriter' | 'typewriterSpeed'>> = [
  'name',
  'title',
  'banner',
  'logo',
  'favicon',
  'keywords',
  'description',
  'footerText',
  'icp',
  'icpIcon',
  'startDate',
  'globalJs',
  'globalCss',
];

const AUTHOR_TEXT_FIELDS: Array<Exclude<keyof AuthorSettings, 'socials'>> = [
  'nickname',
  'avatar',
  'bio',
  'email',
  'wechat',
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
  if (typeof input.articleTypewriter === 'boolean') next.articleTypewriter = input.articleTypewriter;
  if (typeof input.typewriterSpeed === 'number' && Number.isFinite(input.typewriterSpeed)) {
    next.typewriterSpeed = Math.min(3000, Math.max(100, Math.round(input.typewriterSpeed)));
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
    const siteLimits: Array<[keyof SiteSettings, number, string]> = [
      ['name', 60, '站点名称'],
      ['title', 120, '站点标题'],
      ['description', 300, '站点描述'],
      ['keywords', 300, '关键词'],
      ['footerText', 200, '页脚文案'],
      ['icp', 60, '备案号'],
      ['icpIcon', 300, '备案图标地址'],
      ['startDate', 20, '建站日期'],
      ['banner', 300, '背景图地址'],
      ['logo', 300, 'Logo 地址'],
      ['favicon', 300, '图标地址'],
    ];
    for (const [field, max, label] of siteLimits) assertLength(String(site[field] ?? ''), max, label);
    writeSetting('site', site);
  }

  if (body.author) {
    const author = pickAuthor(body.author, getAuthor());
    const authorLimits: Array<[keyof AuthorSettings, number, string]> = [
      ['nickname', 40, '昵称'],
      ['bio', 300, '个性签名'],
      ['email', 120, '邮箱'],
      ['wechat', 60, '微信号'],
      ['avatar', 300, '头像地址'],
      ['github', 300, 'GitHub 地址'],
      ['twitter', 300, 'Twitter 地址'],
      ['weibo', 300, '微博地址'],
    ];
    for (const [field, max, label] of authorLimits) assertLength(String(author[field] ?? ''), max, label);
    for (const item of author.socials) {
      assertLength(item.name, 40, '社交名称');
      assertLength(item.url, 300, '社交链接');
    }
    writeSetting('author', author);
  }

  return ok({ site: getSiteSettings(), author: getAuthor() });
});
