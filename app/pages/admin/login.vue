<script setup lang="ts">
definePageMeta({ layout: false });

const route = useRoute();
const password = ref('');
const loading = ref(false);
const error = ref('');

onMounted(async () => {
  try {
    const { admin } = await $fetch<{ admin: boolean }>('/api/auth/session');
    if (admin) await navigateTo('/admin');
  } catch {
    // 忽略：未登录是正常状态
  }
});

async function submit(): Promise<void> {
  if (!password.value) {
    error.value = '请输入访问密码';
    return;
  }

  loading.value = true;
  error.value = '';
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { password: password.value } });
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/admin';
    await navigateTo(redirect.startsWith('/admin') ? redirect : '/admin');
  } catch (err: unknown) {
    const message = (err as { data?: { statusMessage?: string } })?.data?.statusMessage;
    error.value = message || '登录失败，请稍后重试';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-gradient-to-br from-sky-100 via-blue-50 to-white px-4">
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div class="absolute -left-24 top-10 h-72 w-72 rounded-full bg-blue-200/40 blur-3xl" />
      <div class="absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-sky-300/30 blur-3xl" />
    </div>

    <div
      class="relative w-full max-w-[400px] rounded-2xl border border-white bg-white/90 p-8 shadow-[0_20px_60px_rgba(16,24,40,0.10)] backdrop-blur-xl"
    >
      <div class="flex flex-col items-center">
        <img src="/logo.svg" alt="logo" class="h-11 w-11 rounded-xl" />
        <h1 class="mt-4 text-[20px] font-semibold text-slate-800">蓝云博客 · 后台</h1>
        <p class="mt-1.5 text-[13px] text-slate-400">输入访问密码即可进入管理后台</p>
      </div>

      <form class="mt-7 space-y-4" @submit.prevent="submit">
        <ElInput
          v-model="password"
          type="password"
          size="large"
          placeholder="访问密码"
          show-password
          autofocus
          @keyup.enter="submit"
        >
          <template #prefix>
            <ElIcon><UIcon name="i-lucide-lock" class="h-4 w-4" /></ElIcon>
          </template>
        </ElInput>

        <p v-if="error" class="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-600">{{ error }}</p>

        <ElButton type="primary" size="large" class="!w-full" :loading="loading" @click="submit">进入后台</ElButton>
      </form>

      <p class="mt-6 text-center text-[12px] text-slate-400">
        <NuxtLink to="/" class="hover:text-blue-600">← 返回博客首页</NuxtLink>
      </p>
    </div>
  </div>
</template>
