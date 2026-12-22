<script setup lang="ts">
import { errorMessage } from '~/utils/error';
import {
  getAiSettingsApi,
  testAiConnectionApi,
  updateAdminMenuSettingsApi,
  updateAiSettingsApi,
  updateSiteApi,
  uploadDirectApi,
  useAdminMenuSettingsApi,
  useSettingsApi,
  type AiSettingsInput,
  type AiThinkingMode,
} from '~/api';
import {
  DEFAULT_ADMIN_MENU_SETTINGS,
  defaultMenuIcon,
  defaultMenuTitle,
  mergeAdminMenu,
  type AdminMenuSettings,
} from '#shared/utils/adminMenu';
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
  icpIcon: '',
  startDate: '',
  globalJs: '',
  globalCss: '',
  articleTypewriter: false,
  typewriterSpeed: 600,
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
const icpIconInput = ref<HTMLInputElement>();
const uploading = ref<'logo' | 'favicon' | 'banner' | 'icpIcon' | null>(null);

/* ==================== 菜单管理（排序 / 重命名 / 更换图标） ==================== */

const { data: menuSettings, refresh: refreshMenuSettings } = await useAdminMenuSettingsApi();

interface MenuEditItem {
  path: string;
  title: string;
  icon: string;
}
interface MenuEditGroup {
  title: string;
  items: MenuEditItem[];
}

const menuEditGroups = ref<MenuEditGroup[]>([]);
const menuSaving = ref(false);
const iconPicker = reactive({ path: '', draft: '' });

/** 预设图标（均为 lucide 有效名称，可直接手输其他 i-lucide-* 图标名） */
const MENU_ICON_PRESETS = [
  'i-lucide-home',
  'i-lucide-layout-dashboard',
  'i-lucide-layout-grid',
  'i-lucide-gauge',
  'i-lucide-database',
  'i-lucide-pie-chart',
  'i-lucide-bar-chart-3',
  'i-lucide-trending-up',
  'i-lucide-activity',
  'i-lucide-inbox',
  'i-lucide-file-text',
  'i-lucide-folder',
  'i-lucide-folder-tree',
  'i-lucide-folder-open',
  'i-lucide-archive',
  'i-lucide-package',
  'i-lucide-tags',
  'i-lucide-tag',
  'i-lucide-bookmark',
  'i-lucide-book-open',
  'i-lucide-notebook-pen',
  'i-lucide-pen-line',
  'i-lucide-pencil-ruler',
  'i-lucide-scroll-text',
  'i-lucide-image',
  'i-lucide-images',
  'i-lucide-camera',
  'i-lucide-message-square-text',
  'i-lucide-mail',
  'i-lucide-link',
  'i-lucide-user-round',
  'i-lucide-users-round',
  'i-lucide-settings',
  'i-lucide-wrench',
  'i-lucide-shield',
  'i-lucide-key',
  'i-lucide-star',
  'i-lucide-heart',
  'i-lucide-calendar',
  'i-lucide-clock',
  'i-lucide-search',
  'i-lucide-terminal',
  'i-lucide-code',
  'i-lucide-cpu',
  'i-lucide-hard-drive',
  'i-lucide-cloud',
  'i-lucide-globe',
  'i-lucide-lightbulb',
  'i-lucide-rocket',
  'i-lucide-target',
  'i-lucide-layers',
  'i-lucide-list',
  'i-lucide-globe-2',
  'i-lucide-award',
  'i-lucide-zap',
  'i-lucide-sparkles',
  'i-lucide-eye',
  'i-lucide-flame',
  'i-lucide-gem',
  'i-lucide-feather',
  'i-lucide-monitor',
  'i-lucide-smartphone',
  'i-lucide-palette',
  'i-lucide-store',
  'i-lucide-wallet',
];

/** 由服务端配置重建编辑视图（当前生效值） */
function rebuildMenuEdits(source?: AdminMenuSettings): void {
  const merged = mergeAdminMenu(source ?? menuSettings.value ?? DEFAULT_ADMIN_MENU_SETTINGS);
  menuEditGroups.value = merged.map((group) => ({
    title: group.title,
    items: group.items.map((item) => ({ path: item.path, title: item.title, icon: item.icon })),
  }));
}
rebuildMenuEdits();

