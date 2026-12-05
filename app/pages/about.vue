<script setup lang="ts">
const { data } = await useSiteContext();
const site = computed(() => data.value?.site);
const author = computed(() => data.value?.author);
const socials = computed(() => author.value?.socials?.filter((item) => item.url) ?? []);

const contacts = computed(() =>
  [
    {
      label: '邮箱',
      value: author.value?.email,
      href: author.value?.email ? `mailto:${author.value.email}` : '',
      icon: 'i-lucide-mail',
    },
    { label: 'GitHub', value: author.value?.github, href: author.value?.github, icon: 'i-lucide-github' },
    { label: '微博', value: author.value?.weibo, href: author.value?.weibo, icon: 'i-lucide-message-circle' },
    { label: 'X', value: author.value?.twitter, href: author.value?.twitter, icon: 'i-lucide-at-sign' },
  ].filter((item) => item.value),
);

useSeoMeta({
  title: '关于',
  description: () => author.value?.bio || '关于我',
});
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <div class="mx-auto max-w-4xl">
        <UCard :ui="{ body: 'p-0' }" class="overflow-hidden" data-reveal>
          <div class="h-36 bg-gradient-to-r from-blue-500 via-sky-400 to-blue-300" />
          <div class="px-5 pb-8 sm:px-10">
            <div class="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
              <div class="flex items-end gap-4">
                <UAvatar
                  :src="author?.avatar"
                  :alt="author?.nickname"
                  :text="author?.nickname?.slice(0, 1)"
                  class="h-20 w-20 text-2xl ring-4 ring-white sm:h-24 sm:w-24 sm:text-3xl"
                />
                <div class="pb-1">
                  <h1 class="text-[24px] font-semibold tracking-tight text-highlighted">
                    {{ author?.nickname || '站长' }}
                  </h1>
                  <p class="mt-1 text-[14px] text-muted">{{ author?.bio || '这个人很懒，什么都没写' }}</p>
                </div>
              </div>

              <div class="flex gap-2 pb-1">
                <UButton
                  v-for="item in socials"
                  :key="item.url"
                  :to="item.url"
                  target="_blank"
                  :icon="item.icon || 'i-lucide-link'"
                  color="neutral"
                  variant="soft"
                  :aria-label="item.name"
                />
              </div>
            </div>

            <USeparator class="my-8" />

            <div class="grid gap-8 sm:grid-cols-2">
              <section>
                <h2 class="text-[15px] font-medium text-highlighted">联系方式</h2>
                <ul class="mt-3 space-y-2.5">
                  <li v-for="item in contacts" :key="item.label">
                    <a
                      :href="item.href"
                      target="_blank"
                      rel="noopener"
                      class="group flex items-center gap-2.5 text-[13.5px] text-muted transition-colors hover:text-primary"
                    >
                      <span
                        class="flex h-8 w-8 items-center justify-center rounded-lg bg-elevated transition-all duration-200 group-hover:bg-primary/10 group-hover:ring-1 group-hover:ring-primary/20"
                      >
                        <UIcon
                          :name="item.icon"
                          class="h-4 w-4 transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110"
                        />
                      </span>
                      <span class="min-w-0 truncate">{{ item.value }}</span>
                    </a>
                  </li>
                  <li v-if="!contacts.length" class="text-[13px] text-dimmed">还没有填写联系方式</li>
                </ul>
              </section>

              <section>
                <h2 class="text-[15px] font-medium text-highlighted">关于本站</h2>
                <p class="mt-3 text-[13.5px] leading-relaxed text-muted">
                  {{ site?.description || '一个安静的个人站点。' }}
                </p>
                <dl class="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                  <div class="rounded-xl bg-elevated/60 p-3">
                    <dt class="text-dimmed">已运行</dt>
                    <dd class="mt-1 text-[16px] font-semibold text-highlighted">
                      {{ data?.stats.runningDays ?? 0 }} 天
                    </dd>
                  </div>
                  <div class="rounded-xl bg-elevated/60 p-3">
                    <dt class="text-dimmed">文章</dt>
                    <dd class="mt-1 text-[16px] font-semibold text-highlighted">{{ data?.stats.articles ?? 0 }} 篇</dd>
                  </div>
                  <div class="rounded-xl bg-elevated/60 p-3">
                    <dt class="text-dimmed">分类</dt>
                    <dd class="mt-1 text-[16px] font-semibold text-highlighted">
                      {{ data?.stats.categories ?? 0 }} 个
                    </dd>
                  </div>
                  <div class="rounded-xl bg-elevated/60 p-3">
                    <dt class="text-dimmed">总访问</dt>
                    <dd class="mt-1 text-[16px] font-semibold text-highlighted">{{ data?.stats.views ?? 0 }}</dd>
                  </div>
                </dl>
              </section>
            </div>

            <USeparator class="my-8" />

            <div class="flex flex-col items-center gap-2 text-center text-[12.5px] text-dimmed">
              <p>本站使用 Nuxt 4 + Nuxt UI + SQLite 构建，后台基于 Element Plus。</p>
              <p v-if="site?.icp">{{ site.icp }}</p>
            </div>
          </div>
        </UCard>
      </div>
    </UContainer>
  </div>
</template>
