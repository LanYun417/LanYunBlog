import type { Article, ArticleSummary, AuthorSettings, SiteSettings } from '#shared/types/blog';

interface PageSeoOptions {
  /** 完整标题（站点模板会自动追加「· 站名」，此处不要重复拼） */
  title: MaybeRefOrGetter<string>;
  description?: MaybeRefOrGetter<string | undefined>;
  /** 站点根相对路径，用于 canonical 与 og:url */
  path: MaybeRefOrGetter<string>;
  /** 分享图（相对路径会基于 siteUrl 转绝对地址） */
  image?: MaybeRefOrGetter<string | undefined>;
  type?: 'website' | 'article' | 'profile' | 'book' | 'video';
  siteName?: MaybeRefOrGetter<string | undefined>;
  publishedTime?: MaybeRefOrGetter<string | null | undefined>;
  modifiedTime?: MaybeRefOrGetter<string | null | undefined>;
  tags?: MaybeRefOrGetter<string[] | undefined>;
  /** 首页等标题已是完整语义的场景：关掉站点模板的后缀追加 */
  titleSuffix?: boolean;
  /** 注入 JSON-LD 节点（经 useSchemaOrg 并入官方 @graph，自动去重） */
  jsonLd?: MaybeRefOrGetter<Array<Record<string, unknown>> | undefined>;
}

/** 基于 siteUrl 配置生成绝对地址， canonical / og / JSON-LD 共用 */
export function useSeoUrl(): (path?: string) => string {
  const { siteUrl } = useRuntimeConfig().public;
  const base = siteUrl.replace(/\/+$/, '');
  return (path?: string) => {
    if (!path) return `${base}/`;
    if (/^https?:\/\//i.test(path)) return path;
    return new URL(path, `${base}/`).href;
  };
}

/**
 * 页面级 SEO 注入：标题/描述/OG/Twitter/canonical + 可选 JSON-LD。
 * robots 规则交给 @nuxtjs/robots（routeRules 统一管控），这里不重复设置。
 */
export function usePageSeo(options: PageSeoOptions): void {
  const abs = useSeoUrl();

  const title = computed(() => toValue(options.title));
  const description = computed(() => toValue(options.description));
  const path = computed(() => toValue(options.path));
  const image = computed(() => toValue(options.image));
  const siteName = computed(() => toValue(options.siteName));
  const publishedTime = computed(() => toValue(options.publishedTime));
  const modifiedTime = computed(() => toValue(options.modifiedTime));
  const tags = computed(() => toValue(options.tags));
  const jsonLd = computed(() => toValue(options.jsonLd));

  const url = computed(() => abs(path.value));
  const imageUrl = computed(() => (image.value ? abs(image.value) : undefined));

  useSeoMeta({
    title,
    description,
    ogTitle: title,
    ogDescription: description,
    ogUrl: url,
    ogImage: imageUrl,
    ogType: options.type ?? 'website',
    ogSiteName: siteName,
    ogLocale: 'zh_CN',
    twitterCard: computed(() => (imageUrl.value ? 'summary_large_image' : 'summary')),
    twitterTitle: title,
    twitterDescription: description,
    twitterImage: imageUrl,
    articlePublishedTime: publishedTime,
    articleModifiedTime: modifiedTime,
    articleTag: tags,
  });

  useHead({
    // 站点模板默认会追加「· 站名」，标题已自足的页面显式关掉
    ...(options.titleSuffix === false ? { titleTemplate: '%s' as const } : {}),
    link: computed(() => {
      const links: Array<{ rel: string; href: string }> = [{ rel: 'canonical', href: url.value }];
      if (imageUrl.value) links.push({ rel: 'image', href: imageUrl.value });
      return links;
    }),
  });

  // 结构化数据并入 schema-org 的官方 @graph（同 @id 自动合并，避免重复实体）
  if (options.jsonLd !== undefined) {
    useSchemaOrg(computed(() => jsonLd.value ?? []));
  }
}

/** 面包屑结构化数据 */
export function breadcrumbJsonLd(abs: (path?: string) => string, items: Array<{ name: string; path: string }>) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: abs(item.path),
    })),
  };
}

