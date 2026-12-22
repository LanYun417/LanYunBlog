/**
 * AI 配置（存 settings 表 key='ai'）。
 *
 * - API Key 只服务端可读；对外接口只返回 hasApiKey 布尔值，绝不回显明文。
 * - 兼容任意 OpenAI Chat Completions 网关（硅基流动 / NVIDIA integrate / OpenAI 等）。
 * - 思考模式：不同网关关闭思考的参数不同（NVIDIA/vLLM 用 chat_template_kwargs.thinking，
 *   硅基流动 Qwen3 用 enable_thinking，OpenAI o 系列用 reasoning_effort），
 *   支持预置方案与自定义点路径；网关不认参数返回 400/422 时自动降级重试。
 * - 多模态：开启后全文润色会把正文中的图片转成 data URL 一起发给模型。
 */
import { readSetting, writeSetting } from './db';

export interface AiSettings {
  /** API Key（仅服务端使用） */
  apiKey: string;
  /** 模型 ID（在设置页按所用服务商填写） */
  model: string;
  /** 请求地址：fullUrl=false 时自动补 /chat/completions */
  baseUrl: string;
  /** 请求地址是否已是完整 chat/completions URL */
  fullUrl: boolean;
  /** 模型展示名称（可选，仅用于界面说明） */
  modelName: string;
  /** 思考模式方案 */
  thinkingMode:
    | 'none'
    | 'chat_template_thinking_false'
    | 'chat_template_enable_thinking_false'
    | 'enable_thinking_false'
    | 'reasoning_effort_low'
    | 'custom';
  /** custom 模式的点路径参数名，如 chat_template_kwargs.thinking */
  thinkingParam: string;
  /** custom 模式的参数值，"true"/"false"/数字会被解析为对应类型 */
  thinkingValue: string;
  /** 采样温度（null = 服务端默认 0.3） */
  temperature: number | null;
  /** Top P（null = 不发送） */
  topP: number | null;
  /**
   * 最大输出 token（留空 = 不下发 max_tokens，由模型按自身上限输出；
   * AI 对话不填时完全按模型最大输出，短任务（slug/摘要）留空则按任务默认）
   */
  maxOutputTokens: number | null;
  /** 输入上下文上限（token，留空默认 32768）；AI 对话超过阈值时自动压缩较早上下文 */
  maxInputTokens: number | null;
  /** slug 最大长度（默认 60，范围 20-120） */
  maxResultSlug: number | null;
  /** 是否多模态模型：开启后全文润色会把正文图片一起发给模型 */
  multimodal: boolean;
  /** 生图 API Key（仅服务端使用） */
  imageApiKey: string;
  /** 生图服务地址（Agnes 默认 https://api.agnes-ai.cn/v1） */
  imageBaseUrl: string;
  /** 生图模型 ID（默认 agnes-image-2.5-flash） */
  imageModel: string;
  /** 生图尺寸档位：1K / 2K / 3K / 4K */
  imageSize: string;
  /** 生图宽高比：16:9 等 */
  imageRatio: string;
  /** LangSearch 联网搜索 API Key（仅服务端使用，留空则不启用联网搜索） */
  searchApiKey: string;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  apiKey: '',
  /** 不给默认模型：由用户在设置页按所用网关自行填写 */
  model: '',
  /** 不给默认地址：由用户在设置页填写 OpenAI 兼容接口地址 */
  baseUrl: '',
  fullUrl: false,
  modelName: '',
  thinkingMode: 'chat_template_thinking_false',
  thinkingParam: '',
  thinkingValue: '',
  temperature: null,
  topP: null,
  maxOutputTokens: null,
  maxInputTokens: 32768,
  maxResultSlug: 60,
  multimodal: false,
  imageApiKey: '',
  imageBaseUrl: 'https://api.agnes-ai.cn/v1',
  imageModel: 'agnes-image-2.5-flash',
  imageSize: '1K',
  imageRatio: '16:9',
  searchApiKey: '',
};

const MAX_KEY_LENGTH = 512;
const MAX_MODEL_LENGTH = 256;
const MAX_URL_LENGTH = 300;
const THINKING_MODES = new Set([
  'none',
  'chat_template_thinking_false',
  'chat_template_enable_thinking_false',
  'enable_thinking_false',
  'reasoning_effort_low',
  'custom',
]);
const IMAGE_SIZES = new Set(['1K', '2K', '3K', '4K']);
const IMAGE_RATIOS = new Set(['1:1', '3:4', '4:3', '16:9', '9:16', '2:3', '3:2', '21:9']);

function clampTemperature(value: number): number | null {
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 2) : null;
}

