/** 后台 AI 对话：会话管理 + SSE 流式发送 + 临时附件上传 */
import { apiFetch } from '~/utils/api';
import { del, get, put } from './request';

export interface ChatConversationSummary {
  id: number;
  title: string;
  model: string;
  updatedAt: string;
  createdAt: string;
}

export interface ChatConversation extends ChatConversationSummary {
  summary: string;
  summarizedUntil: number;
}

export interface ChatAttachment {
  url: string;
  name: string;
  mime: string;
  size: number;
}

export interface ChatMessage {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant';
  content: string;
  reasoning: string;
  /** 本条回答的生成耗时（毫秒） */
  durationMs: number;
  /** 本轮送入模型的上下文 token 数 */
  promptTokens: number;
  /** 本轮模型输出的 token 数 */
  completionTokens: number;
  /** 用量来源：upstream / estimated / 空字符串（历史记录未知） */
  usageSource: string;
  /** 用户消息携带的附件 */
  attachments: ChatAttachment[];
  createdAt: string;
}

/** 单轮 token 用量 */
export interface ChatUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** 上下文（输入）上限 */
  contextLimit: number;
  /** upstream = 上游回传；estimated = 本地估算 */
  source: 'upstream' | 'estimated';
}

export type ChatStreamEvent =
  | {
      type: 'start';
      conversationId: number;
      title: string;
      model: string;
      userMessageId?: number;
      userCreatedAt?: string;
    }
  | { type: 'status'; text: string }
  | { type: 'compressed'; summary: string }
  | { type: 'reasoning'; content: string }
  | { type: 'content'; content: string }
  | ({ type: 'usage' } & ChatUsage)
  | {
      type: 'done';
      conversationId: number;
      title: string;
      messageId: number;
      createdAt?: string;
      content: string;
      reasoning: string;
      compressed: boolean;
      /** 本轮回答耗时（毫秒） */
      durationMs?: number;
    }
  | { type: 'error'; message: string }
  | { type: 'aborted'; conversationId: number; createdAt?: string };

export function listChatConversationsApi(): Promise<ChatConversationSummary[]> {
  return get<ChatConversationSummary[]>('/admin/chat/conversations');
}

export function getChatConversationApi(
  id: number,
): Promise<{ conversation: ChatConversation; messages: ChatMessage[] }> {
  return get<{ conversation: ChatConversation; messages: ChatMessage[] }>(`/admin/chat/conversations/${id}`);
}

export function renameChatConversationApi(id: number, title: string): Promise<{ ok: boolean }> {
  return put<{ ok: boolean }>(`/admin/chat/conversations/${id}`, { title });
}

export function deleteChatConversationApi(id: number): Promise<{ ok: boolean }> {
  return del<{ ok: boolean }>(`/admin/chat/conversations/${id}`);
}

/**
 * 发送消息并读取 SSE 流。
 * HTTP 非 2xx（未配置、限流、对话不存在等）会解析统一错误体并抛出带 message 的 Error。
 */
export async function streamChatApi(
  input: {
    conversationId?: number;
    content: string;
    thinking?: boolean;
    webSearch?: boolean;
    attachments?: ChatAttachment[];
  },
  options: { signal?: AbortSignal; onEvent: (event: ChatStreamEvent) => void },
): Promise<void> {
  const response = await fetch('/api/admin/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal: options.signal,
  });

  if (!response.ok) {
    let message = `请求失败（HTTP ${response.status}）`;
    try {
      const data = (await response.json()) as { message?: unknown };
      if (typeof data.message === 'string' && data.message) message = data.message;
    } catch {
      // 非 JSON 错误体保留默认提示
    }
    throw new Error(message);
  }
  if (!response.body) throw new Error('当前浏览器不支持流式响应');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const consumeLine = (rawLine: string): void => {
    const line = rawLine.replace(/\r$/, '');
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (!data) return;
    try {
      options.onEvent(JSON.parse(data) as ChatStreamEvent);
    } catch {
      // 忽略无法解析的心跳/注释
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline >= 0) {
      consumeLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) {
    for (const line of buffer.split('\n')) consumeLine(line);
  }
}

/** 对话临时附件上传：不进文件管理，按内容哈希落盘、7 天自动清理 */
export function uploadChatAttachmentApi(form: FormData): Promise<{ file: ChatAttachment }> {
  return apiFetch('/api/admin/chat/upload', { method: 'POST', body: form });
}