/** 把编辑视图转回设置结构：与默认值一致的名称/图标不产生覆盖 */
function menuEditsToSettings(): AdminMenuSettings {
  const overrides: AdminMenuSettings['overrides'] = {};
  const order: string[] = [];
  for (const group of menuEditGroups.value) {
    for (const item of group.items) {
      order.push(item.path);
      const title = item.title !== defaultMenuTitle(item.path) ? item.title.trim() : '';
      const icon = item.icon !== defaultMenuIcon(item.path) ? item.icon.trim() : '';
      if (title || icon) overrides[item.path] = { ...(title ? { title } : {}), ...(icon ? { icon } : {}) };
    }
  }
  return { overrides, order };
}

/** 是否有未保存修改：与共享缓存中的规范结果比较 */
const menuDirty = computed(() => {
  const saved = menuSettings.value ?? DEFAULT_ADMIN_MENU_SETTINGS;
  return JSON.stringify(menuEditsToSettings()) !== JSON.stringify(saved);
});

/** 分组内上移 / 下移（不允许跨分组） */
function moveMenuItem(group: MenuEditGroup, index: number, delta: -1 | 1): void {
  const target = index + delta;
  const current = group.items[index];
  const next = group.items[target];
  if (!current || !next) return;
  group.items[index] = next;
  group.items[target] = current;
}

function openIconPicker(item: MenuEditItem): void {
  iconPicker.path = item.path;
  iconPicker.draft = item.icon;
}

function applyIconDraft(): void {
  const draft = iconPicker.draft.trim();
  const item = menuEditGroups.value.flatMap((group) => group.items).find((item) => item.path === iconPicker.path);
  if (item && draft) item.icon = draft;
}

async function saveMenu(): Promise<void> {
  if (menuSaving.value) return;
  menuSaving.value = true;
  try {
    const result = await updateAdminMenuSettingsApi(menuEditsToSettings());
    await refreshMenuSettings();
    rebuildMenuEdits(result);
    ElMessage.success('菜单设置已保存');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '菜单设置保存失败');
  } finally {
    menuSaving.value = false;
  }
}

async function upload(type: 'logo' | 'favicon' | 'banner' | 'icpIcon', event: Event): Promise<void> {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;

  uploading.value = type;
  try {
    const payload = new FormData();
    payload.append('file', file);
    // 背景图单独用途：服务端会裁成 2560×1440，保证 OG 分享图尺寸可准确声明
    payload.append('purpose', type === 'banner' ? 'banner' : 'site');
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
    if (type === 'icpIcon' && icpIconInput.value) icpIconInput.value.value = '';
  }
}

/** AI 助手配置（API Key 保存后只显示是否已配置，不回显明文） */
const aiForm = reactive({
  apiKey: '',
  model: '',
  baseUrl: '',
  fullUrl: false,
  modelName: '',
  thinkingMode: 'chat_template_thinking_false' as AiThinkingMode,
  thinkingParam: '',
  thinkingValue: '',
  temperature: null as number | null,
  topP: null as number | null,
  maxOutputTokens: null as number | null,
  maxInputTokens: 32768 as number | null,
  maxResultSlug: 60 as number | null,
  multimodal: false,
  imageApiKey: '',
  imageBaseUrl: 'https://api.agnes-ai.cn/v1',
  imageModel: 'agnes-image-2.5-flash',
  imageSize: '1K',
  imageRatio: '16:9',
  searchApiKey: '',
});
const aiHasKey = ref(false);
const aiHasImageKey = ref(false);
const aiHasSearchKey = ref(false);
const aiSaving = ref(false);
const aiTesting = ref(false);
const aiTestResult = ref('');
const activeAiPanels = ref(['text']);

/** 常用模型预设：只填端点与 token/思考参数，不清空已填的 API Key */
interface AiModelPreset {
  value: string;
  label: string;
  patch: {
    model: string;
    baseUrl: string;
    fullUrl: boolean;
    modelName: string;
    thinkingMode: AiThinkingMode;
    maxInputTokens: number | null;
    maxOutputTokens: number | null;
  };
}

