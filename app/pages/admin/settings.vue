<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import { getAiSettingsApi, updateAiSettingsApi, updateSiteApi, uploadDirectApi, useSettingsApi } from '~/api';
import type { SiteSettings } from '#shared/types/blog';

definePageMeta({ layout: 'admin', middleware: 'admin-auth', title: '站点设置' });

const { data, refresh } = await useSettingsApi();

const form = reactive<SiteSettings>({
  name: '',
  title: '',
  logo: '',
  banner: '',
  favicon: '',
  keywords: '',
  description: '',
  footerText: '',
  icp: '',
  startDate: '',
  globalJs: '',
  globalCss: '',
});

watch(
  () => data.value?.site,
  (site) => {
    if (site) Object.assign(form, site);
  },
  { immediate: true },
);

const saving = ref(false);
const logoInput = ref<HTMLInputElement>();
const faviconInput = ref<HTMLInputElement>();
const bannerInput = ref<HTMLInputElement>();
const uploading = ref<'logo' | 'favicon' | 'banner' | null>(null);

async function upload(type: 'logo' | 'favicon' | 'banner', event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploading.value = type;
  try {
    const payload = new FormData();
    payload.append('file', file);
    payload.append('purpose', 'site');
    const result = await uploadDirectApi(payload);
    form[type] = result.file.url;
    ElMessage.success(result.file.duplicated ? '文件已存在，秒传成功' : '上传成功');
  } catch {
    ElMessage.error('上传失败');
  } finally {
    uploading.value = null;
    if (type === 'logo' && logoInput.value) logoInput.value.value = '';
    if (type === 'favicon' && faviconInput.value) faviconInput.value.value = '';
    if (type === 'banner' && bannerInput.value) bannerInput.value.value = '';
  }
}

/** AI 助手配置（API Key 保存后只显示是否已配置，不回显明文） */
const aiForm = reactive({
  apiKey: '',
  model: 'Qwen/Qwen2.5-7B-Instruct',
  baseUrl: 'https://api.siliconflow.cn/v1/chat/completions',
});
const aiHasKey = ref(false);
const aiSaving = ref(false);

onMounted(async () => {
  try {
    const config = await getAiSettingsApi();
    aiForm.model = config.model;
    aiForm.baseUrl = config.baseUrl;
    aiHasKey.value = config.hasApiKey;
  } catch {
    // 配置读取失败不阻塞设置页其余功能
  }
});

async function saveAi(): Promise<void> {
  aiSaving.value = true;
  try {
    const config = await updateAiSettingsApi(aiForm);
    aiHasKey.value = config.hasApiKey;
    aiForm.apiKey = '';
    ElMessage.success('AI 配置已保存');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '保存失败');
  } finally {
    aiSaving.value = false;
  }
}

async function clearAiKey(): Promise<void> {
  try {
    const config = await updateAiSettingsApi({ apiKey: '' });
    aiHasKey.value = config.hasApiKey;
    ElMessage.success('已清除 API Key');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '操作失败');
  }
}

