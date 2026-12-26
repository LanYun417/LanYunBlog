<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { applyLinkApi, captchaApi } from '~/api';
/** 友链申请弹窗：独立组件，经 v-model:open 驱动；验证码复用 zyf 的图形方案 */
const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{ submitted: [] }>();

const toast = useToast();

interface CaptchaData {
  captchaId: string;
  image: string;
}

const form = reactive({
  name: '',
  url: '',
  avatar: '',
  description: '',
  email: '',
  captchaCode: '',
});

const captcha = ref<CaptchaData | null>(null);
const loading = ref(false);
const submitting = ref(false);

async function loadCaptcha(): Promise<void> {
  loading.value = true;
  try {
    captcha.value = await captchaApi();
    form.captchaCode = '';
  } catch {
    toast.add({ title: '验证码加载失败', description: '请点击图片重试', color: 'error' });
  } finally {
    loading.value = false;
  }
}

// 打开时拉一张新验证码
watch(open, (value) => {
  if (value) void loadCaptcha();
});

async function submit(): Promise<void> {
  if (submitting.value) return;
  if (!form.name.trim() || !form.url.trim() || !form.email.trim()) {
    toast.add({ title: '请填写完整', description: '站点名称、网址与联系邮箱均为必填', color: 'error' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    toast.add({ title: '邮箱格式不正确', description: '请填写可正常联系的有效邮箱', color: 'error' });
    return;
  }
  submitting.value = true;
  try {
    await applyLinkApi({
      method: 'POST',
      body: { ...form, captchaId: captcha.value?.captchaId },
    });
    toast.add({ title: '申请已提交', description: '等待站长审核', color: 'success' });
    open.value = false;
    form.name = '';
    form.url = '';
    form.avatar = '';
    form.description = '';
    form.email = '';
    emit('submitted');
  } catch (error: unknown) {
    const message = errorMessage(error, '提交失败，请重试');
    toast.add({ title: '提交失败', description: message, color: 'error' });
    await loadCaptcha();
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <UModal
    title="申请友链"
    :open="open"
    :ui="{ content: 'sm:max-w-lg rounded-2xl overflow-y-auto', overlay: 'bg-[#0c203b]/45 backdrop-blur-sm' }"
    @update:open="open = $event"
  >
    <template #content>
      <form class="p-5 sm:p-6" @submit.prevent="submit">
        <div class="mb-4 flex items-center justify-between gap-3">
          <div>
            <p class="flex items-center gap-2 text-[16px] font-semibold text-highlighted">
              <UIcon name="i-lucide-link" class="h-4.5 w-4.5 text-primary" />
              申请友链
            </p>
            <p class="mt-1 text-[12px] text-dimmed">提交后等待站长审核，通过后即展示在列表中</p>
          </div>
          <UButton
            icon="i-lucide-x"
            variant="ghost"
            color="neutral"
            size="sm"
            class="rounded-full"
            aria-label="关闭"
            @click="open = false"
          />
        </div>

        <div class="space-y-3">
          <label class="block">
            <span class="mb-1 block text-[13px] text-muted">站点名称 <span class="text-error">*</span></span>
            <UInput v-model="form.name" placeholder="例如：蓝云博客" class="w-full" maxlength="40" />
          </label>
          <label class="block">
            <span class="mb-1 block text-[13px] text-muted">站点网址 <span class="text-error">*</span></span>
            <UInput v-model="form.url" placeholder="https://example.com" class="w-full" maxlength="300" />
          </label>
          <label class="block">
            <span class="mb-1 block text-[13px] text-muted">站点图标链接（选填）</span>
            <span class="flex items-center gap-2">
              <UInput
                v-model="form.avatar"
                placeholder="https://example.com/favicon.png"
                class="min-w-0 flex-1"
                :ui="{ base: 'h-10' }"
                maxlength="300"
              />
              <img
                v-if="form.avatar"
                :src="form.avatar"
                alt="图标预览"
                class="h-10 w-10 shrink-0 rounded-md border border-default object-contain"
              />
              <span
                v-else
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-default text-muted"
              >
                <UIcon name="i-lucide-image" class="h-4 w-4" />
              </span>
            </span>
            <span class="mt-1 block text-[11px] text-dimmed">填写你站点的图标地址，审核通过后展示</span>
          </label>
          <label class="block">
            <span class="mb-1 block text-[13px] text-muted">站点描述</span>
            <UTextarea
              v-model="form.description"
              placeholder="一句话介绍你的站点"
              class="w-full"
              :rows="2"
              maxlength="100"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-[13px] text-muted">联系邮箱 <span class="text-error">*</span></span>
            <UInput v-model="form.email" placeholder="you@example.com" class="w-full" type="email" />
            <span class="mt-1 block text-[11px] text-dimmed">
              邮箱必须真实可联系，仅站长可见；审核通过后站长会主动发邮件联系你
            </span>
          </label>
          <label class="block">
            <span class="mb-1 block text-[13px] text-muted">验证码 <span class="text-error">*</span></span>
            <span class="flex items-center gap-2">
              <UInput
                v-model="form.captchaCode"
                placeholder="输入右侧字符"
                class="min-w-0 flex-1"
                :ui="{ base: 'h-10' }"
                maxlength="8"
              />
              <!-- 与输入框同为 h-10；宽 120px 恰为验证码原图 120x40 的等比宽度 -->
              <button
                type="button"
                class="h-10 w-30 shrink-0 overflow-hidden rounded-md border border-default bg-white"
                :aria-label="loading ? '验证码加载中' : '点击刷新验证码'"
                @click="loadCaptcha"
              >
                <img v-if="captcha?.image" :src="captcha.image" alt="验证码" class="h-full w-full object-cover" />
                <span v-else class="flex h-full w-full items-center justify-center px-2 text-[12px] text-muted">
                  {{ loading ? '加载中…' : '点击加载' }}
                </span>
              </button>
            </span>
          </label>
        </div>

        <div class="mt-4 rounded-md bg-primary/5 px-3 py-2 text-[11.5px] leading-relaxed text-muted">
          <p class="flex items-start gap-1.5">
            <UIcon name="i-lucide-info" class="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
            <span>
              审核通过后，站长会通过上述邮箱主动与你联系。请留意查收（含垃圾邮件）；<b>7 天内未回复邮件视为放弃申请</b
              >。
            </span>
          </p>
        </div>

        <div class="mt-5 flex justify-end gap-2">
          <UButton variant="ghost" color="neutral" label="取消" @click="open = false" />
          <UButton
            type="submit"
            label="提交申请"
            icon="i-lucide-send"
            :loading="submitting"
            :disabled="
              submitting || !form.name.trim() || !form.url.trim() || !form.email.trim() || !form.captchaCode.trim()
            "
          />
        </div>
      </form>
    </template>
  </UModal>
</template>