const aiPresets: AiModelPreset[] = [
  {
    value: 'nvidia-nemotron-3.5-super-vl',
    label: 'NVIDIA · Nemotron 3.5 Super VL（推荐）',
    patch: {
      model: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      fullUrl: false,
      modelName: 'Nemotron 3.5 Super VL',
      thinkingMode: 'chat_template_enable_thinking_false',
      maxInputTokens: 131072,
      maxOutputTokens: 4096,
    },
  },
  {
    value: 'nvidia-nemotron-3-ultra',
    label: 'NVIDIA · Nemotron 3 Ultra',
    patch: {
      model: 'nvidia/nemotron-3-ultra-550b-a55b',
      baseUrl: 'https://integrate.api.nvidia.com/v1',
      fullUrl: false,
      modelName: 'Nemotron 3 Ultra',
      thinkingMode: 'chat_template_enable_thinking_false',
      maxInputTokens: 131072,
      maxOutputTokens: 4096,
    },
  },
  {
    value: 'deepseek-chat',
    label: 'DeepSeek 官方 · deepseek-chat',
    patch: {
      model: 'deepseek-chat',
      baseUrl: 'https://api.deepseek.com/v1',
      fullUrl: false,
      modelName: 'DeepSeek Chat',
      thinkingMode: 'none',
      maxInputTokens: 65536,
      maxOutputTokens: 4096,
    },
  },
  {
    value: 'openai-gpt-4o-mini',
    label: 'OpenAI · gpt-4o-mini',
    patch: {
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
      fullUrl: false,
      modelName: 'GPT-4o mini',
      thinkingMode: 'none',
      maxInputTokens: 128000,
      maxOutputTokens: 4096,
    },
  },
  {
    value: 'siliconflow-qwen',
    label: '硅基流动 · Qwen2.5-72B-Instruct',
    patch: {
      model: 'Qwen/Qwen2.5-72B-Instruct',
      baseUrl: 'https://api.siliconflow.cn/v1',
      fullUrl: false,
      modelName: 'Qwen2.5 72B',
      thinkingMode: 'none',
      maxInputTokens: 32768,
      maxOutputTokens: 4096,
    },
  },
];

const aiPreset = ref('');

function applyAiPreset(value: string): void {
  const preset = aiPresets.find((item) => item.value === value);
  if (!preset) return;
  Object.assign(aiForm, preset.patch);
  ElMessage.success(`已填入「${preset.label}」预设，确认 API Key 后保存即可`);
}

/** 思考模式预置方案：不同网关关闭思考的参数不同 */
const thinkingModeOptions: Array<{ value: AiThinkingMode; label: string; hint: string }> = [
  {
    value: 'chat_template_thinking_false',
    label: '关闭思考（vLLM 系）',
    hint: '注入 chat_template_kwargs.thinking=false',
  },
  {
    value: 'chat_template_enable_thinking_false',
    label: '关闭思考（NVIDIA Nemotron）',
    hint: '注入 chat_template_kwargs.enable_thinking=false，并强制非空回复',
  },
  { value: 'enable_thinking_false', label: '关闭思考（enable_thinking）', hint: '注入 enable_thinking=false' },
  { value: 'reasoning_effort_low', label: '低思考（reasoning_effort）', hint: '注入 reasoning_effort=low' },
  { value: 'none', label: '不调整', hint: '不注入任何思考参数，由模型默认行为决定' },
  { value: 'custom', label: '自定义', hint: '自行填写参数路径与值，点号表示嵌套' },
];
const currentThinkingHint = computed(
  () => thinkingModeOptions.find((item) => item.value === aiForm.thinkingMode)?.hint ?? '',
);

function aiPayload(): AiSettingsInput {
  return {
    apiKey: aiForm.apiKey || undefined,
    model: aiForm.model,
    baseUrl: aiForm.baseUrl,
    fullUrl: aiForm.fullUrl,
    modelName: aiForm.modelName,
    thinkingMode: aiForm.thinkingMode,
    thinkingParam: aiForm.thinkingMode === 'custom' ? aiForm.thinkingParam : '',
    thinkingValue: aiForm.thinkingMode === 'custom' ? aiForm.thinkingValue : '',
    temperature: aiForm.temperature,
    topP: aiForm.topP,
    maxOutputTokens: aiForm.maxOutputTokens,
    maxInputTokens: aiForm.maxInputTokens,
    maxResultSlug: aiForm.maxResultSlug,
    multimodal: aiForm.multimodal,
    imageApiKey: aiForm.imageApiKey || undefined,
    imageBaseUrl: aiForm.imageBaseUrl,
    imageModel: aiForm.imageModel,
    imageSize: aiForm.imageSize,
    imageRatio: aiForm.imageRatio,
    searchApiKey: aiForm.searchApiKey || undefined,
  };
}

