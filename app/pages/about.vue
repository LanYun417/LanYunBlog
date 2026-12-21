<script setup lang="ts">
const { data } = await useSiteContext();
const site = computed(() => data.value?.site);
const author = computed(() => data.value?.author);
const stats = computed(() => data.value?.stats);

const socials = computed(() => author.value?.socials?.filter((item) => item.url) ?? []);

interface Contact {
  label: string;
  value: string;
  href?: string;
  icon: string;
  copy?: boolean;
}

/** 联系方式：邮箱与微信点击复制，社交账号跳转外链 */
const contacts = computed<Contact[]>(() =>
  [
    { label: '邮箱', value: author.value?.email ?? '', icon: 'i-lucide-mail', copy: true },
    { label: '微信', value: author.value?.wechat ?? '', icon: 'i-lucide-message-square', copy: true },
    { label: 'GitHub', value: author.value?.github ?? '', href: author.value?.github ?? '', icon: 'i-lucide-github' },
    {
      label: '微博',
      value: author.value?.weibo ?? '',
      href: author.value?.weibo ?? '',
      icon: 'i-lucide-message-circle',
    },
    { label: 'X', value: author.value?.twitter ?? '', href: author.value?.twitter ?? '', icon: 'i-lucide-at-sign' },
  ].filter((item) => item.value),
);

const copied = ref('');

async function copyContact(item: Contact): Promise<void> {
  if (!item.copy || !item.value) return;
  try {
    await navigator.clipboard.writeText(item.value);
  } catch {
    const input = document.createElement('textarea');
    input.value = item.value;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    input.remove();
  }
  copied.value = item.label;
  window.setTimeout(() => {
    if (copied.value === item.label) copied.value = '';
  }, 1600);
}

/** 技术栈：与本站实际使用的技术保持一致 */
const techStack = [
  { name: 'Nuxt 4', icon: 'i-lucide-zap', tone: 'from-emerald-500 to-teal-500' },
  { name: 'Vue 3', icon: 'i-lucide-triangle', tone: 'from-emerald-400 to-green-500' },
  { name: 'TypeScript', icon: 'i-lucide-file-code', tone: 'from-blue-500 to-indigo-500' },
  { name: 'Nuxt UI', icon: 'i-lucide-palette', tone: 'from-violet-500 to-purple-500' },
  { name: 'Element Plus', icon: 'i-lucide-layout-grid', tone: 'from-sky-500 to-cyan-500' },
  { name: 'Tailwind CSS', icon: 'i-lucide-wind', tone: 'from-cyan-400 to-sky-500' },
  { name: 'SQLite', icon: 'i-lucide-database', tone: 'from-amber-500 to-orange-500' },
  { name: 'ECharts', icon: 'i-lucide-bar-chart-3', tone: 'from-rose-500 to-pink-500' },
];

/** 站点数据卡片 */
const metrics = computed(() => [
  { label: '已运行', value: stats.value?.runningDays ?? 0, unit: '天', icon: 'i-lucide-timer' },
  { label: '文章', value: stats.value?.articles ?? 0, unit: '篇', icon: 'i-lucide-file-text' },
  { label: '分类', value: stats.value?.categories ?? 0, unit: '个', icon: 'i-lucide-folder-tree' },
  { label: '总访问', value: stats.value?.views ?? 0, unit: '次', icon: 'i-lucide-eye' },
]);

const abs = useSeoUrl();

usePageSeo({
  title: () => (author.value?.nickname ? `关于 · ${author.value.nickname}` : '关于'),
  description: () => author.value?.bio || '关于我',
  path: '/about',
  image: () => author.value?.avatar || undefined,
  type: 'profile',
  siteName: () => site.value?.name || site.value?.title || '蓝云博客',
  jsonLd: () => [
    profilePageJsonLd(abs, author.value, site.value?.name || site.value?.title || '蓝云博客'),
    breadcrumbJsonLd(abs, [
      { name: '首页', path: '/' },
      { name: '关于', path: '/about' },
    ]),
  ],
});
</script>

