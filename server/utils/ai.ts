/**
 * AI 配置（存 settings 表 key='ai'）。
 *
 * - API Key 只服务端可读；对外接口只返回 hasApiKey 布尔值，绝不回显明文。
 * - 默认走硅基流动 OpenAI 兼容端点，可在设置页改为其他兼容服务。
 */
import { readSetting, writeSetting } from './db';

export interface AiSettings {
  /** API Key（仅服务端使用） */
  apiKey: string;
  /** 模型 ID，例如 Qwen/Qwen3-8B */
  model: string;
  /** OpenAI 兼容 chat/completions 地址 */
  baseUrl: string;
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  apiKey: '',
  model: 'Qwen/Qwen2.5-7B-Instruct',
  baseUrl: 'https://api.siliconflow.cn/v1/chat/completions',
};

const MAX_KEY_LENGTH = 512;
const MAX_MODEL_LENGTH = 256;
const MAX_URL_LENGTH = 300;

/** 读取完整 AI 配置（含 Key，仅服务端调用） */
export function getAiSettings(): AiSettings {
  const saved = readSetting<Partial<AiSettings>>('ai', {});
  return {
    apiKey: typeof saved.apiKey === 'string' ? saved.apiKey : DEFAULT_AI_SETTINGS.apiKey,
    model: typeof saved.model === 'string' && saved.model.trim() ? saved.model : DEFAULT_AI_SETTINGS.model,
    baseUrl: typeof saved.baseUrl === 'string' && saved.baseUrl.trim() ? saved.baseUrl : DEFAULT_AI_SETTINGS.baseUrl,
  };
}

/** 对外暴露的安全视图：不含 Key 明文 */
export function publicAiSettings(): Omit<AiSettings, 'apiKey'> & { hasApiKey: boolean } {
  const { apiKey, ...rest } = getAiSettings();
  return { ...rest, hasApiKey: Boolean(apiKey) };
}

/** 更新配置：只接受白名单字段并做长度校验；传空字符串表示清空 Key */
export function updateAiSettings(input: { apiKey?: unknown; model?: unknown; baseUrl?: unknown }): void {
  const current = getAiSettings();
  const next: AiSettings = { ...current };

  if (typeof input.apiKey === 'string') {
    const key = input.apiKey.trim();
    if (key.length > MAX_KEY_LENGTH) throw new Error('API Key 过长');
    next.apiKey = key;
  }
  if (typeof input.model === 'string') {
    const model = input.model.trim();
    if (model.length > MAX_MODEL_LENGTH) throw new Error('模型名称过长');
    next.model = model;
  }
  if (typeof input.baseUrl === 'string') {
    const baseUrl = input.baseUrl.trim();
    if (baseUrl.length > MAX_URL_LENGTH) throw new Error('接口地址过长');
    // 只接受 http(s)，避免被写成 file:// 之类的危险协议
    if (baseUrl && !/^https?:\/\//i.test(baseUrl)) throw new Error('接口地址必须以 http:// 或 https:// 开头');
    next.baseUrl = baseUrl || DEFAULT_AI_SETTINGS.baseUrl;
  }

  writeSetting('ai', next);
}