onMounted(async () => {
  try {
    const config = await getAiSettingsApi();
    aiForm.model = config.model;
    aiForm.baseUrl = config.baseUrl;
    aiForm.fullUrl = config.fullUrl;
    aiForm.modelName = config.modelName;
    aiForm.thinkingMode = config.thinkingMode;
    aiForm.thinkingParam = config.thinkingParam;
    aiForm.thinkingValue = config.thinkingValue;
    aiForm.temperature = config.temperature;
    aiForm.topP = config.topP;
    aiForm.maxOutputTokens = config.maxOutputTokens;
    aiForm.maxInputTokens = config.maxInputTokens;
    aiForm.maxResultSlug = config.maxResultSlug;
    aiForm.multimodal = config.multimodal;
    aiForm.imageBaseUrl = config.imageBaseUrl;
    aiForm.imageModel = config.imageModel;
    aiForm.imageSize = config.imageSize;
    aiForm.imageRatio = config.imageRatio;
    aiHasKey.value = config.hasApiKey;
    aiHasImageKey.value = config.hasImageApiKey;
    aiHasSearchKey.value = config.hasSearchApiKey;
  } catch {
    // 配置读取失败不阻塞设置页其余功能
  }
});

async function saveAi(): Promise<void> {
  aiSaving.value = true;
  try {
    const config = await updateAiSettingsApi(aiPayload());
    aiHasKey.value = config.hasApiKey;
    aiHasImageKey.value = config.hasImageApiKey;
    aiHasSearchKey.value = config.hasSearchApiKey;
    aiForm.apiKey = '';
    aiForm.imageApiKey = '';
    aiForm.searchApiKey = '';
    ElMessage.success('AI 配置已保存');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '保存失败');
  } finally {
    aiSaving.value = false;
  }
}

