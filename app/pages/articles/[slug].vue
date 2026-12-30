<script setup lang="ts">
import hljs from 'highlight.js/lib/core';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import go from 'highlight.js/lib/languages/go';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';
import rust from 'highlight.js/lib/languages/rust';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import { useArticleDetailApi } from '~/api';
import { renderMathInHtml } from '~/utils/mathHtml';
import 'katex/dist/katex.min.css';

/** 只注册常用语言，避免把整个 highlight.js 打进客户端包 */
const HIGHLIGHT_LANGUAGES: Record<string, Parameters<typeof hljs.registerLanguage>[1]> = {
  bash,
  css,
  go,
  javascript,
  js: javascript,
  json,
  python,
  rust,
  sql,
  ts: typescript,
  typescript,
  xml,
  html: xml,
  yaml,
};
for (const [name, language] of Object.entries(HIGHLIGHT_LANGUAGES)) hljs.registerLanguage(name, language);

const route = useRoute();

const slug = computed(() => String(route.params.slug));

const { data, error } = await useArticleDetailApi(() => slug.value);

const { data: siteData } = await useSiteContext();

if (error.value) {
  throw createError({ statusCode: 404, statusMessage: '文章不存在', fatal: true });
}

const article = computed(() => data.value?.article);

/** 阅读进度与活跃时长上报，会话内幂等，不影响正文渲染 */
useReadingBehavior(() => article.value?.slug ?? slug.value);

/**

 * 从正文 HTML 里抽出 h2/h3 生成目录，同时补上锚点 id。

 * 解析与渲染放在同一个 computed 中，保证 SSR 与客户端结果一致。

 */

const parsed = computed(() => {
  const html = article.value?.content ?? '';

  const headings: Array<{ id: string; text: string; level: number }> = [];

  let index = 0;

  const output = html.replace(
    /<(h2|h3)([^>]*)>([\s\S]*?)<\/\1>/gi,

    (match, tag: string, attrs: string, inner: string) => {
      const text = inner.replace(/<[^>]+>/g, '').trim();

      if (!text) return match;

      const id = `h-${index++}`;

      headings.push({ id, text, level: tag.toLowerCase() === 'h2' ? 2 : 3 });

      const cleaned = attrs.replace(/\sid="[^"]*"/g, '');

      return `<${tag}${cleaned} id="${id}">${inner}</${tag}>`;
    },
  );

  return { html: renderMathInHtml(output), headings };
});

const siteName = computed(() => siteData.value?.site?.name || siteData.value?.site?.title || '蓝云博客');

const abs = useSeoUrl();

usePageSeo({
  title: () => article.value?.title || '文章',

  description: () => article.value?.summary || '',

  path: () => `/articles/${article.value?.slug ?? slug.value}`,

  image: () => article.value?.cover || siteData.value?.site?.banner || '/background.webp',

  type: 'article',

  siteName,

  publishedTime: () => article.value?.publishedAt,

  modifiedTime: () => article.value?.updatedAt,

  tags: () => tagNames(article.value?.tags),

  jsonLd: () => {
    const current = article.value;

    if (!current) return undefined;

    return [
      articleJsonLd(abs, current, siteName.value),

      breadcrumbJsonLd(abs, [
        { name: '首页', path: '/' },

        { name: '文章', path: '/' },

        ...(current.categoryName ? [{ name: current.categoryName, path: `/categories/${current.categorySlug}` }] : []),

        { name: current.title, path: `/articles/${current.slug}` },
      ]),
    ];
  },
});

const tocOpen = ref(false);

async function jumpTo(id: string): Promise<void> {
  tocOpen.value = false;
  await nextTick();
  document.getElementById(id)?.scrollIntoView({ block: 'start' });
}

/**

 * 目录跟随滚动高亮：用 IntersectionObserver 而不是 scroll 事件，

 * 只观察标题元素，长文也不会产生高频计算。

 */

const activeHeading = ref('');

let headingObserver: IntersectionObserver | null = null;