async function save(): Promise<void> {
  saving.value = true;
  try {
    await updateSiteApi(form);
    ElMessage.success('已保存，刷新前台即可看到效果');
    void refresh();
  } catch (error: unknown) {
    const message = errorMessage(error);
    ElMessage.error(message || '保存失败');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="admin-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div>
        <h1 class="text-[15px] font-semibold text-(--el-text-color-primary)">站点设置</h1>
        <p class="mt-1 text-[12.5px] text-(--el-text-color-placeholder)">站点名称、Logo、SEO 以及全局脚本样式</p>
      </div>
      <ElButton type="primary" :loading="saving" @click="save">保存</ElButton>
    </div>

    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div class="space-y-4">
        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">基础信息</p>
          <ElForm label-width="88px">
            <ElFormItem label="站点名称">
              <ElInput v-model="form.name" maxlength="40" placeholder="展示在导航与页脚" />
            </ElFormItem>
            <ElFormItem label="站点标题">
              <ElInput v-model="form.title" maxlength="60" placeholder="浏览器标题栏默认值" />
            </ElFormItem>
            <ElFormItem label="上线日期">
              <ElDatePicker
                v-model="form.startDate"
                type="date"
                value-format="YYYY-MM-DD"
                placeholder="用于计算运行天数"
                class="w-full!"
              />
            </ElFormItem>
            <ElFormItem label="页脚文案">
              <ElInput v-model="form.footerText" maxlength="80" placeholder="例如：保留所有权利" />
            </ElFormItem>
            <ElFormItem label="备案信息">
              <ElInput v-model="form.icp" maxlength="80" placeholder="例如：京ICP备xxxxxxxx号" />
            </ElFormItem>
          </ElForm>
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">SEO</p>
          <ElForm label-width="88px">
            <ElFormItem label="关键词">
              <ElInput v-model="form.keywords" placeholder="用英文逗号分隔" />
            </ElFormItem>
            <ElFormItem label="站点描述">
              <ElInput v-model="form.description" type="textarea" :rows="3" maxlength="200" show-word-limit />
            </ElFormItem>
          </ElForm>
        </div>

        <div class="admin-card px-5 py-5">
          <div class="mb-4 flex items-center justify-between">
            <p class="text-[13.5px] font-medium text-(--el-text-color-primary)">全局代码</p>
            <ElTag type="warning" size="small" effect="plain">谨慎使用</ElTag>
          </div>
          <p class="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-700">
            这里的样式会注入到每个页面，脚本插入在 body 末尾。请只粘贴可信代码，例如统计工具、自定义字体。
          </p>
          <ElForm label-width="88px">
            <ElFormItem label="全局样式">
              <ElInput
                v-model="form.globalCss"
                type="textarea"
                :rows="5"
                placeholder="/* 自定义 CSS */"
                class="font-mono"
              />
            </ElFormItem>
            <ElFormItem label="全局脚本">
              <ElInput
                v-model="form.globalJs"
                type="textarea"
                :rows="5"
                placeholder="// 统计脚本等"
                class="font-mono"
              />
            </ElFormItem>
          </ElForm>
        </div>
      </div>

      <div class="space-y-4">
        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">Logo</p>
          <div class="flex items-center gap-3">
            <div
              class="flex h-14 w-14 items-center justify-center overflow-hidden rounded-xl bg-(--el-fill-color-lighter)"
            >
              <img v-if="form.logo" :src="form.logo" alt="logo" class="h-full w-full object-contain" />
              <UIcon v-else name="i-lucide-image" class="h-5 w-5 text-(--el-text-color-placeholder)" />
            </div>
            <ElButton :loading="uploading === 'logo'" @click="logoInput?.click()">上传</ElButton>
            <ElButton v-if="form.logo" text class="text-red-500!" @click="form.logo = ''">移除</ElButton>
          </div>
          <ElInput v-model="form.logo" size="small" placeholder="/logo.svg" class="mt-3!" />
          <input ref="logoInput" type="file" accept="image/*" class="hidden" @change="upload('logo', $event)" />
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">Favicon</p>
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg bg-(--el-fill-color-lighter)"
            >
              <img v-if="form.favicon" :src="form.favicon" alt="favicon" class="h-6 w-6 object-contain" />
              <UIcon v-else name="i-lucide-star" class="h-4 w-4 text-(--el-text-color-placeholder)" />
            </div>
            <ElButton :loading="uploading === 'favicon'" @click="faviconInput?.click()">上传</ElButton>
          </div>
          <ElInput v-model="form.favicon" size="small" placeholder="/favicon.ico" class="mt-3!" />
          <input
            ref="faviconInput"
            type="file"
            accept="image/*,.ico"
            class="hidden"
            @change="upload('favicon', $event)"
          />
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-4 text-[13.5px] font-medium text-(--el-text-color-primary)">首页横幅背景</p>
          <div class="overflow-hidden rounded-lg border border-(--el-border-color-light) bg-(--el-fill-color-lighter)">
            <img v-if="form.banner" :src="form.banner" alt="横幅预览" class="h-24 w-full object-cover" />
            <div v-else class="flex h-24 items-center justify-center text-[12.5px] text-(--el-text-color-placeholder)">
              未设置，使用默认渐变
            </div>
          </div>
          <div class="mt-3 flex items-center gap-2">
            <ElButton :loading="uploading === 'banner'" @click="bannerInput?.click()">上传新背景</ElButton>
            <ElButton v-if="form.banner" text class="text-red-500!" @click="form.banner = ''">恢复默认</ElButton>
          </div>
          <ElInput v-model="form.banner" size="small" placeholder="/background.webp" class="mt-2!" />
          <input ref="bannerInput" type="file" accept="image/*" class="hidden" @change="upload('banner', $event)" />
        </div>

        <div class="admin-card px-5 py-5">
          <p class="mb-3 text-[13.5px] font-medium text-(--el-text-color-primary)">生效范围</p>
          <ul class="space-y-2 text-[12.5px] leading-relaxed text-(--el-text-color-secondary)">
            <li>站点名称与 Logo：导航栏、页脚、后台侧栏标题</li>
            <li>关键词与描述：所有页面的 SEO 默认值</li>
            <li>全局样式与脚本：前台每个页面都会注入</li>
          </ul>
        </div>

        <!-- AI 助手配置 -->
        <div class="admin-card px-5 py-5">
          <div class="mb-4 flex items-center justify-between gap-2">
            <div>
              <p class="text-[13.5px] font-medium text-(--el-text-color-primary)">AI 助手</p>
              <p class="mt-1 text-[12px] text-(--el-text-color-placeholder)">
                用于分类/标签/文章的 slug 与文章摘要生成，Key 仅保存在服务端
              </p>
            </div>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[11px]"
              :class="
                aiHasKey
                  ? 'bg-(--el-color-success-light-9) text-(--el-color-success)'
                  : 'bg-(--el-fill-color-light) text-(--el-text-color-placeholder)'
              "
              >{{ aiHasKey ? '已配置' : '未配置' }}</span
            >
          </div>
          <div class="space-y-3">
            <div>
              <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">API Key</label>
              <ElInput
                v-model="aiForm.apiKey"
                type="password"
                show-password
                size="small"
                :placeholder="aiHasKey ? '已配置，留空则不修改；输入新值覆盖' : '粘贴 API Key'"
              />
            </div>
            <div>
              <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">模型名称</label>
              <ElInput v-model="aiForm.model" size="small" placeholder="例如 Qwen/Qwen2.5-7B-Instruct" />
            </div>
            <div>
              <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">接口地址</label>
              <ElInput v-model="aiForm.baseUrl" size="small" placeholder="OpenAI 兼容 chat/completions 地址" />
              <p class="mt-1 text-[11px] text-(--el-text-color-placeholder)">
                默认硅基流动；兼容 OpenAI 格式的其他服务也可使用
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <ElButton type="primary" size="small" :loading="aiSaving" @click="saveAi">保存 AI 配置</ElButton>
              <ElButton v-if="aiHasKey" text size="small" class="text-red-500!" @click="clearAiKey">清除 Key</ElButton>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
