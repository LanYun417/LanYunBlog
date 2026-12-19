<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { captchaApi, loginApi, sessionApi } from '~/api';
definePageMeta({ layout: false });

const route = useRoute();
const password = ref('');
const captchaCode = ref('');
const captcha = ref<{ captchaId: string; image: string } | null>(null);
const captchaLoading = ref(false);
const loading = ref(false);
const error = ref('');

async function loadCaptcha(): Promise<void> {
  captchaLoading.value = true;
  try {
    captcha.value = await captchaApi();
    captchaCode.value = '';
  } catch {
    captcha.value = null;
  } finally {
    captchaLoading.value = false;
  }
}

onMounted(async () => {
  try {
    const { admin } = await sessionApi();
    if (admin) {
      await navigateTo('/admin');
      return;
    }
  } catch {
    // 忽略：未登录是正常状态
  }
  await loadCaptcha();
});

async function submit(): Promise<void> {
  if (!password.value) {
    error.value = '请输入访问密码';
    return;
  }
  if (!captcha.value) {
    error.value = '验证码加载失败，请点击图片刷新';
    await loadCaptcha();
    return;
  }
  if (!captchaCode.value.trim()) {
    error.value = '请输入验证码';
    return;
  }

  loading.value = true;
  error.value = '';
  try {
    await loginApi(password.value, captcha.value.captchaId, captchaCode.value);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/admin';
    await navigateTo(redirect.startsWith('/admin') ? redirect : '/admin');
  } catch (err: unknown) {
    const message = errorMessage(err);
    error.value = message || '登录失败，请稍后重试';
    // 验证码单次有效，失败后必须刷新
    await loadCaptcha();
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-linear-to-br from-sky-100 via-blue-50 to-white px-4">
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div class="absolute -left-24 top-10 h-72 w-72 rounded-full bg-blue-200/40 blur-3xl" />
      <div class="absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-sky-300/30 blur-3xl" />
    </div>

    <div
      class="relative w-full max-w-100 rounded-2xl border border-white bg-white/90 p-8 shadow-[0_20px_60px_rgba(16,24,40,0.10)] backdrop-blur-xl"
    >
      <div class="flex flex-col items-center">
        <img src="/logo-mark.svg" alt="LY" class="h-10 w-10" />
        <h1 class="mt-4 text-[18px] font-semibold text-slate-800">蓝云博客 · 后台</h1>
        <p class="mt-1.5 text-[13px] text-slate-400">输入访问密码与验证码进入后台</p>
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

        <div class="flex items-center gap-2.5">
          <ElInput
            v-model="captchaCode"
            size="large"
            placeholder="验证码"
            maxlength="4"
            autocomplete="off"
            class="flex-1"
            @keyup.enter="submit"
          >
            <template #prefix>
              <ElIcon><UIcon name="i-lucide-shield-check" class="h-4 w-4" /></ElIcon>
            </template>
          </ElInput>
          <button
            type="button"
            class="h-10 w-[120px] shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 transition-colors hover:border-blue-300 disabled:opacity-60"
            :disabled="captchaLoading"
            title="点击刷新验证码"
            aria-label="刷新验证码"
            @click="loadCaptcha"
          >
            <img v-if="captcha?.image" :src="captcha.image" alt="验证码" class="h-full w-full object-cover" />
            <span v-else class="text-[12px] text-slate-400">{{ captchaLoading ? '加载中…' : '点击加载' }}</span>
          </button>
        </div>

        <p v-if="error" class="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-600">{{ error }}</p>

        <ElButton type="primary" size="large" class="w-full!" :loading="loading" @click="submit">进入后台</ElButton>
      </form>

      <p class="mt-6 text-center text-[12px] text-slate-400">
        <NuxtLink to="/" class="hover:text-blue-600">← 返回博客首页</NuxtLink>
      </p>
    </div>
  </div>
</template>
