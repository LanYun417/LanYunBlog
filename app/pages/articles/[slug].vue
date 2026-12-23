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

  return { html: output, headings };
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

function jumpTo(id: string): void {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
const lightboxOpen = ref(false);
const lightboxIndex = ref(-1);
const lightboxImages = ref<Array<{ src: string; alt: string }>>([]);
const activeLightboxImage = computed(() => lightboxImages.value[lightboxIndex.value] ?? null);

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
  lightboxOpen.value = true;
}

function moveLightbox(step: number): void {
  const next = lightboxIndex.value + step;
  if (next < 0 || next >= lightboxImages.value.length) return;
  lightboxIndex.value = next;
}

useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (!lightboxOpen.value) return;
  if (event.key === 'ArrowLeft') moveLightbox(-1);
  if (event.key === 'ArrowRight') moveLightbox(1);
});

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

    <header class="relative overflow-hidden pb-12 pt-24 sm:pb-16 sm:pt-28">
      <div class="absolute inset-0">
        <img
          v-if="article.cover"
          :src="article.cover"
          alt=""
          data-parallax="0.18"
          class="h-full w-full scale-110 object-cover blur-2xl"
        />

        <img
          v-else-if="siteData?.site.banner"
          :src="siteData.site.banner"
          alt=""
          class="h-full w-full scale-110 object-cover blur-2xl"
        />

        <div v-else class="h-full w-full bg-linear-to-br from-blue-600 to-sky-400" />

        <div class="absolute inset-0 bg-linear-to-b from-slate-900/75 via-slate-900/65 to-(--ly-page-bg)" />
      </div>

      <UContainer class="relative">
        <div class="mx-auto max-w-3xl text-center">
          <UBreadcrumb
            class="mb-5 justify-center [&_a]:text-white/70 [&_span]:text-white/90 [&_li]:text-white/50"
            :items="[
              { label: '首页', to: '/' },

              {
                label: article.categoryName || '文章',

                to: article.categorySlug ? `/categories/${article.categorySlug}` : '/',
              },

              { label: article.title },
            ]"
          />

          <div data-reveal-group data-reveal-stagger="0.09">
            <h1
              data-reveal-item
              class="text-balance text-[24px] font-semibold leading-tight tracking-tight text-white sm:text-[36px]"
            >
              {{ article.title }}
            </h1>

            <p
              v-if="article.summary"
              data-reveal-item
              class="mx-auto mt-4 max-w-2xl text-[14.5px] leading-relaxed text-white/75"
            >
              {{ article.summary }}
            </p>

            <div
              data-reveal-item
              class="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-white/70"
            >
              <span v-for="item in metrics" :key="item.text" class="inline-flex items-center gap-1.5">
                <UIcon :name="item.icon" class="h-4 w-4" />{{ item.text }}
              </span>
            </div>

            <div v-if="article.tags.length" data-reveal-item class="mt-4 flex flex-wrap justify-center gap-2">
              <NuxtLink v-for="tag in article.tags" :key="tag.slug" :to="`/tags/${tag.slug}`">
                <UBadge
                  color="neutral"
                  variant="solid"
                  class="bg-white/90 text-primary shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-white dark:bg-[#171a21]/90 dark:hover:bg-[#171a21]"
                >
                  # {{ tag.name }}
                </UBadge>
              </NuxtLink>
            </div>
          </div>
        </div>
      </UContainer>
    </header>

    <div class="pb-20">
      <UContainer>
        <div class="mx-auto max-w-350 gap-8">
          <UCard
            :ui="{ root: 'overflow-visible', body: 'p-5 sm:p-9' }"
            class="article-reader-card shadow-[0_2px_24px_rgba(16,24,40,0.05)]"
            data-reveal
          >
            <div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_200px]">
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
                  class="mt-10 flex flex-wrap items-center gap-2 border-t border-black/5 pt-6 transition-colors duration-300 dark:border-white/10"
                >
                  <span class="text-[13px] text-dimmed">标签：</span>

                  <NuxtLink v-for="tag in article.tags" :key="tag.slug" :to="`/tags/${tag.slug}`">
                    <UBadge color="primary" variant="soft">{{ tag.name }}</UBadge>
                  </NuxtLink>
                </div>
              </div>

              <aside v-if="parsed.headings.length" class="hidden lg:block">
                <div class="-mt-4 sticky top-24">
                  <p
                    class="mb-3 flex items-center gap-1.5 text-[12px] font-medium uppercase tracking-wider text-dimmed"
                  >
                    <UIcon name="i-lucide-list-tree" class="h-3.5 w-3.5" />目录
                  </p>

                  <ul class="space-y-0.5 border-l border-black/10 transition-colors duration-300 dark:border-white/10">
                    <li v-for="heading in parsed.headings" :key="heading.id">
                      <button
                        type="button"
                        class="group -ml-px flex w-full items-start gap-2 border-l-2 py-1.5 pl-3 text-left text-[13px] leading-snug transition-colors"
                        :class="[
                          heading.level === 3 ? 'pl-6 text-[12.5px]' : '',

                          activeHeading === heading.id
                            ? 'border-primary font-medium text-primary'
                            : 'border-transparent text-muted hover:border-primary/40 hover:text-primary',
                        ]"
                        @click="jumpTo(heading.id)"
                      >
                        <span
                          class="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current transition-opacity duration-200"
                          :class="activeHeading === heading.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'"
                        />

                        <span class="min-w-0">{{ heading.text }}</span>
                      </button>
                    </li>
                  </ul>
                </div>
              </aside>
            </div>
          </UCard>

          <nav class="mt-5 grid gap-3 sm:grid-cols-2">
            <NuxtLink v-if="data?.prev" :to="`/articles/${data.prev.slug}`" class="group">
              <UCard
                class="h-full transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/30 group-hover:shadow-md"
              >
                <p class="flex items-center gap-1 text-[12px] text-dimmed">
                  <UIcon
                    name="i-lucide-arrow-left"
                    class="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-1"
                  />上一篇
                </p>

                <p class="mt-1.5 line-clamp-1 text-[14px] font-medium text-highlighted group-hover:text-primary">
                  {{ data.prev.title }}
                </p>
              </UCard>
            </NuxtLink>

            <NuxtLink v-if="data?.next" :to="`/articles/${data.next.slug}`" class="group sm:col-start-2">
              <UCard
                class="h-full text-right transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-primary/30 group-hover:shadow-md"
              >
                <p class="flex items-center justify-end gap-1 text-[12px] text-dimmed">
                  下一篇<UIcon
                    name="i-lucide-arrow-right"
                    class="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                  />
                </p>

                <p class="mt-1.5 line-clamp-1 text-[14px] font-medium text-highlighted group-hover:text-primary">
                  {{ data.next.title }}
                </p>
              </UCard>
            </NuxtLink>
          </nav>
        </div>
      </UContainer>
    </div>

    <UModal v-model:open="lightboxOpen" :ui="{ content: 'bg-transparent ring-0 shadow-none', overlay: 'bg-black/85' }">
      <template #content>
        <div class="flex flex-col items-center gap-3 p-4" @click.self="lightboxOpen = false">
          <img
            v-if="activeLightboxImage"
            :src="activeLightboxImage.src"
            :alt="activeLightboxImage.alt"
            class="max-h-[78vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
          <div class="flex items-center gap-4 text-white/80">
            <UButton
              icon="i-lucide-chevron-left"
              color="neutral"
              variant="ghost"
              class="text-white hover:bg-white/15"
              aria-label="上一张"
              @click="moveLightbox(-1)"
            />
            <div class="max-w-xl text-center">
              <p class="truncate text-[13px]">{{ activeLightboxImage?.alt || '正文图片' }}</p>
              <p class="mt-0.5 text-[12px] text-white/60">{{ lightboxIndex + 1 }} / {{ lightboxImages.length }}</p>
            </div>
            <UButton
              icon="i-lucide-chevron-right"
              color="neutral"
              variant="ghost"
              class="text-white hover:bg-white/15"
              aria-label="下一张"
              @click="moveLightbox(1)"
            />
          </div>
        </div>
      </template>
    </UModal>
  </article>
</template>