function observeHeadings(): void {
  if (!import.meta.client) return;

  headingObserver?.disconnect();

  headingObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries

        .filter((entry) => entry.isIntersecting)

        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

      const top = visible[0];
      if (top) activeHeading.value = top.target.id;
    },

    { rootMargin: '-96px 0px -65% 0px' },
  );

  for (const heading of parsed.value.headings) {
    const element = document.getElementById(heading.id);

    if (element) headingObserver.observe(element);
  }
}

/** 代码块一键复制：正文渲染后给每个 pre 注入复制按钮（v-html 更新会重建 DOM，需每次重挂） */

function enhanceCodeBlocks(): void {
  const root = document.getElementById('article-content');

  if (!root) return;

  // 语法高亮：highlightElement 会读取 language-* class，未指定时自动识别；重复渲染不二次包裹
  root.querySelectorAll('pre code').forEach((block) => {
    const element = block as HTMLElement;
    if (element.classList.contains('hljs')) return;
    try {
      hljs.highlightElement(element);
    } catch {
      /* 高亮失败不影响代码展示与复制 */
    }
  });

  root.querySelectorAll('pre').forEach((pre) => {
    if (pre.querySelector('.code-copy-btn')) return;

    const button = document.createElement('button');

    button.type = 'button';

    button.className = 'code-copy-btn';

    button.textContent = '复制';

    button.setAttribute('aria-label', '复制代码');

    button.addEventListener('click', () => {
      const code = pre.querySelector('code')?.textContent ?? pre.textContent ?? '';

      const done = (): void => {
        button.textContent = '已复制';

        window.setTimeout(() => {
          button.textContent = '复制';
        }, 1500);
      };

      if (navigator.clipboard?.writeText) {
        navigator.clipboard

          .writeText(code)

          .then(done)

          .catch(() => fallbackCopy(code, done));
      } else {
        fallbackCopy(code, done);
      }
    });

    pre.appendChild(button);
  });
}

/** http 环境（非 localhost）没有 clipboard API，退回隐藏 textarea + execCommand */

function fallbackCopy(text: string, done: () => void): void {
  const textarea = document.createElement('textarea');

  textarea.value = text;

  textarea.style.position = 'fixed';

  textarea.style.opacity = '0';

  document.body.appendChild(textarea);

  textarea.select();

  try {
    document.execCommand('copy');

    done();
  } catch {
    /* 复制失败保持原样 */
  }

  textarea.remove();
}

/** 按站点设置决定是否播放打字机；完成后再挂目录观察与代码高亮/复制按钮 */
const typewriterEnabled = computed(() => siteData.value?.site?.articleTypewriter === true);
const typewriterSpeed = computed(() => siteData.value?.site?.typewriterSpeed ?? 600);

/** 禁用 JS 时不能让待播状态把正文藏住 */
useHead({ noscript: [{ innerHTML: '.typewriter-pending { opacity: 1 !important; }' }] });

const { play: playTypewriter, stop: stopTypewriter } = useArticleTypewriter(
  'article-content',
  typewriterEnabled,
  typewriterSpeed,
  () =>
    nextTick(() => {
      observeHeadings();
      enhanceCodeBlocks();
    }),
);

function prepareArticleContent(): void {
  nextTick(() => {
    const container = document.getElementById('article-content');
    if (!container) return;

    // CSS 兜底（0.3s）已经显现过正文，或系统开启减少动效：保留现成正文，不再清空重播。
    // 必须在移除 pending 类之前读计算样式，否则读到的永远是默认的 opacity: 1。
    const alreadyRevealed =
      container.classList.contains('typewriter-pending') && Number.parseFloat(getComputedStyle(container).opacity) >= 1;
    // 无论是否播放打字机，都要先移除待播隐藏类，防止关闭打字机时内容一直透明
    container.classList.remove('typewriter-pending');

    if (typewriterEnabled.value && !alreadyRevealed) {
      playTypewriter(parsed.value.html);
    } else {
      observeHeadings();
      enhanceCodeBlocks();
    }
  });
}

onMounted(prepareArticleContent);
watch([parsed, typewriterEnabled, typewriterSpeed], prepareArticleContent);