<template>
  <div class="pb-24 pt-24">
    <UContainer>
      <!-- 顶部名片 -->
      <section
        class="relative overflow-hidden rounded-[28px] border border-black/5 bg-white dark:border-white/10 dark:bg-(--ly-card-bg)"
        data-reveal
      >
        <!-- 背景装饰 -->
        <div class="pointer-events-none absolute inset-0 overflow-hidden">
          <div class="absolute -left-16 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
          <div class="absolute -right-10 top-10 h-56 w-56 rounded-full bg-violet-500/10 blur-3xl" aria-hidden="true" />
        </div>

        <div class="relative flex flex-col gap-8 p-7 sm:p-10 lg:flex-row lg:items-center lg:gap-12">
          <!-- 头像 -->
          <div class="relative shrink-0 self-center lg:self-auto">
            <div
              class="absolute inset-0 -z-10 scale-110 rounded-full bg-linear-to-br from-primary/30 to-violet-500/25 blur-2xl"
              aria-hidden="true"
            />
            <UAvatar
              :src="author?.avatar"
              :alt="author?.nickname"
              :text="author?.nickname?.slice(0, 1)"
              class="size-28 h-28 w-28 text-4xl ring-4 ring-white shadow-xl transition-transform duration-500 hover:scale-105 dark:ring-white/10 sm:h-32 sm:w-32"
            />
          </div>

          <!-- 文字信息 -->
          <div class="min-w-0 flex-1 text-center lg:text-left">
            <p class="text-[12px] font-medium uppercase tracking-[0.28em] text-primary">About</p>
            <h1 class="mt-2 text-[30px] font-semibold tracking-tight text-highlighted sm:text-[36px]">
              {{ author?.nickname || '站长' }}
            </h1>
            <p class="mx-auto mt-3 max-w-xl text-[15px] leading-relaxed text-muted lg:mx-0">
              {{ author?.bio || '这个人很懒，什么都没写' }}
            </p>

            <div v-if="socials.length" class="mt-6 flex flex-wrap justify-center gap-2 lg:justify-start">
              <UButton
                v-for="item in socials"
                :key="item.url"
                :to="item.url"
                target="_blank"
                rel="noopener"
                :icon="item.icon || 'i-lucide-link'"
                color="neutral"
                variant="soft"
                size="sm"
                :aria-label="item.name"
              >
                {{ item.name }}
              </UButton>
            </div>
          </div>
        </div>

        <!-- 数据条 -->
        <div
          class="relative grid grid-cols-2 divide-x divide-y divide-black/5 border-t border-black/5 dark:divide-white/10 dark:border-white/10 sm:grid-cols-4 sm:divide-y-0"
        >
          <div
            v-for="item in metrics"
            :key="item.label"
            class="flex flex-col items-center gap-1.5 px-4 py-5 text-center"
          >
            <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UIcon :name="item.icon" class="h-4 w-4" />
            </span>
            <span class="text-[20px] font-semibold tabular-nums text-highlighted">
              {{ item.value }}
              <span class="text-[12px] font-normal text-dimmed">{{ item.unit }}</span>
            </span>
            <span class="text-[12px] text-dimmed">{{ item.label }}</span>
          </div>
        </div>
      </section>

      <!-- 主体两栏 -->
      <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <!-- 关于本站 -->
        <section
          class="rounded-[24px] border border-black/5 bg-white p-7 dark:border-white/10 dark:bg-(--ly-card-bg)"
          data-reveal
        >
          <h2 class="flex items-center gap-2 text-[17px] font-semibold text-highlighted">
            <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UIcon name="i-lucide-file-text" class="h-4 w-4" />
            </span>
            关于本站
          </h2>
          <p class="mt-4 text-[14.5px] leading-[1.9] text-muted">
            {{ site?.description || '一个安静的个人站点，用来记录技术与生活。' }}
          </p>

          <h3 class="mt-8 text-[15px] font-semibold text-highlighted">技术栈</h3>
          <div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div
              v-for="tech in techStack"
              :key="tech.name"
              class="group flex flex-col items-center gap-2 rounded-xl border border-black/5 bg-elevated/50 p-3.5 text-center transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-white/5"
            >
              <span
                class="flex h-9 w-9 items-center justify-center rounded-lg bg-linear-to-br text-white shadow-sm transition-transform duration-300 group-hover:scale-110"
                :class="tech.tone"
              >
                <UIcon :name="tech.icon" class="h-4 w-4" />
              </span>
              <span class="text-[12.5px] font-medium text-muted">{{ tech.name }}</span>
            </div>
          </div>
        </section>

        <!-- 联系方式 -->
        <section
          class="rounded-[24px] border border-black/5 bg-white p-7 dark:border-white/10 dark:bg-(--ly-card-bg)"
          data-reveal
        >
          <h2 class="flex items-center gap-2 text-[17px] font-semibold text-highlighted">
            <span class="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <UIcon name="i-lucide-send" class="h-4 w-4" />
            </span>
            联系方式
          </h2>

          <ul class="mt-4 space-y-2.5">
            <li v-for="item in contacts" :key="item.label">
              <component
                :is="item.copy ? 'button' : 'a'"
                :href="item.copy ? undefined : item.href"
                :type="item.copy ? 'button' : undefined"
                :target="item.copy ? undefined : '_blank'"
                :rel="item.copy ? undefined : 'noopener'"
                class="group flex w-full items-center gap-3 rounded-xl border border-black/5 px-3.5 py-3 text-left transition-all duration-200 hover:border-primary/30 hover:bg-primary/5 dark:border-white/10 dark:hover:bg-white/5"
                @click="item.copy ? copyContact(item) : undefined"
              >
                <span
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-elevated text-muted transition-colors duration-200 group-hover:bg-primary group-hover:text-white"
                >
                  <UIcon :name="item.icon" class="h-4 w-4" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[12px] text-dimmed">
                    {{ item.label }}
                    <span v-if="copied === item.label" class="ml-2 text-primary">已复制</span>
                  </span>
                  <span class="block truncate text-[13.5px] text-highlighted">{{ item.value }}</span>
                </span>
                <UIcon
                  :name="
                    copied === item.label ? 'i-lucide-check' : item.copy ? 'i-lucide-copy' : 'i-lucide-arrow-up-right'
                  "
                  class="h-4 w-4 shrink-0 text-dimmed transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-primary"
                  :class="item.copy ? '' : 'group-hover:-translate-y-0.5'"
                />
              </component>
            </li>
            <li v-if="!contacts.length" class="py-6 text-center text-[13px] text-dimmed">还没有填写联系方式</li>
          </ul>

          <div class="mt-6 rounded-xl bg-elevated/60 p-4">
            <p class="text-[12.5px] leading-relaxed text-dimmed">
              本站使用 Nuxt 4 + Nuxt UI + SQLite 构建，后台基于 Element Plus。
            </p>
            <p v-if="site?.icp || site?.icpIcon" class="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-dimmed">
              <img v-if="site?.icpIcon" :src="site.icpIcon" alt="备案图标" class="h-4 w-4 object-contain" />
              <span>{{ site?.icp }}</span>
            </p>
          </div>
        </section>
      </div>
    </UContainer>
  </div>
</template>
