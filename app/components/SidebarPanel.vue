<script setup lang="ts">
import { usePublicArticlesApi } from '~/api';
import type { AuthorSettings, CategoryNode, SiteStats, Tag } from '#shared/types/blog';

const props = defineProps<{
  categories?: CategoryNode[];
  tags?: Tag[];
  stats?: SiteStats;
  author?: AuthorSettings;
}>();

const router = useRouter();

/** 跳转型社交链接（过滤 mailto，邮箱走下面的点击复制） */
const socials = computed(
  () => props.author?.socials?.filter((item) => item.url && !item.url.startsWith('mailto:')) ?? [],
);

/** 联系方式复制：公共 composable（Clipboard API + execCommand 降级） */
const { copyContact } = useCopyContact();

/** 点击复制的联系方式：邮箱 + 微信（后台「关于我」填写） */
const contacts = computed(() => {
  const list: Array<{ key: string; label: string; icon: string; value: string }> = [];
  if (props.author?.email) list.push({ key: 'email', label: '邮箱', icon: 'i-lucide-mail', value: props.author.email });
  if (props.author?.wechat)
    list.push({ key: 'wechat', label: '微信', icon: 'i-lucide-message-circle', value: props.author.wechat });
  return list;
});
const keyword = ref('');

const { data: hot } = await usePublicArticlesApi({ pageSize: 5 });

function submit(): void {
  const q = keyword.value.trim();
  if (!q) return;
  router.push({ path: '/', query: { q } });
  keyword.value = '';
}

const flatCategories = computed(() => {
  const walk = (nodes: CategoryNode[], depth = 0): Array<CategoryNode & { depth: number }> =>
    nodes.flatMap((node) => [{ ...node, depth }, ...walk(node.children, depth + 1)]);
  return walk(props.categories ?? []).slice(0, 8);
});

const runtime = computed(() => formatRuntime(props.stats?.runningDays ?? 0));
</script>

<template>
  <aside class="space-y-5">
    <UCard v-if="author" :ui="{ body: 'sm:p-0' }" class="overflow-hidden">
      <div
        class="bg-gradient-to-br from-primary/10 via-sky-50 to-indigo-50 px-5 pb-5 pt-8 dark:from-primary/15 dark:via-slate-800 dark:to-slate-900"
      >
        <div class="flex flex-col items-center text-center">
          <div class="h-20 w-20 overflow-hidden rounded-full ring-4 ring-white shadow-lg dark:ring-slate-800">
            <img
              :src="author.avatar || '/avatar.svg'"
              :alt="author.nickname || '作者头像'"
              class="h-full w-full object-cover"
            />
          </div>
          <h3 class="mt-3 text-[17px] font-semibold text-highlighted">{{ author.nickname }}</h3>
          <p class="mt-1 text-[12.5px] leading-relaxed text-muted">{{ author.bio }}</p>

          <div v-if="socials.length || contacts.length" class="mt-3 flex flex-wrap justify-center gap-2">
            <a
              v-for="social in socials"
              :key="social.name"
              :href="social.url"
              :title="social.name"
              target="_blank"
              rel="noopener noreferrer"
              class="flex h-8 w-8 items-center justify-center rounded-full bg-white/70 text-muted shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary hover:text-white dark:bg-white/10 dark:text-muted-foreground dark:hover:bg-primary"
            >
              <UIcon :name="social.icon" class="h-4 w-4" />
            </a>
            <button
              v-for="item in contacts"
              :key="item.key"
              type="button"
              :title="`点击复制${item.label}`"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/70 text-muted shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary hover:text-white dark:bg-white/10 dark:text-muted-foreground dark:hover:bg-primary"
              @click="copyContact(item.label, item.value)"
            >
              <UIcon :name="item.icon" class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="stats"
        class="grid grid-cols-3 gap-2 border-t border-black/6 px-5 py-4 text-center dark:border-white/10"
      >
        <div>
          <p class="text-[16px] font-semibold text-highlighted">{{ stats.articles }}</p>
          <p class="text-[11px] text-dimmed">文章</p>
        </div>
        <div>
          <p class="text-[16px] font-semibold text-highlighted">{{ stats.categories }}</p>
          <p class="text-[11px] text-dimmed">分类</p>
        </div>
        <div>
          <p class="text-[16px] font-semibold text-highlighted">{{ stats.views }}</p>
          <p class="text-[11px] text-dimmed">访问</p>
        </div>
      </div>

      <div
        v-if="stats?.runningDays"
        class="border-t border-black/6 px-5 py-3 text-center text-[11.5px] text-dimmed dark:border-white/10"
      >
        已运行 <span class="font-semibold text-primary">{{ runtime }}</span>
      </div>
    </UCard>

    <UCard :ui="{ body: 'sm:p-5' }">
      <p class="mb-2 text-[13px] font-medium text-highlighted">搜索</p>
      <form @submit.prevent="submit">
        <UInput v-model="keyword" icon="i-lucide-search" placeholder="输入关键词" size="md" class="w-full" />
      </form>
    </UCard>

    <UCard :ui="{ body: 'sm:p-5' }">
      <p class="mb-3 text-[13px] font-medium text-highlighted">热门文章</p>
      <ul class="space-y-3">
        <li v-for="(item, index) in hot?.items ?? []" :key="item.id">
          <NuxtLink :to="`/articles/${item.slug}`" class="group flex gap-2.5">
            <span
              class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold transition-all duration-200 group-hover:scale-110"
              :class="
                index < 3
                  ? 'bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white'
                  : 'bg-elevated text-dimmed group-hover:bg-primary/15 group-hover:text-primary'
              "
              >{{ index + 1 }}</span
            >
            <span
              class="line-clamp-2 text-[13.5px] leading-snug text-muted transition-colors group-hover:text-primary"
              >{{ item.title }}</span
            >
          </NuxtLink>
        </li>
        <li v-if="!hot?.items?.length" class="text-[13px] text-dimmed">暂无文章</li>
      </ul>
    </UCard>

    <UCard :ui="{ body: 'sm:p-5' }">
      <p class="mb-3 text-[13px] font-medium text-highlighted">分类</p>
      <ul class="space-y-1">
        <li v-for="item in flatCategories" :key="item.id">
          <NuxtLink
            :to="`/categories/${item.slug}`"
            class="group flex items-center justify-between rounded-lg px-2 py-1.5 text-[13.5px] text-muted transition-colors hover:bg-elevated hover:text-primary"
          >
            <span :style="{ paddingLeft: `${item.depth * 12}px` }">{{ item.name }}</span>
            <span class="flex items-center gap-1 text-[12px] text-dimmed">
              {{ item.articleCount }}
              <UIcon
                name="i-lucide-chevron-right"
                class="h-3 w-3 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
              />
            </span>
          </NuxtLink>
        </li>
        <li v-if="!flatCategories.length" class="text-[13px] text-dimmed">暂无分类</li>
      </ul>
    </UCard>

    <UCard v-if="tags?.length" :ui="{ body: 'sm:p-5' }">
      <p class="mb-3 text-[13px] font-medium text-highlighted">标签</p>
      <div class="flex flex-wrap gap-2.5">
        <NuxtLink v-for="tag in tags.slice(0, 14)" :key="tag.id" :to="`/tags/${tag.slug}`">
          <UBadge
            color="neutral"
            variant="soft"
            size="md"
            class="px-2.5 py-1 text-[13px] transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary/10 hover:text-primary"
          >
            {{ tag.name }} · {{ tag.articleCount }}
          </UBadge>
        </NuxtLink>
      </div>
    </UCard>
  </aside>
</template>