/** 文章结构化数据 */
export function articleJsonLd(
  abs: (path?: string) => string,
  article:
    | Pick<
        Article,
        'title' | 'slug' | 'summary' | 'cover' | 'publishedAt' | 'updatedAt' | 'author' | 'tags' | 'content'
      >
    | ArticleSummary,
  siteName: string,
) {
  const url = abs(`/articles/${article.slug}`);
  const tagList = tagNames(article.tags);
  // 正文纯文字数（去掉 HTML 标签与实体），用于结构化数据 wordCount
  const plainText = (article as Article).content?.replace(/<[^>]+>/g, '').trim() ?? '';
  return {
    '@type': 'BlogPosting',
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    headline: article.title,
    description: article.summary || article.title,
    image: article.cover ? abs(article.cover) : undefined,
    url,
    datePublished: article.publishedAt || undefined,
    dateModified: (article as Article).updatedAt || article.publishedAt || undefined,
    author: { '@type': 'Person', name: article.author || siteName },
    publisher: { '@type': 'Organization', name: siteName, logo: { '@type': 'ImageObject', url: abs('/logo.svg') } },
    // 增强字段：分类归属、关键词、字数（利于 Google 富媒体摘要与内容理解）
    articleSection: article.categoryName || undefined,
    keywords: tagList.length ? tagList.join(', ') : undefined,
    wordCount: plainText ? plainText.length : undefined,
    inLanguage: 'zh-CN',
  };
}

/** 首页：站点信息（含站内搜索动作）+ 作者；WebSite 用 @id 与 schema-org 自动节点合并 */
export function websiteJsonLd(abs: (path?: string) => string, site: SiteSettings | undefined, author?: AuthorSettings) {
  const name = site?.name || site?.title || 'lyblog';
  const indexUrl = abs('/');
  return [
    {
      '@id': `${indexUrl}#website`,
      '@type': 'WebSite',
      name,
      alternateName: site?.title,
      url: indexUrl,
      description: site?.description,
      inLanguage: 'zh-CN',
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${abs('/')}?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@id': `${indexUrl}#person`,
      '@type': 'Person',
      name: author?.nickname || name,
      url: abs('/about'),
      image: author?.avatar ? abs(author.avatar) : undefined,
      description: author?.bio,
      sameAs: author?.socials?.filter((item) => item.url).map((item) => item.url) || undefined,
    },
  ];
}

/** 集合页（列表/分类/标签）结构化数据 */
export function collectionPageJsonLd(
  name: string,
  description?: string,
  items?: Array<{ name: string; path: string }>,
  abs?: (path?: string) => string,
) {
  return {
    '@type': 'CollectionPage',
    name,
    description: description || undefined,
    inLanguage: 'zh-CN',
    // 有实际条目时输出 ListItem（利于 Google 理解列表页内容结构）
    mainEntity:
      items?.length && abs
        ? {
            '@type': 'ItemList',
            numberOfItems: items.length,
            itemListElement: items.map((item, index) => ({
              '@type': 'ListItem',
              position: index + 1,
              name: item.name,
              url: abs(item.path),
            })),
          }
        : undefined,
  };
}

/** 分类 / 标签结构化数据 */
export function taxonomyJsonLd(type: 'Category' | 'UserDefinedTag', name: string, description?: string) {
  return {
    '@type': type,
    name,
    description: description || undefined,
  };
}

/** 相册集合结构化数据 */
export function galleryJsonLd(
  name: string,
  items: Array<{ title: string; image: string }>,
  abs: (path?: string) => string,
) {
  return {
    '@type': 'ImageGallery',
    name,
    associatedMedia: items.map((item) => ({
      '@type': 'ImageObject',
      caption: item.title,
      contentUrl: abs(item.image),
    })),
  };
}

/** 关于页结构化数据 */
export function profilePageJsonLd(abs: (path?: string) => string, author?: AuthorSettings, siteName?: string) {
  return {
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person',
      name: author?.nickname || siteName || '站长',
      image: author?.avatar ? abs(author.avatar) : undefined,
      description: author?.bio,
      email: author?.email || undefined,
      sameAs: author?.socials?.filter((item) => item.url).map((item) => item.url) || undefined,
    },
    inLanguage: 'zh-CN',
  };
}

/** 标签名称列表（供文章页 articleTag 使用） */
export function tagNames(tags: Array<{ name: string }> | undefined): string[] {
  return (tags ?? []).map((tag) => tag.name);
}
