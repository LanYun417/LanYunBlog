import { getSiteSettings, listPublishedArticleIndex } from '../utils/content';

/** 单篇 feed 条目的正文摘要：转义 + 截断，避免整篇 HTML 进订阅源 */
function escapeXml(value: string): string {
  const entities: Array<[RegExp, string]> = [
    [/&/g, '&' + 'amp;'],
    [/</g, '&' + 'lt;'],
    [/>/g, '&' + 'gt;'],
    [/"/g, '&' + 'quot;'],
    [/'/g, '&' + 'apos;'],
  ];
  return entities.reduce((text, [pattern, entity]) => text.replace(pattern, entity), value);
}

function toRfc822(value?: string | null): string {
  const date = value ? new Date(value.replace(' ', 'T')) : new Date();
  return (Number.isNaN(date.getTime()) ? new Date() : date).toUTCString();
}

/**
 * RSS 2.0 feed：取最近 20 篇已发布文章。
 * 修改 nuxt.config 的 app.head 引用后，页面 <head> 会自动带上订阅入口。
 */
export default defineEventHandler((event) => {
  const base = useRuntimeConfig(event).public.siteUrl.replace(/\/+$/, '');
  const site = getSiteSettings();
  const articles = listPublishedArticleIndex().slice(0, 20);
  const channelTitle = site.name || site.title || 'lyblog';
  const channelLink = `${base}/`;
  const channelDescription = site.description || '最新文章更新';

  const items = articles
    .map((article) => {
      const link = `${base}/articles/${article.slug}`;
      const pubDate = toRfc822(article.publishedAt);
      const summary = article.summary || article.title;
      return [
        '    <item>',
        `      <title>${escapeXml(article.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        ...(article.categoryName ? [`      <category>${escapeXml(article.categoryName)}</category>`] : []),
        ...(article.author ? [`      <author>${escapeXml(article.author)}</author>`] : []),
        `      <description>${escapeXml(summary)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(channelTitle)}</title>`,
    `    <link>${escapeXml(channelLink)}</link>`,
    `    <description>${escapeXml(channelDescription)}</description>`,
    '    <language>zh-CN</language>',
    `    <lastBuildDate>${toRfc822()}</lastBuildDate>`,
    '    <atom:link href="' + escapeXml(`${base}/rss.xml`) + '" rel="self" type="application/rss+xml" />',
    items,
    '  </channel>',
    '</rss>',
  ].join('\n');

  setHeader(event, 'Content-Type', 'application/rss+xml; charset=utf-8');
  setHeader(event, 'Cache-Control', 'public, max-age=1800, stale-while-revalidate=600');
  return xml;
});