onBeforeUnmount(() => {
  headingObserver?.disconnect();
  stopTypewriter();
});

/** 修改时间：与发布时间不一致才展示（含同一天内的修改，展示到分钟） */

const updatedText = computed(() => {
  const updated = article.value?.updatedAt;

  if (!updated) return '';

  const published = article.value?.publishedAt || article.value?.createdAt;

  if (published && updated === published) return '';

  return formatDateTime(updated);
});

/** 正文图片灯箱：与相册一致，点击图片放大，左右键切换 */
const lightboxIndex = ref(-1);
const lightboxImages = ref<Array<{ src: string; alt: string }>>([]);

function onArticleImageClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof HTMLImageElement)) return;
  const root = document.getElementById('article-content');
  const images = Array.from(root?.querySelectorAll('img') ?? []);
  const index = images.indexOf(target);
  if (index < 0) return;
  event.preventDefault();
  lightboxImages.value = images.map((image) => ({ src: image.currentSrc || image.src, alt: image.alt || '' }));
  lightboxIndex.value = index;
}

/** 文章页容器：比站点默认 1248px 略宽，让正文阅读区更舒展 */
const articleContainerUi = { base: 'w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8' };

const metrics = computed(() => [
  { icon: 'i-lucide-calendar', text: formatDate(article.value?.publishedAt || article.value?.createdAt) },

  ...(updatedText.value ? [{ icon: 'i-lucide-history', text: `更新于 ${updatedText.value}` }] : []),

  { icon: 'i-lucide-eye', text: `${article.value?.views ?? 0} 次阅读` },

  { icon: 'i-lucide-user', text: article.value?.author || '站长' },
]);
</script>

