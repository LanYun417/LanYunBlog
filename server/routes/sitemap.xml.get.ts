import { listCategories, listPublishedArticleIndex, listTags } from '../utils/content';

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
  /** 页面对应的分享图（写入 image 扩展，利于图片搜索收录） */
  image?: string;
  imageTitle?: string;
}

// XML 实体用拼接构造，避免源码里出现字面量实体序列
const XML_ENTITIES: Array<[RegExp, string]> = [
  [/&/g, '&' + 'amp;'],
  [/</g, '&' + 'lt;'],
  [/>/g, '&' + 'gt;'],
  [/"/g, '&' + 'quot;'],
  [/'/g, '&' + 'apos;'],
];

function escapeXml(value: string): string {
  return XML_ENTITIES.reduce((text, [pattern, entity]) => text.replace(pattern, entity), value);
}

function toIso(value?: string | null): string | undefined {
  if (!value) return undefined;
  const date = new Date(value.replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/**
 * 动态 sitemap：内容全部来自 SQLite，发布文章后即时生效，无需重新构建。
 * 后台 /admin 与 /api 不进入清单（同时由 robots.txt 拦截）。
 * 只收真正存在的路由：/tags 与 /articles 已 301 合并、相册无详情页，均不列入。
 */
export default defineEventHandler((event) => {
  const base = useRuntimeConfig(event).public.siteUrl.replace(/\/+$/, '');
  const articles = listPublishedArticleIndex();
  const categories = listCategories();
  const tags = listTags();

  const entries: SitemapEntry[] = [
    { loc: '/', changefreq: 'daily', priority: 1.0 },
    { loc: '/categories', changefreq: 'weekly', priority: 0.6 },
    { loc: '/albums', changefreq: 'weekly', priority: 0.6 },
    { loc: '/links', changefreq: 'monthly', priority: 0.5 },
    { loc: '/about', changefreq: 'monthly', priority: 0.5 },
  ];

  for (const article of articles) {
    entries.push({
      loc: `/articles/${article.slug}`,
      lastmod: toIso(article.updatedAt),
      changefreq: 'weekly',
      priority: article.isTop ? 0.9 : 0.8,
      image: article.cover || undefined,
      imageTitle: article.title,
    });
  }
  for (const category of categories) {
    entries.push({ loc: `/categories/${category.slug}`, changefreq: 'weekly', priority: 0.6 });
  }
  for (const tag of tags) {
    entries.push({ loc: `/tags/${tag.slug}`, changefreq: 'weekly', priority: 0.5 });
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries.map((entry) => {
      const lines = [
        '  <url>',
        `    <loc>${escapeXml(base + entry.loc)}</loc>`,
        entry.lastmod ? `    <lastmod>${entry.lastmod}</lastmod>` : '',
        entry.changefreq ? `    <changefreq>${entry.changefreq}</changefreq>` : '',
        entry.priority !== undefined ? `    <priority>${entry.priority.toFixed(1)}</priority>` : '',
        entry.image
          ? [
              '    <image:image>',
              `      <image:loc>${escapeXml(/^https?:\/\//i.test(entry.image) ? entry.image : base + entry.image)}</image:loc>`,
              entry.imageTitle ? `      <image:title>${escapeXml(entry.imageTitle)}</image:title>` : '',
              '    </image:image>',
            ].join('\n')
          : '',
        '  </url>',
      ];
      return lines.filter(Boolean).join('\n');
    }),
    '</urlset>',
  ].join('\n');

  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8');
  setHeader(event, 'Cache-Control', 'public, max-age=1800, stale-while-revalidate=600');
  return xml;
});
