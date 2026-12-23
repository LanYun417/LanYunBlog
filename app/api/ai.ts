/** AI 助手：自定义模型配置、连通性测试与短文本生成（slug / 摘要） */
import { get, post, put } from './request';

export type AiThinkingMode =
  | 'none'
  | 'chat_template_thinking_false'
  | 'chat_template_enable_thinking_false'
  | 'enable_thinking_false'
  | 'reasoning_effort_low'
  | 'custom';

export interface AiSettings {
  model: string;
  baseUrl: string;
  fullUrl: boolean;
  modelName: string;
  thinkingMode: AiThinkingMode;
  thinkingParam: string;
  thinkingValue: string;
  temperature: number | null;
  topP: number | null;
  maxOutputTokens: number | null;
  /** 输入上下文上限（token），对话超限时自动压缩 */
  maxInputTokens: number | null;
  /** slug 最大长度 */
  maxResultSlug: number | null;
  /** 多模态模型：全文润色时会把正文图片一起发给模型 */
  multimodal: boolean;
  imageBaseUrl: string;
  imageModel: string;
  imageSize: string;
  imageRatio: string;
  hasApiKey: boolean;
  hasImageApiKey: boolean;
  hasSearchApiKey: boolean;
}

/** 表单可提交的配置子集（Key 可选：留空表示不修改） */
export interface AiSettingsInput {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  fullUrl?: boolean;
  modelName?: string;
  thinkingMode?: AiThinkingMode;
  thinkingParam?: string;
  thinkingValue?: string;
  temperature?: number | null;
  topP?: number | null;
  maxOutputTokens?: number | null;
  maxInputTokens?: number | null;
  maxResultSlug?: number | null;
  multimodal?: boolean;
  imageApiKey?: string;
  imageBaseUrl?: string;
  imageModel?: string;
  imageSize?: string;
  imageRatio?: string;
  searchApiKey?: string;
}

export type AiGenerateType = 'slug' | 'summary' | 'polish' | 'polish-article';

export interface AiGenerateInput {
  type: AiGenerateType;
  /** 名称/标题 */
  title: string;
  /** 分类/标签场景上下文 */
  context?: string;
  /** 文章正文（摘要生成用） */
  content?: string;
}

export interface AiTestResult {
  latencyMs: number;
  model: string;
  endpoint: string;
  reply: string;
}

/** 读取 AI 配置（脱敏，API Key 只返回是否已配置） */
export function getAiSettingsApi(): Promise<AiSettings> {
  return get<AiSettings>('/admin/ai/settings');
}

/** 保存 AI 配置；apiKey 传空字符串表示清空已保存的 Key */
export function updateAiSettingsApi(input: AiSettingsInput): Promise<AiSettings> {
  return put<AiSettings>('/admin/ai/settings', input);
}

/** 连通性测试：用表单当前值发一次真实请求（未保存也可测） */
export function testAiConnectionApi(input: AiSettingsInput): Promise<AiTestResult> {
  return post<AiTestResult>('/admin/ai/test', input);
}

/** 生成 slug 或摘要，返回纯文本结果 */
export async function generateAiTextApi(input: AiGenerateInput): Promise<string> {
  const result = await post<{ result: string }>('/admin/ai/generate', input);
  return result.result;
}

/** AI 生成文章封面：文本模型写提示词 → Agnes 生图 → 服务端转 WebP 入库 */
export function generateCoverApi(input: {
  title: string;
  content: string;
  previousUrl?: string;
  articleId?: number;
}): Promise<{ url: string; prompt: string }> {
  return post<{ url: string; prompt: string }>('/admin/ai/cover', input);
}

export interface AiClassifyResult {
  category: { id: number; name: string; created: boolean } | null;
  tags: Array<{ id: number; name: string; created: boolean }>;
}

/** AI 自动分类与标签：匹配现有分类/标签，没有合适的自动创建 */
export function classifyArticleApi(input: { title: string; content?: string }): Promise<AiClassifyResult> {
  return post<AiClassifyResult>('/admin/ai/classify', input);
}
