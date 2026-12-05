import { listAlbums, listCategories, listPublishedArticleIndex, listTags } from '../utils/content';

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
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
 */
export default defineEventHandler((event) => {
  const base = useRuntimeConfig(event).public.siteUrl.replace(/\/+$/, '');
  const articles = listPublishedArticleIndex();
  const categories = listCategories();
  const tags = listTags();
  const albums = listAlbums();

  const entries: SitemapEntry[] = [
    { loc: '/', changefreq: 'daily', priority: 1.0 },
    { loc: '/articles', changefreq: 'daily', priority: 0.9 },
    { loc: '/categories', changefreq: 'weekly', priority: 0.6 },
    { loc: '/tags', changefreq: 'weekly', priority: 0.6 },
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
    });
  }
  for (const category of categories) {
    entries.push({ loc: `/categories/${category.slug}`, changefreq: 'weekly', priority: 0.6 });
  }
  for (const tag of tags) {
    entries.push({ loc: `/tags/${tag.slug}`, changefreq: 'weekly', priority: 0.5 });
  }
  for (const album of albums) {
    entries.push({ loc: `/albums/${album.id}`, changefreq: 'monthly', priority: 0.5 });
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(
      (entry) =>
        `  <url>\n    <loc>${escapeXml(base + entry.loc)}</loc>` +
        (entry.lastmod ? `\n    <lastmod>${entry.lastmod}</lastmod>` : '') +
        (entry.changefreq ? `\n    <changefreq>${entry.changefreq}</changefreq>` : '') +
        (entry.priority !== undefined ? `\n    <priority>${entry.priority.toFixed(1)}</priority>` : '') +
        `\n  </url>`,
    ),
    '</urlset>',
  ].join('\n');

  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8');
  setHeader(event, 'Cache-Control', 'public, max-age=1800, stale-while-revalidate=600');
  return xml;
});
