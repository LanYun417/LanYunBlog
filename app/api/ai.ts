/** AI 助手：配置读写与短文本生成（slug / 摘要） */
import { get, post, put } from './request';

export interface AiSettings {
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
}

export type AiGenerateType = 'slug' | 'summary';

export interface AiGenerateInput {
  type: AiGenerateType;
  /** 名称/标题 */
  title: string;
  /** 分类/标签场景上下文 */
  context?: string;
  /** 文章正文（摘要生成用） */
  content?: string;
}

/** 读取 AI 配置（脱敏，API Key 只返回是否已配置） */
export function getAiSettingsApi(): Promise<AiSettings> {
  return get<AiSettings>('/admin/ai/settings');
}

/** 保存 AI 配置；apiKey 传空字符串表示清空已保存的 Key */
export function updateAiSettingsApi(input: { apiKey?: string; model?: string; baseUrl?: string }): Promise<AiSettings> {
  return put<AiSettings>('/admin/ai/settings', input);
}

/** 生成 slug 或摘要，返回纯文本结果 */
export async function generateAiTextApi(input: AiGenerateInput): Promise<string> {
  const result = await post<{ result: string }>('/admin/ai/generate', input);
  return result.result;
}