<template>
  <article v-if="article">
    <!-- 阅读进度：GSAP ScrollTrigger 驱动 scaleX -->
    <div data-progress-bar class="reading-progress" aria-hidden="true" />

    <header class="relative isolate overflow-hidden bg-[#244468] pt-24 pb-9 text-white sm:pt-28 sm:pb-12">
      <div class="absolute inset-0 -z-10 overflow-hidden">
        <img
          v-if="article.cover || siteData?.site.banner"
          :src="article.cover || siteData?.site.banner"
          alt=""
          data-parallax="0.08"
          class="size-full object-cover"
        />
        <div
          class="absolute inset-0 bg-[linear-gradient(105deg,#081c37ed,#102b50ad_60%,#142f514a),linear-gradient(#081a33a8,transparent_65%)]"
        />
      </div>
      <UContainer :ui="articleContainerUi">
        <!-- 与下方内容区同宽同左内边距（p-5 sm:p-9 xl:p-12），让标题信息与正文始终左对齐 -->
        <div class="sm:pl-9 xl:pl-12" :class="{ 'mx-auto max-w-4xl': !parsed.headings.length }">
          <nav class="mb-5 flex items-center gap-2 text-sm text-white/85" aria-label="文章位置">
            <NuxtLink to="/#content" class="hover:underline">全部文章</NuxtLink>
            <template v-if="article.categorySlug">
              <UIcon name="i-lucide-chevron-right" class="size-4" />
              <NuxtLink :to="`/categories/${article.categorySlug}`" class="hover:underline">{{
                article.categoryName
              }}</NuxtLink>
            </template>
          </nav>
          <h1 class="max-w-4xl text-[26px] leading-snug font-bold text-balance sm:text-[36px]">{{ article.title }}</h1>
          <p
            v-if="article.summary"
            class="mt-3 max-w-3xl text-[15px] leading-relaxed text-pretty text-white/90 sm:text-base"
          >
            {{ article.summary }}
          </p>
          <div class="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-white/85">
            <span v-for="item in metrics" :key="item.icon" class="inline-flex items-center gap-1.5">
              <UIcon :name="item.icon" class="size-4" />{{ item.text }}
            </span>
          </div>
        </div>
      </UContainer>
    </header>

    <UContainer :ui="articleContainerUi" class="relative -mt-4 pb-14 sm:-mt-6 sm:pb-20">
      <div :class="{ 'mx-auto max-w-4xl': !parsed.headings.length }">
        <div
          class="blog-panel grid items-start gap-x-10 p-5 sm:p-9 xl:gap-x-12 xl:p-12"
          :class="{ 'lg:grid-cols-[minmax(0,1fr)_16rem]': parsed.headings.length }"
        >
          <aside v-if="parsed.headings.length" class="blog-sidebar min-w-0 lg:col-start-2 lg:row-start-1 lg:pt-1">
            <h2 class="hidden items-center gap-2 font-bold lg:flex">
              <UIcon name="i-lucide-list-tree" class="size-5 text-primary" />文章目录
            </h2>
            <button
              type="button"
              class="flex w-full items-center gap-2 pb-4 text-sm font-semibold lg:hidden"
              aria-controls="headings"
              :aria-expanded="tocOpen"
              @click="tocOpen = !tocOpen"
            >
              <UIcon name="i-lucide-list-tree" class="size-5 text-primary" />文章目录
              <UIcon name="i-lucide-chevron-down" class="ml-auto size-4" :class="{ 'rotate-180': tocOpen }" />
            </button>
            <ul
              id="headings"
              class="mb-5 border-l border-(--ly-card-border) lg:mt-4 lg:mb-0 lg:block"
              :class="{ hidden: !tocOpen }"
            >
              <li v-for="heading in parsed.headings" :key="heading.id">
                <button
                  type="button"
                  class="-ml-px w-full border-l-2 py-2 text-left leading-relaxed wrap-anywhere transition-colors hover:text-primary"
                  :class="[
                    heading.level === 3 ? 'pl-7 text-[13px]' : 'pl-3.5 text-sm',
                    activeHeading === heading.id
                      ? 'border-primary bg-primary/5 font-medium text-primary'
                      : 'border-transparent text-muted',
                  ]"
                  :aria-current="activeHeading === heading.id ? 'location' : undefined"
                  @click="jumpTo(heading.id)"
                >
                  {{ heading.text }}
                </button>
              </li>
            </ul>
          </aside>
          <div class="min-w-0">
            <div
              id="article-content"
              class="article-body"
              :class="{ 'typewriter-pending': typewriterEnabled }"
              @click="onArticleImageClick"
              v-html="parsed.html"
            />
            <div
              v-if="article.tags.length"
              class="mt-10 flex flex-wrap items-center gap-2 border-t border-(--ly-card-border) pt-6"
            >
              <NuxtLink
                v-for="tag in article.tags"
                :key="tag.slug"
                :to="`/tags/${tag.slug}`"
                class="blog-tag rounded-lg px-3 py-1.5 text-sm text-muted"
                :style="{ '--tag-color': tag.color || 'var(--ui-primary)' }"
              >
                # {{ tag.name }}
              </NuxtLink>
            </div>
          </div>
        </div>
        <nav aria-label="相邻文章" class="mt-5 grid gap-3 sm:grid-cols-2">
          <NuxtLink
            v-if="data?.prev"
            :to="`/articles/${data.prev.slug}`"
            class="blog-panel p-5 transition-colors hover:text-primary"
          >
            <p class="mb-2 flex items-center gap-1.5 text-[13px] text-muted">
              <UIcon name="i-lucide-arrow-left" class="size-4" />上一篇
            </p>
            <p class="line-clamp-2 text-sm font-medium">{{ data.prev.title }}</p>
          </NuxtLink>
          <NuxtLink
            v-if="data?.next"
            :to="`/articles/${data.next.slug}`"
            class="blog-panel p-5 text-right transition-colors hover:text-primary sm:col-start-2"
          >
            <p class="mb-2 flex items-center justify-end gap-1.5 text-[13px] text-muted">
              下一篇<UIcon name="i-lucide-arrow-right" class="size-4" />
            </p>
            <p class="line-clamp-2 text-sm font-medium">{{ data.next.title }}</p>
          </NuxtLink>
        </nav>
      </div>
    </UContainer>

    <PhotoLightbox v-model="lightboxIndex" :images="lightboxImages" />
  </article>
</template>