async function testAi(): Promise<void> {
  aiTesting.value = true;
  aiTestResult.value = '';
  try {
    const result = await testAiConnectionApi(aiPayload());
    aiTestResult.value = `连通正常 · ${result.latencyMs}ms · ${result.model} · 回复：${result.reply}`;
    ElMessage.success('AI 连通性测试通过');
  } catch (error: unknown) {
    aiTestResult.value = '';
    ElMessage.error(errorMessage(error) || '连接失败');
  } finally {
    aiTesting.value = false;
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

async function clearImageKey(): Promise<void> {
  try {
    const config = await updateAiSettingsApi({ imageApiKey: '' });
    aiHasImageKey.value = config.hasImageApiKey;
    ElMessage.success('已清除生图 API Key');
  } catch (error: unknown) {
    ElMessage.error(errorMessage(error) || '操作失败');
  }
}

async function clearSearchKey(): Promise<void> {
  try {
    const config = await updateAiSettingsApi({ searchApiKey: '' });
    aiHasSearchKey.value = config.hasSearchApiKey;
    ElMessage.success('已清除联网搜索 API Key');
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
              <div class="mt-3 flex items-center gap-3">
                <div
                  class="flex h-10 w-14 items-center justify-center overflow-hidden rounded-lg bg-(--el-fill-color-lighter)"
                >
                  <img v-if="form.icpIcon" :src="form.icpIcon" alt="备案图标" class="h-full w-full object-contain" />
                  <UIcon v-else name="i-lucide-shield" class="h-4 w-4 text-(--el-text-color-placeholder)" />
                </div>
                <ElButton :loading="uploading === 'icpIcon'" @click="icpIconInput?.click()">上传图标</ElButton>
                <ElButton v-if="form.icpIcon" text class="text-red-500!" @click="form.icpIcon = ''">移除</ElButton>
                <span class="text-[12px] text-(--el-text-color-placeholder)">备案号旁悬挂的图标，自行上传</span>
              </div>
              <ElInput v-model="form.icpIcon" size="small" placeholder="/beian-icon.png" class="mt-3!" />
              <input
                ref="icpIconInput"
                type="file"
                accept="image/*"
                class="hidden"
                @change="upload('icpIcon', $event)"
              />
            </ElFormItem>
            <ElFormItem label="Logo">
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
            </ElFormItem>
            <ElFormItem label="Favicon">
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
            </ElFormItem>
            <ElFormItem label="打字机效果">
              <div class="flex flex-wrap items-center gap-3">
                <ElSwitch v-model="form.articleTypewriter" />
                <div class="flex items-center gap-1.5">
                  <ElInputNumber
                    v-model="form.typewriterSpeed"
                    size="small"
                    :min="100"
                    :max="3000"
                    :step="50"
                    :disabled="!form.articleTypewriter"
                    controls-position="right"
                    class="w-28!"
                  />
                  <span class="text-[12px] text-(--el-text-color-placeholder)">字/秒</span>
                </div>
                <span class="text-[12px] leading-relaxed text-(--el-text-color-placeholder)">
                  正文逐字输出、图片依次淡入；关闭则直接完整展示
                </span>
              </div>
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
            <li>站点名称、Logo、Favicon：导航栏、页脚、后台侧栏标题、浏览器标签</li>
            <li>关键词与描述：所有页面的 SEO 默认值</li>
            <li>全局样式与脚本：前台每个页面都会注入</li>
            <li>打字机效果：仅影响文章详情页正文的呈现方式</li>
          </ul>
        </div>

        <!-- AI 文本模型配置 -->
        <div class="admin-card px-5 py-5">
          <ElCollapse v-model="activeAiPanels" accordion>
            <ElCollapseItem name="text">
              <template #title>
                <div class="flex items-center justify-between gap-2 w-full">
                  <div class="flex items-center gap-2">
                    <UIcon name="i-lucide-brain" class="h-4 w-4 text-(--el-color-primary)" />
                    <span class="text-[13.5px] font-medium text-(--el-text-color-primary)">AI 文本模型</span>
                  </div>
                  <ElTag size="small" effect="light" :type="aiHasKey ? 'success' : 'info'" class="shrink-0">{{
                    aiHasKey ? '已配置' : '未配置'
                  }}</ElTag>
                </div>
              </template>
              <p class="mt-2 text-[12px] text-(--el-text-color-placeholder)">
                用于分类/标签/文章的 slug、摘要生成、全文润色与后台 AI 对话，Key 仅保存在服务端
              </p>
              <div class="mt-3 space-y-3">
                <div>
                  <div class="mb-1 flex items-center justify-between gap-2">
                    <label class="text-[12px] text-(--el-text-color-secondary)">常用预设</label>
                    <span class="text-[11px] text-(--el-text-color-placeholder)">只填充参数，不覆盖已填 Key</span>
                  </div>
                  <ElSelect
                    v-model="aiPreset"
                    size="small"
                    class="w-full!"
                    placeholder="选择常见模型快速填入（可再手动修改）"
                    @change="applyAiPreset"
                  >
                    <ElOption
                      v-for="preset in aiPresets"
                      :key="preset.value"
                      :label="preset.label"
                      :value="preset.value"
                    />
                  </ElSelect>
                </div>
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">API 格式</label>
                  <ElInput size="small" model-value="OpenAI Chat Completions 格式" disabled />
                </div>
                <div>
                  <div class="mb-1 flex items-center justify-between">
                    <label class="text-[12px] text-(--el-text-color-secondary)">请求地址</label>
                    <label
                      class="flex cursor-pointer items-center gap-1.5 text-[11px] text-(--el-text-color-secondary)"
                    >
                      <ElSwitch v-model="aiForm.fullUrl" size="small" />
                      完整 URL
                    </label>
                  </div>
                  <ElInput v-model="aiForm.baseUrl" size="small" placeholder="例如 https://api.openai.com/v1" />
                  <p class="mt-1 text-[11px] text-(--el-text-color-placeholder)">
                    {{
                      aiForm.fullUrl ? '按完整 URL 原样请求，不要以斜杠结尾' : '服务端点将自动补全 /chat/completions'
                    }}
                  </p>
                </div>
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">API 密钥</label>
                  <ElInput
                    v-model="aiForm.apiKey"
                    type="password"
                    show-password
                    size="small"
                    :placeholder="aiHasKey ? '已配置，留空则不修改；输入新值覆盖' : '请输入 API Key'"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">模型 ID</label>
                  <ElInput v-model="aiForm.model" size="small" placeholder="输入模型 ID（以所用服务商文档为准）" />
                </div>
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">
                    模型展示名称<span class="ml-1 font-normal text-(--el-text-color-placeholder)">（可选）</span>
                  </label>
                  <ElInput v-model="aiForm.modelName" size="small" placeholder="未设置时默认显示模型 ID" />
                </div>

                <ElDivider class="my-2!" />
                <p class="text-[12px] font-medium text-(--el-text-color-secondary)">高级配置</p>

                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">思考模式</label>
                  <ElSelect v-model="aiForm.thinkingMode" size="small" class="w-full!">
                    <ElOption
                      v-for="item in thinkingModeOptions"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                    />
                  </ElSelect>
                  <p class="mt-1 text-[11px] text-(--el-text-color-placeholder)">{{ currentThinkingHint }}</p>
                </div>
                <div v-if="aiForm.thinkingMode === 'custom'" class="grid grid-cols-2 gap-x-3 gap-y-2.5">
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">参数路径</label>
                    <ElInput
                      v-model="aiForm.thinkingParam"
                      size="small"
                      class="w-full!"
                      placeholder="如 chat_template_kwargs.enable_thinking"
                    />
                  </div>
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">参数值</label>
                    <ElInput
                      v-model="aiForm.thinkingValue"
                      size="small"
                      class="w-full!"
                      placeholder="true / false / low"
                    />
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-x-3 gap-y-2.5">
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">Temperature</label>
                    <ElInputNumber
                      v-model="aiForm.temperature"
                      size="small"
                      :min="0"
                      :max="2"
                      :step="0.1"
                      :precision="1"
                      controls-position="right"
                      class="w-full!"
                      placeholder="默认"
                    />
                  </div>
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">Top P</label>
                    <ElInputNumber
                      v-model="aiForm.topP"
                      size="small"
                      :min="0"
                      :max="1"
                      :step="0.05"
                      :precision="2"
                      controls-position="right"
                      class="w-full!"
                      placeholder="默认"
                    />
                  </div>
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">输入上限（Token）</label>
                    <ElInputNumber
                      v-model="aiForm.maxInputTokens"
                      size="small"
                      :min="1024"
                      :max="2000000"
                      :step="1024"
                      controls-position="right"
                      class="w-full!"
                      placeholder="32768"
                    />
                  </div>
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">输出上限（Token）</label>
                    <ElInputNumber
                      v-model="aiForm.maxOutputTokens"
                      size="small"
                      :min="16"
                      :max="8192"
                      :step="64"
                      controls-position="right"
                      class="w-full!"
                      placeholder="2048"
                    />
                  </div>
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">slug 最大长度</label>
                    <ElInputNumber
                      v-model="aiForm.maxResultSlug"
                      size="small"
                      :min="20"
                      :max="120"
                      :step="5"
                      controls-position="right"
                      class="w-full!"
                      placeholder="60"
                    />
                  </div>
                </div>
                <p class="text-[11px] leading-relaxed text-(--el-text-color-placeholder)">
                  采样参数留空使用服务端最佳配置；输入上限用于 AI 对话自动压缩上下文（默认
                  32768），输出上限留空依任务取默认值；slug 最大长度指 AI 生成 slug 时的字符上限（默认 60）
                </p>

                <div
                  class="rounded-lg border border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/60 px-3 py-2.5"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <label class="block text-[12.5px] font-medium text-(--el-text-color-primary)">多模态模型</label>
                      <p class="mt-1 text-[11px] leading-relaxed text-(--el-text-color-placeholder)">
                        开启后，"全文润色"会把正文中的图片一起发给模型，模型可结合图片理解上下文；非多模态模型请保持关闭。
                      </p>
                    </div>
                    <ElSwitch v-model="aiForm.multimodal" size="small" />
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <ElButton type="primary" size="small" :loading="aiSaving" @click="saveAi">保存文本模型配置</ElButton>
                  <ElButton size="small" :loading="aiTesting" @click="testAi">测试连通性</ElButton>
                  <ElButton v-if="aiHasKey" text size="small" class="text-red-500!" @click="clearAiKey"
                    >清除 Key</ElButton
                  >
                </div>
                <p v-if="aiTestResult" class="text-[11px] text-(--el-color-success)">{{ aiTestResult }}</p>
              </div>
            </ElCollapseItem>

            <!-- AI 生图模型配置 -->
            <ElCollapseItem name="image">
              <template #title>
                <div class="flex items-center justify-between gap-2 w-full">
                  <div class="flex items-center gap-2">
                    <UIcon name="i-lucide-image" class="h-4 w-4 text-(--el-color-primary)" />
                    <span class="text-[13.5px] font-medium text-(--el-text-color-primary)"
                      >AI 生图模型（文章封面）</span
                    >
                  </div>
                  <ElTag size="small" effect="light" :type="aiHasImageKey ? 'success' : 'info'" class="shrink-0">{{
                    aiHasImageKey ? '已配置' : '未配置'
                  }}</ElTag>
                </div>
              </template>
              <p class="mt-2 text-[12px] text-(--el-text-color-placeholder)">
                文本模型根据文章内容写提示词，再交给生图模型出图，服务端自动转为 1600×900 WebP 封面
              </p>
              <div class="space-y-3 mt-3">
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">生图 API 密钥</label>
                  <ElInput
                    v-model="aiForm.imageApiKey"
                    type="password"
                    show-password
                    size="small"
                    :placeholder="aiHasImageKey ? '已配置，留空则不修改；输入新值覆盖' : '请输入 Agnes API Key'"
                  />
                </div>
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">生图地址</label>
                  <ElInput v-model="aiForm.imageBaseUrl" size="small" placeholder="https://api.agnes-ai.cn/v1" />
                  <p class="mt-1 text-[11px] text-(--el-text-color-placeholder)">自动补全 /images/generations</p>
                </div>
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">生图模型</label>
                  <ElInput v-model="aiForm.imageModel" size="small" placeholder="agnes-image-2.5-flash" />
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">尺寸档位</label>
                    <ElSelect v-model="aiForm.imageSize" size="small" class="w-full!">
                      <ElOption v-for="size in ['1K', '2K', '3K', '4K']" :key="size" :label="size" :value="size" />
                    </ElSelect>
                  </div>
                  <div>
                    <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">宽高比</label>
                    <ElSelect v-model="aiForm.imageRatio" size="small" class="w-full!">
                      <ElOption
                        v-for="ratio in ['16:9', '4:3', '3:2', '1:1', '3:4', '9:16']"
                        :key="ratio"
                        :label="ratio"
                        :value="ratio"
                      />
                    </ElSelect>
                  </div>
                </div>

                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <ElButton type="primary" size="small" :loading="aiSaving" @click="saveAi">保存生图配置</ElButton>
                  <ElButton v-if="aiHasImageKey" text size="small" class="text-red-500!" @click="clearImageKey"
                    >清除生图 Key</ElButton
                  >
                </div>
              </div>
            </ElCollapseItem>

            <!-- 联网搜索配置（LangSearch Web Search API） -->
            <ElCollapseItem name="search">
              <template #title>
                <div class="flex items-center justify-between gap-2 w-full">
                  <div class="flex items-center gap-2">
                    <UIcon name="i-lucide-globe" class="h-4 w-4 text-(--el-color-primary)" />
                    <span class="text-[13.5px] font-medium text-(--el-text-color-primary)">联网搜索（AI 对话）</span>
                  </div>
                  <ElTag size="small" effect="light" :type="aiHasSearchKey ? 'success' : 'info'" class="shrink-0">{{
                    aiHasSearchKey ? '已启用' : '未启用'
                  }}</ElTag>
                </div>
              </template>
              <p class="mt-2 text-[12px] text-(--el-text-color-placeholder)">
                接入 LangSearch 免费 Web Search API：配置 Key 后，AI
                对话会在需要最新信息或站外资料时自动联网检索并标注来源。
                <a
                  href="https://langsearch.com/dashboard"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-(--el-color-primary)"
                  >获取 API Key</a
                >
              </p>
              <div class="space-y-3 mt-3">
                <div>
                  <label class="mb-1 block text-[12px] text-(--el-text-color-secondary)">LangSearch API 密钥</label>
                  <ElInput
                    v-model="aiForm.searchApiKey"
                    type="password"
                    show-password
                    size="small"
                    :placeholder="aiHasSearchKey ? '已配置，留空则不修改；输入新值覆盖' : '请输入 LangSearch API Key'"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2 pt-1">
                  <ElButton type="primary" size="small" :loading="aiSaving" @click="saveAi">保存联网搜索配置</ElButton>
                  <ElButton v-if="aiHasSearchKey" text size="small" class="text-red-500!" @click="clearSearchKey"
                    >清除联网搜索 Key</ElButton
                  >
                </div>
              </div>
            </ElCollapseItem>
          </ElCollapse>
        </div>
      </div>
    </div>

    <!-- 菜单管理：仅分组内排序 / 重命名 / 更换图标，不支持新增删除与修改路径 -->
    <div class="admin-card px-5 py-5">
      <div class="mb-1 flex flex-wrap items-center justify-between gap-2">
        <p class="text-[13.5px] font-medium text-(--el-text-color-primary)">菜单管理</p>
        <ElButton type="primary" size="small" :loading="menuSaving" :disabled="!menuDirty" @click="saveMenu">
          保存菜单
        </ElButton>
      </div>
      <p class="mb-4 text-[12px] text-(--el-text-color-placeholder)">
        支持分组内排序（上移 / 下移）、重命名与更换图标；不支持新增、删除菜单或修改路径。保存后侧栏立即生效。
      </p>

      <div class="space-y-4">
        <div v-for="group in menuEditGroups" :key="group.title">
          <p class="mb-1.5 text-[12px] font-medium text-(--el-text-color-secondary)">{{ group.title }}</p>
          <div class="space-y-1.5">
            <div
              v-for="(item, index) in group.items"
              :key="item.path"
              class="flex items-center gap-2 rounded-lg border border-(--el-border-color-lighter) bg-(--el-fill-color-lighter)/40 px-2.5 py-1.5"
            >
              <ElPopover :width="268" trigger="click" placement="bottom-start">
                <template #reference>
                  <button
                    type="button"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-(--el-border-color) bg-(--el-bg-color) transition-colors hover:border-(--el-color-primary)"
                    :title="item.icon"
                    @click="openIconPicker(item)"
                  >
                    <UIcon :name="item.icon" class="h-4 w-4" />
                  </button>
                </template>
                <div>
                  <p class="mb-2 text-[12px] text-(--el-text-color-secondary)">选择图标（也可手输图标名）</p>
                  <div class="grid grid-cols-9 gap-1">
                    <button
                      v-for="preset in MENU_ICON_PRESETS"
                      :key="preset"
                      type="button"
                      class="flex h-6.5 w-6.5 items-center justify-center rounded transition-colors hover:bg-(--el-fill-color)"
                      :class="
                        iconPicker.draft === preset
                          ? 'bg-(--el-color-primary-light-9) text-(--el-color-primary)'
                          : 'text-(--el-text-color-regular)'
                      "
                      :title="preset"
                      @click="iconPicker.draft = preset"
                    >
                      <UIcon :name="preset" class="h-4 w-4" />
                    </button>
                  </div>
                  <div class="mt-2 flex items-center gap-1.5">
                    <ElInput v-model="iconPicker.draft" size="small" placeholder="i-lucide-xxx" class="flex-1" />
                    <ElButton size="small" @click="applyIconDraft">使用</ElButton>
                  </div>
                </div>
              </ElPopover>

              <ElInput v-model="item.title" size="small" class="max-w-40!" maxlength="40" />
              <span class="ml-auto min-w-0 truncate text-[11px] text-(--el-text-color-placeholder)">
                {{ item.path }}
              </span>

              <div class="flex shrink-0 items-center gap-0.5">
                <ElButton
                  text
                  size="small"
                  class="px-1!"
                  :disabled="index === 0"
                  aria-label="上移"
                  @click="moveMenuItem(group, index, -1)"
                >
                  <UIcon name="i-lucide-arrow-up" class="h-3.5 w-3.5" />
                </ElButton>
                <ElButton
                  text
                  size="small"
                  class="px-1!"
                  :disabled="index === group.items.length - 1"
                  aria-label="下移"
                  @click="moveMenuItem(group, index, 1)"
                >
                  <UIcon name="i-lucide-arrow-down" class="h-3.5 w-3.5" />
                </ElButton>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
