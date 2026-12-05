<script setup lang="ts">
const { data } = await useSiteContext();
const tree = computed(() => data.value?.categories ?? []);

useSeoMeta({ title: '文章分类', description: '按分类浏览文章' });
</script>

<template>
  <div class="pb-20 pt-24">
    <UContainer>
      <header class="mb-8">
        <h1 class="text-[26px] font-semibold tracking-tight text-highlighted">文章分类</h1>
        <p class="mt-1.5 text-[14px] text-muted">共 {{ tree.length }} 个一级分类</p>
      </header>

      <div class="grid gap-4 sm:grid-cols-2">
        <UCard v-for="node in tree" :key="node.id" class="transition-shadow hover:shadow-md">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
              <NuxtLink
                :to="`/categories/${node.slug}`"
                class="text-[17px] font-semibold text-highlighted hover:text-primary"
              >
                {{ node.name }}
              </NuxtLink>
              <p class="mt-1.5 text-[13px] leading-relaxed text-muted">{{ node.description || '暂无描述' }}</p>
            </div>
            <UBadge color="primary" variant="soft">{{ node.articleCount }} 篇</UBadge>
          </div>

          <div v-if="node.children.length" class="mt-4 flex flex-wrap gap-2 border-t border-black/5 pt-4">
            <NuxtLink v-for="child in node.children" :key="child.id" :to="`/categories/${child.slug}`">
              <UBadge color="neutral" variant="soft" class="hover:bg-primary/10 hover:text-primary">
                {{ child.name }} · {{ child.articleCount }}
              </UBadge>
            </NuxtLink>
          </div>
        </UCard>
      </div>

      <UEmpty
        v-if="!tree.length"
        icon="i-lucide-folder-open"
        title="还没有分类"
        description="登录后台即可创建第一个分类。"
        class="rounded-2xl border border-dashed border-black/10 bg-white py-16"
      />
    </UContainer>
  </div>
</template>