/** 计算 chat/completions 完整端点：非完整 URL 时自动补路径（已含则不重复补） */
export function resolveEndpoint(baseUrl: string, fullUrl: boolean): string {
  const trimmed = baseUrl.replace(/\/+$/, '');
  if (fullUrl) return trimmed;
  if (/\/chat\/completions$/.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

export interface ThinkingPayloadSettings {
  thinkingMode: AiSettings['thinkingMode'];
  thinkingParam: string;
  thinkingValue: string;
}

/**
 * 构造「强制关闭思考」的兜底请求体：在原有 chat_template_kwargs 之上写入
 * enable_thinking=false + force_nonempty_content=true（NVIDIA Nemotron 系）。
 * 用于模型只返回 reasoning_content、content 为空时自动补试一次。
 */
export function forceThinkingOffPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const existing = payload.chat_template_kwargs;
  return {
    ...payload,
    chat_template_kwargs: {
      ...(typeof existing === 'object' && existing !== null ? (existing as Record<string, unknown>) : {}),
      enable_thinking: false,
      force_nonempty_content: true,
    },
  };
}

/**
 * 把思考模式的参数写入请求体（generate / test / cover 共用一份，避免各处漂移）。
 *
 * NVIDIA Nemotron 3 / 3.5 系（integrate.api.nvidia.com）：开关是
 * `chat_template_kwargs: { enable_thinking: false }`，另带 force_nonempty_content
 * 兜底「关闭思考但仍无正文」时把内容回填到 content。
 * 注意不能选注入 `chat_template_kwargs.thinking=false` 的 vLLM 预设——Nemotron 的
 * chat template 只认 enable_thinking，传 thinking 会被忽略，模型继续思考并把正文
 * 全放进 reasoning_content，导致 content 为空。
 */
export function applyThinkingPayload(payload: Record<string, unknown>, settings: ThinkingPayloadSettings): void {
  switch (settings.thinkingMode) {
    case 'chat_template_thinking_false':
      payload.chat_template_kwargs = { thinking: false };
      break;
    case 'chat_template_enable_thinking_false':
      payload.chat_template_kwargs = { enable_thinking: false, force_nonempty_content: true };
      break;
    case 'enable_thinking_false':
      payload.enable_thinking = false;
      break;
    case 'reasoning_effort_low':
      payload.reasoning_effort = 'low';
      break;
    case 'custom': {
      const path = settings.thinkingParam.trim();
      if (!path) return;
      let value: unknown = settings.thinkingValue.trim();
      if (value === 'true') value = true;
      else if (value === 'false') value = false;
      else if (/^-?\d+(\.\d+)?$/.test(String(value))) value = Number(value);
      const keys = path.split('.');
      const lastKey = keys.pop();
      if (!lastKey) return;
      let node = payload;
      for (const key of keys) {
        if (typeof node[key] !== 'object' || node[key] === null) node[key] = {};
        node = node[key] as Record<string, unknown>;
      }
      node[lastKey] = value;
      break;
    }
    default:
      // none：不注入思考参数，由模型默认行为决定
      break;
  }
}

/** 读取完整 AI 配置（含 Key，仅服务端调用） */
/**
 * 「开启思考」参数（与 applyThinkingPayload 互逆），供聊天页深度思考开关使用。
 * 对已知方案写入明确开启参数；custom / none 不注入，交给模型默认行为。
 */
export function applyThinkingEnabledPayload(payload: Record<string, unknown>, settings: ThinkingPayloadSettings): void {
  switch (settings.thinkingMode) {
    case 'chat_template_thinking_false':
      payload.chat_template_kwargs = { thinking: true };
      break;
    case 'chat_template_enable_thinking_false':
      payload.chat_template_kwargs = { enable_thinking: true };
      break;
    case 'enable_thinking_false':
      payload.enable_thinking = true;
      break;
    case 'reasoning_effort_low':
      payload.reasoning_effort = 'medium';
      break;
    default:
      // custom / none：不注入，交给模型默认行为
      break;
  }
}

export function getAiSettings(): AiSettings {
  const saved = readSetting<Partial<AiSettings>>('ai', {});
  const d = DEFAULT_AI_SETTINGS;
  return {
    apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : d.apiKey,
    model: typeof saved.model === 'string' && saved.model.trim() ? saved.model : d.model,
    baseUrl: typeof saved.baseUrl === 'string' && saved.baseUrl.trim() ? saved.baseUrl : d.baseUrl,
    fullUrl: saved.fullUrl === true,
    modelName: typeof saved.modelName === 'string' ? saved.modelName : d.modelName,
    thinkingMode: THINKING_MODES.has(String(saved.thinkingMode))
      ? (saved.thinkingMode as AiSettings['thinkingMode'])
      : d.thinkingMode,
    thinkingParam: typeof saved.thinkingParam === 'string' ? saved.thinkingParam : d.thinkingParam,
    thinkingValue: typeof saved.thinkingValue === 'string' ? saved.thinkingValue : d.thinkingValue,
    temperature: typeof saved.temperature === 'number' ? clampTemperature(saved.temperature) : d.temperature,
    topP: typeof saved.topP === 'number' ? Math.min(Math.max(saved.topP, 0), 1) : d.topP,
    maxOutputTokens:
      typeof saved.maxOutputTokens === 'number' && saved.maxOutputTokens > 0
        ? Math.min(Math.round(saved.maxOutputTokens), 65536)
        : d.maxOutputTokens,
    maxInputTokens:
      typeof saved.maxInputTokens === 'number' && saved.maxInputTokens > 0
        ? Math.min(Math.max(Math.round(saved.maxInputTokens), 1024), 2_000_000)
        : d.maxInputTokens,
    maxResultSlug:
      typeof saved.maxResultSlug === 'number' && saved.maxResultSlug > 0
        ? Math.min(120, Math.max(20, Math.round(saved.maxResultSlug)))
        : d.maxResultSlug,
    multimodal: saved.multimodal === true,
    imageApiKey: typeof saved.imageApiKey === 'string' ? saved.imageApiKey : d.imageApiKey,
    imageBaseUrl:
      typeof saved.imageBaseUrl === 'string' && saved.imageBaseUrl.trim() ? saved.imageBaseUrl : d.imageBaseUrl,
    imageModel: typeof saved.imageModel === 'string' && saved.imageModel.trim() ? saved.imageModel : d.imageModel,
    imageSize: typeof saved.imageSize === 'string' && saved.imageSize ? saved.imageSize : d.imageSize,
    imageRatio: typeof saved.imageRatio === 'string' && saved.imageRatio ? saved.imageRatio : d.imageRatio,
    searchApiKey: typeof saved.searchApiKey === 'string' ? saved.searchApiKey : d.searchApiKey,
  };
}

/** 对外暴露的安全视图：不含 Key 明文 */
export function publicAiSettings(): Omit<AiSettings, 'apiKey' | 'imageApiKey' | 'searchApiKey'> & {
  hasApiKey: boolean;
  hasImageApiKey: boolean;
  hasSearchApiKey: boolean;
} {
  const { apiKey, imageApiKey, searchApiKey, ...rest } = getAiSettings();
  return {
    ...rest,
    hasApiKey: Boolean(apiKey),
    hasImageApiKey: Boolean(imageApiKey),
    hasSearchApiKey: Boolean(searchApiKey),
  };
}

/** 更新配置：只接受白名单字段并做校验；apiKey 传空字符串表示清空 Key */
export function updateAiSettings(input: Record<string, unknown>): void {
  const current = getAiSettings();
  const next: AiSettings = { ...current };

  if (typeof input.apiKey === 'string') {
    const key = input.apiKey.trim();
    if (key.length > MAX_KEY_LENGTH) throw new Error('API Key 过长');
    next.apiKey = key;
  }
  if (typeof input.model === 'string') {
    const model = input.model.trim();
    if (!model || model.length > MAX_MODEL_LENGTH) throw new Error('模型 ID 不能为空且不能超过 256 字符');
    next.model = model;
  }
  if (typeof input.baseUrl === 'string') {
    const baseUrl = input.baseUrl.trim();
    if (baseUrl.length > MAX_URL_LENGTH) throw new Error('请求地址过长');
    if (baseUrl && !/^https?:\/\//i.test(baseUrl)) throw new Error('请求地址必须以 http:// 或 https:// 开头');
    next.baseUrl = baseUrl || DEFAULT_AI_SETTINGS.baseUrl;
  }
  if (typeof input.fullUrl === 'boolean') next.fullUrl = input.fullUrl;
  if (typeof input.modelName === 'string') {
    const name = input.modelName.trim();
    if (name.length > 64) throw new Error('模型展示名称过长');
    next.modelName = name;
  }
  if (typeof input.thinkingMode === 'string') {
    if (!THINKING_MODES.has(input.thinkingMode)) throw new Error('无效的思考模式');
    next.thinkingMode = input.thinkingMode as AiSettings['thinkingMode'];
  }
  if (typeof input.thinkingParam === 'string') {
    const param = input.thinkingParam.trim();
    // 点路径只允许字母数字下划线段，防止注入奇怪的结构
    if (param && !/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(param)) {
      throw new Error('思考参数路径格式不正确');
    }
    next.thinkingParam = param;
  }
  if (typeof input.thinkingValue === 'string') {
    if (input.thinkingValue.length > 100) throw new Error('思考参数值过长');
    next.thinkingValue = input.thinkingValue.trim();
  }
  if (input.temperature === null || typeof input.temperature === 'number') {
    next.temperature = input.temperature === null ? null : clampTemperature(input.temperature);
  }
  if (input.topP === null || typeof input.topP === 'number') {
    next.topP = input.topP === null ? null : Math.min(Math.max(input.topP, 0), 1);
  }
  if (input.maxOutputTokens === null || typeof input.maxOutputTokens === 'number') {
    next.maxOutputTokens =
      input.maxOutputTokens === null
        ? null
        : input.maxOutputTokens > 0
          ? Math.min(Math.round(input.maxOutputTokens), 65536)
          : null;
  }
  if (input.maxInputTokens === null || typeof input.maxInputTokens === 'number') {
    next.maxInputTokens =
      input.maxInputTokens === null
        ? null
        : Number.isFinite(input.maxInputTokens) && input.maxInputTokens > 0
          ? Math.min(Math.max(Math.round(input.maxInputTokens), 1024), 2_000_000)
          : null;
  }
  if (input.maxResultSlug === null || typeof input.maxResultSlug === 'number') {
    next.maxResultSlug =
      input.maxResultSlug === null ? null : Math.min(120, Math.max(20, Math.round(input.maxResultSlug)));
  }

  if (typeof input.multimodal === 'boolean') next.multimodal = input.multimodal;
  if (typeof input.imageApiKey === 'string') {
    const key = input.imageApiKey.trim();
    if (key.length > MAX_KEY_LENGTH) throw new Error('生图 API Key 过长');
    next.imageApiKey = key;
  }
  if (typeof input.imageBaseUrl === 'string') {
    const url = input.imageBaseUrl.trim();
    if (url.length > MAX_URL_LENGTH) throw new Error('生图地址过长');
    if (url && !/^https?:\/\//i.test(url)) throw new Error('生图地址必须以 http:// 或 https:// 开头');
    next.imageBaseUrl = url || DEFAULT_AI_SETTINGS.imageBaseUrl;
  }
  if (typeof input.imageModel === 'string') {
    const model = input.imageModel.trim();
    if (!model || model.length > MAX_MODEL_LENGTH) throw new Error('生图模型 ID 不能为空且不能超过 256 字符');
    next.imageModel = model;
  }
  if (typeof input.imageSize === 'string') {
    if (!IMAGE_SIZES.has(input.imageSize)) throw new Error('无效的生图尺寸');
    next.imageSize = input.imageSize;
  }
  if (typeof input.imageRatio === 'string') {
    if (!IMAGE_RATIOS.has(input.imageRatio)) throw new Error('无效的生图宽高比');
    next.imageRatio = input.imageRatio;
  }
  if (typeof input.searchApiKey === 'string') {
    const key = input.searchApiKey.trim();
    if (key.length > MAX_KEY_LENGTH) throw new Error('联网搜索 API Key 过长');
    next.searchApiKey = key;
  }

  writeSetting('ai', next);
}

/**
 * 把上游 OpenAI 兼容网关的错误响应体转成可读提示。
 *
 * NVIDIA integrate 在模型函数降级时返回 400 + { title, detail: "Function id '…': DEGRADED function cannot be invoked" }，
 * 直接透传整段 JSON 对用户没有指导意义：这里优先提取 JSON 里的 detail/error.message，
 * 并对 DEGRADED 给出明确的重试/换模型建议。
 */
export function describeUpstreamError(status: number, body: string): string {
  const raw = (body ?? '').trim();
  let detail = raw.slice(0, 300);
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const error = parsed.error;
      const candidates = [
        parsed.detail,
        typeof error === 'object' && error !== null ? (error as Record<string, unknown>).message : undefined,
        parsed.message,
        parsed.title,
      ];
      const picked = candidates.find((item): item is string => typeof item === 'string' && item.trim() !== '');
      if (picked) detail = picked.trim().slice(0, 300);
    } catch {
      // 非合法 JSON（如被截断或 HTML 错误页）：保留截断后的原始文本
    }
  }
  if (/DEGRADED function cannot be invoked/i.test(detail)) {
    return '模型当前不可用（供应商侧服务降级 DEGRADED），请稍后重试或更换模型';
  }
  return detail ? `上游返回 ${status}：${detail}` : `上游返回 HTTP ${status}`;
}
