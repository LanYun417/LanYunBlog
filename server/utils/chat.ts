/**
 * 后台 AI 对话：会话/消息持久化、上下文自动压缩与上游流式转发。
 *
 * - 会话与消息存 SQLite 的 chat_conversations / chat_messages；
 * - 上下文超过配置的输入上限时，把较早消息交给模型压缩成摘要（存在会话上），
 *   仅保留最近若干条原文，避免对话越聊越长撞上下文上限或烧 token；
 * - 上游统一走 OpenAI 兼容 chat/completions（stream: true），复用 AI 设置的
 *   请求地址、Key、思考模式与输入/输出上限。
 */
import {
  applyThinkingEnabledPayload,
  applyThinkingPayload,
  describeUpstreamError,
  forceThinkingOffPayload,
  resolveEndpoint,
  type AiSettings,
} from './ai';
import { buildImagePartFromUrl, readAttachmentText, type AiImagePart } from './aiImages';
import { useDb } from './db';

export interface ChatConversation {
  id: number;
  title: string;
  model: string;
  summary: string;
  summarizedUntil: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChatConversationSummary {
  id: number;
  title: string;
  model: string;
  updatedAt: string;
  createdAt: string;
}

/** 对话附件：图片走 image_url 部件，文件转文本摘要注入；url 为站内 /uploads/* 路径 */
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
  /** 本条回答的生成耗时（毫秒，用户消息为 0） */
  durationMs: number;
  /** 本轮送入模型的上下文 token 数（上游未给时为估算值） */
  promptTokens: number;
  /** 本轮模型输出的 token 数 */
  completionTokens: number;
  /** 用量来源：upstream（上游回传）/ estimated（本地估算）/ 空字符串（未知） */
  usageSource: string;
  /** 用户消息携带的附件（JSON 存库，读取时解析） */
  attachments: ChatAttachment[];
  createdAt: string;
}

export interface ChatToolCall {
  id: string;
  name: string;
  arguments: string;
}

/** 多模态消息内容部件：文本或图片 */
export type ChatContentPart = { type: 'text'; text: string } | AiImagePart;

export interface ChatCompletionMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  /** 普通消息为字符串；带图片的用户消息为 parts 数组 */
  content: string | ChatContentPart[];
  /** assistant 发起的工具调用（回填历史时原样带回上游） */
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  /** role=tool 时对应的调用 id */
  tool_call_id?: string;
}

export interface ChatContextResult {
  messages: ChatCompletionMessage[];
  /** 本次请求是否实际压缩并更新了会话摘要 */
  compressed: boolean;
  summary: string;
}

interface ConversationRow {
  id: number;
  title: string;
  model: string;
  summary: string;
  summarized_until: number;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: number;
  conversation_id: number;
  role: string;
  content: string;
  reasoning: string;
  duration_ms: number;
  prompt_tokens: number;
  completion_tokens: number;
  usage_source: string;
  attachments?: string;
  created_at: string;
}

const CHAT_SYSTEM_PROMPT =
  '你是蓝云博客后台的 AI 助手。请用清晰、准确、自然的中文回答；适当使用 Markdown（标题、列表、代码块并标注语言）。不确定时如实说明，不要编造。\n\n' +
  '你可以调用工具检索本站文章知识库（search_articles 搜索、get_article 读取正文），' +
  '以及联网搜索互联网（web_search，仅在已启用时可用）。' +
  '当用户询问本站文章内容、作者观点、某个主题博客里写过什么，或需要引用站内文章作答时，' +
  '先用知识库检索再回答，并注明引用的文章标题与链接（/articles/<slug>）；' +
  '当问题涉及时效性、实时数据或站外资料时，用 web_search 联网检索并注明来源链接。' +
  '引用任何来源都要忠实于原文，知识库与联网搜索都没有依据时如实说明。';

const SUMMARY_SYSTEM_PROMPT =
  '你是对话摘要压缩器。把给出的较早对话压缩为简洁摘要，保留关键事实、用户偏好、已给结论、未完成事项与关键时间点；不要编造，不要输出开场白或解释，直接输出摘要正文。';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** 与数据库 datetime('now','localtime') 对齐的本地时间字符串，附星期便于模型判断 */
function formatChatTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} 星期${WEEKDAYS[date.getDay()]}`;
}

/** 服务器本地时区标签（如 UTC+8），帮助模型把本地时间换算到绝对时间 */
function localTimezoneLabel(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const hours = Math.floor(Math.abs(offset) / 60);
  const minutes = Math.abs(offset) % 60;
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/** 注入此刻时间与时区，并说明历史消息时间前缀的含义，让模型区分提问、回答与当前时刻 */
function timeContext(now: Date): string {
  return (
    `当前时间：${formatChatTime(now)}（${localTimezoneLabel(now)}，服务器本地时间）。` +
    '历史消息前的 [YYYY-MM-DD HH:MM:SS] 为该条消息的发送时间（用户提问或助手回答的时间）；' +
    '回答涉及「现在 / 今天 / 此刻」时，以此处「当前时间」为准。' +
    '这些时间前缀只供你理解时间线，不要在回答内容中输出、复述或模仿任何时间戳前缀，回答直接从正文开始。'
  );
}

const DEFAULT_MAX_INPUT = 32768;
/** 每条消息的协议/角色开销（token 估算） */
const MESSAGE_OVERHEAD = 6;

/** 上下文（输入）上限：留空用默认 32768 */
export function resolveContextLimit(config: AiSettings): number {
  return config.maxInputTokens ?? DEFAULT_MAX_INPUT;
}

function mapConversation(row: ConversationRow): ChatConversation {
  return {
    id: row.id,
    title: row.title,
    model: row.model,
    summary: row.summary,
    summarizedUntil: row.summarized_until,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role === 'assistant' ? 'assistant' : 'user',
    content: row.content,
    reasoning: row.reasoning,
    durationMs: row.duration_ms ?? 0,
    promptTokens: row.prompt_tokens ?? 0,
    completionTokens: row.completion_tokens ?? 0,
    usageSource: row.usage_source ?? '',
    attachments: parseAttachments(row.attachments),
    createdAt: row.created_at,
  };
}

/** 解析库里的附件 JSON，脏数据一律按空数组处理 */
function parseAttachments(raw?: string): ChatAttachment[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ChatAttachment => !!item && typeof item === 'object' && typeof item.url === 'string')
      .slice(0, 10);
  } catch {
    return [];
  }
}

export function makeConversationTitle(content: string): string {
  const clean = content.replace(/\s+/g, ' ').trim();
  return clean ? clean.slice(0, 24) : '新对话';
}

export function listConversations(): ChatConversationSummary[] {
  const rows = useDb()
    .prepare(
      'SELECT id, title, model, created_at, updated_at FROM chat_conversations ORDER BY updated_at DESC, id DESC',
    )
    .all() as Array<{ id: number; title: string; model: string; created_at: string; updated_at: string }>;
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    model: row.model,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }));
}

export function getConversation(id: number): ChatConversation | null {
  const row = useDb().prepare('SELECT * FROM chat_conversations WHERE id = ?').get(id) as ConversationRow | undefined;
  return row ? mapConversation(row) : null;
}

export function createConversation(title: string, model: string): ChatConversation {
  const result = useDb()
    .prepare('INSERT INTO chat_conversations (title, model) VALUES (?, ?)')
    .run(title || '新对话', model);
  const created = getConversation(Number(result.lastInsertRowid));
  if (!created) throw new Error('创建对话失败');
  return created;
}

export function deleteConversation(id: number): boolean {
  const result = useDb().prepare('DELETE FROM chat_conversations WHERE id = ?').run(id);
  return Number(result.changes ?? 0) > 0;
}

/** 重命名会话；返回是否命中（会话不存在时 false） */
export function renameConversation(id: number, title: string): boolean {
  const clean = title.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!clean) return false;
  const result = useDb().prepare('UPDATE chat_conversations SET title = ? WHERE id = ?').run(clean, id);
  return Number(result.changes ?? 0) > 0;
}

export function listMessages(conversationId: number): ChatMessage[] {
  const rows = useDb()
    .prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(conversationId) as unknown as MessageRow[];
  return rows.map(mapMessage);
}

/** 追加一条消息并刷新会话时间；首条用户消息自动成为标题 */
export function addMessage(
  conversationId: number,
  role: 'user' | 'assistant',
  content: string,
  reasoning = '',
  meta: {
    durationMs?: number;
    promptTokens?: number;
    completionTokens?: number;
    usageSource?: string;
    attachments?: ChatAttachment[];
  } = {},
): ChatMessage {
  const db = useDb();
  const result = db
    .prepare(
      'INSERT INTO chat_messages (conversation_id, role, content, reasoning, duration_ms, prompt_tokens, completion_tokens, usage_source, attachments) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run(
      conversationId,
      role,
      content,
      reasoning.slice(0, 20000),
      Math.max(0, Math.round(meta.durationMs ?? 0)),
      Math.max(0, Math.round(meta.promptTokens ?? 0)),
      Math.max(0, Math.round(meta.completionTokens ?? 0)),
      meta.usageSource === 'upstream' || meta.usageSource === 'estimated' ? meta.usageSource : '',
      JSON.stringify((meta.attachments ?? []).slice(0, 10)),
    );
  db.prepare("UPDATE chat_conversations SET updated_at = datetime('now', 'localtime') WHERE id = ?").run(
    conversationId,
  );
  const row = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(Number(result.lastInsertRowid)) as
    MessageRow | undefined;
  if (!row) throw new Error('消息保存失败');
  return mapMessage(row);
}

/** 首条用户消息：会话还是默认标题时用消息内容截取标题 */
export function ensureConversationTitle(conversationId: number, fallbackTitle: string): string {
  const db = useDb();
  const current = db.prepare('SELECT title FROM chat_conversations WHERE id = ?').get(conversationId) as
    { title: string } | undefined;
  if (!current) return fallbackTitle;
  if (current.title && current.title !== '新对话') return current.title;
  const title = makeConversationTitle(fallbackTitle);
  db.prepare('UPDATE chat_conversations SET title = ? WHERE id = ?').run(title, conversationId);
  return title;
}

/** 估算文本 token 数：中文/全角按约 1 token/字，英文数字按约 4 字符/token（略保守） */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  let wide = 0;
  let ascii = 0;
  for (const ch of text) {
    if ((ch.codePointAt(0) ?? 0) > 0x2e7f) wide += 1;
    else ascii += 1;
  }
  return Math.ceil(wide * 1.05 + ascii / 3.8);
}

/** 给历史消息正文加上发送时间前缀；同时用于 token 估算，保证预算一致 */
function withMessageTime(message: ChatMessage): string {
  return message.createdAt ? `[${message.createdAt}] ${message.content}` : message.content;
}

/** 附件对上下文的粗略 token 开销：图片约 1000，文本文件按截断后长度估算 */
function attachmentTokens(message: ChatMessage): number {
  let total = 0;
  for (const attachment of message.attachments ?? []) {
    if (attachment.mime.startsWith('image/')) total += 1000;
    else total += 400;
  }
  return total;
}

function messageTokens(message: ChatMessage): number {
  return estimateTokens(withMessageTime(message)) + MESSAGE_OVERHEAD + attachmentTokens(message);
}

function buildSystemPrompt(summary: string, now: Date): string {
  const base = `${CHAT_SYSTEM_PROMPT}\n\n${timeContext(now)}`;
  return summary ? `${base}\n\n[较早对话摘要（自动压缩）]\n${summary}` : base;
}

/**
 * 把待发送历史里的用户图片附件转成 data URL（仅多模态开启时调用）。
 * 只取最近 4 张，避免请求体过大与上下文膨胀。
 */
async function buildAttachmentImageMap(turns: ChatMessage[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const urls: string[] = [];
  for (const turn of turns) {
    if (turn.role !== 'user') continue;
    for (const attachment of turn.attachments ?? []) {
      if (!attachment.mime.startsWith('image/') || map.has(attachment.url) || urls.includes(attachment.url)) continue;
      urls.push(attachment.url);
    }
  }
  for (const url of urls.slice(-4)) {
    const part = await buildImagePartFromUrl(url);
    if (part) map.set(url, part.image_url.url);
  }
  return map;
}

function toTurnsMessages(
  summary: string,
  turns: ChatMessage[],
  now: Date,
  imageMap: Map<string, string>,
): ChatCompletionMessage[] {
  const messages: ChatCompletionMessage[] = [{ role: 'system', content: buildSystemPrompt(summary, now) }];
  for (const turn of turns) {
    const attachments = turn.attachments ?? [];
    if (!turn.content.trim() && !attachments.length) continue;
    let text = turn.content.trim()
      ? withMessageTime(turn)
      : `${turn.createdAt ? `[${turn.createdAt}] ` : ''}（用户发送了附件）`;
    // 文本类附件：截取正文附在消息末尾，任何文本模型都能读到
    for (const attachment of attachments) {
      if (attachment.mime.startsWith('image/')) continue;
      const excerpt = readAttachmentText(attachment.url);
      if (excerpt) text += `\n\n[附件：${attachment.name}]\n${excerpt}`;
    }
    const imageUrls =
      turn.role === 'user'
        ? attachments
            .filter((attachment) => attachment.mime.startsWith('image/'))
            .map((attachment) => imageMap.get(attachment.url))
            .filter((url): url is string => Boolean(url))
        : [];
    if (imageUrls.length) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text },
          ...imageUrls.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
        ],
      });
    } else {
      messages.push({ role: turn.role, content: text });
    }
  }
  return messages;
}

function contextTokens(summary: string, turns: ChatMessage[], now: Date): number {
  return estimateTokens(buildSystemPrompt(summary, now)) + turns.reduce((sum, turn) => sum + messageTokens(turn), 0);
}

/** 省略文中的 code 块结构保留，长消息用于摘要时截断到合理长度；保留时间便于摘要延续时间线 */
function messageForSummary(message: ChatMessage): string {
  const label = message.role === 'user' ? '用户' : '助手';
  const time = message.createdAt ? `（${message.createdAt}）` : '';
  return `${label}${time}：${message.content.slice(0, 6000)}`;
}

/** 请求上游把一段较早对话压缩成摘要；失败返回空字符串，由调用方决定降级 */
async function requestSummary(input: string, config: AiSettings): Promise<string> {
  const endpoint = resolveEndpoint(config.baseUrl, config.fullUrl);
  const payload: Record<string, unknown> = {
    model: config.model,
    messages: [
      { role: 'system', content: SUMMARY_SYSTEM_PROMPT },
      { role: 'user', content: `请压缩以下较早对话：\n\n${input}` },
    ],
    stream: false,
    max_tokens: Math.min(1024, Math.max(256, config.maxOutputTokens ?? 512)),
  };
  if (typeof config.temperature === 'number') payload.temperature = config.temperature;
  applyThinkingPayload(payload, config);

  const call = async (body: Record<string, unknown>): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    try {
      return await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  const extract = (json: unknown): string => {
    const content = (json as { choices?: Array<{ message?: { content?: string | null } }> } | null)?.choices?.[0]
      ?.message?.content;
    return typeof content === 'string' ? content.trim().slice(0, 2000) : '';
  };

  try {
    let upstream = await call(payload);
    if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
      await upstream.text().catch(() => '');
      const retried = { ...payload };
      delete retried.chat_template_kwargs;
      delete retried.enable_thinking;
      delete retried.reasoning_effort;
      upstream = await call(retried);
    }
    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      console.warn('[chat] 上下文压缩请求失败：', describeUpstreamError(upstream.status, detail));
      return '';
    }
    const json = await upstream.json().catch(() => null);
    let text = extract(json);
    if (!text) {
      // 仍为思考型输出（正文全在 reasoning_content）时用强制关闭参数补试一次
      const forced = await call(forceThinkingOffPayload(payload)).catch(() => null);
      if (forced?.ok) text = extract(await forced.json().catch(() => null));
      else await forced?.text().catch(() => '');
    }
    return text;
  } catch (error) {
    console.warn('[chat] 上下文压缩失败：', error);
    return '';
  }
}

/**
 * 为下一轮对话准备上下文。
 *
 * 当「摘要 + 未压缩消息 + 系统提示」预计超过输入上限的 85% 时：
 * 1. 从尾部保留能放进预算约 40% 的最近消息原文（至少保留最后一条）；
 * 2. 其余较早消息分批与已有摘要一起交给模型折叠成新摘要，写入会话；
 * 3. 若压缩请求失败，不写会话，仅在本次请求里丢弃最旧消息兜底，保证还能继续对话。
 */
export async function buildChatContext(
  conversation: ChatConversation,
  config: AiSettings,
  onCompressing?: () => void,
): Promise<ChatContextResult> {
  const now = new Date();
  const all = listMessages(conversation.id);
  const pending = all.filter((message) => message.id > conversation.summarizedUntil);
  // 图片附件只在多模态开启时转成 image_url 部件；未开启时仅保留文本与文件内容
  const imageMap = config.multimodal ? await buildAttachmentImageMap(pending) : new Map<string, string>();
  const inputLimit = resolveContextLimit(config);
  /*
   * 输出预算只为「上下文压缩阈值」服务，不下发给上游：
   * - 显式配置了输出上限：按配置值预留（再按输入上限的一半封顶）；
   * - 未配置：请求里根本不带 max_tokens（模型按自身上限输出），
   *   这里保守预留输入上限的 1/4，避免把上下文压得太狠。
   */
  const outputReserve =
    typeof config.maxOutputTokens === 'number' && config.maxOutputTokens > 0
      ? Math.min(config.maxOutputTokens, Math.max(256, Math.floor(inputLimit * 0.5)))
      : Math.min(8192, Math.max(1024, Math.floor(inputLimit * 0.25)));
  const budget = Math.max(1024, inputLimit - outputReserve);
  const threshold = Math.floor(budget * 0.85);

  if (contextTokens(conversation.summary, pending, now) <= threshold) {
    return {
      messages: toTurnsMessages(conversation.summary, pending, now, imageMap),
      compressed: false,
      summary: conversation.summary,
    };
  }

  // 从最新一条往前挑要保留为原文的近期消息
  const keepBudget = Math.max(800, Math.floor(budget * 0.4));
  let split = pending.length;
  let keptTokens = 0;
  let keptCount = 0;
  for (let index = pending.length - 1; index >= 0; index -= 1) {
    const turn = pending[index];
    if (!turn) continue;
    const tokens = messageTokens(turn);
    if (keptCount >= 1 && keptTokens + tokens > keepBudget) break;
    keptTokens += tokens;
    keptCount += 1;
    split = index;
  }

  const oldMessages = pending.slice(0, split);
  const keepMessages = pending.slice(split);
  if (!oldMessages.length) {
    // 仅有一条超大消息，无法压缩更早内容，原样返回
    return {
      messages: toTurnsMessages(conversation.summary, pending, now, imageMap),
      compressed: false,
      summary: conversation.summary,
    };
  }

  onCompressing?.();

  // 分批折叠旧消息，避免一次把超长历史全塞给摘要模型
  const chunkBudget = Math.max(1024, Math.floor(budget * 0.55));
  let summary = conversation.summary;
  let index = 0;
  let failed = false;
  while (index < oldMessages.length) {
    const lines: string[] = [];
    let tokens = 0;
    while (index < oldMessages.length) {
      const turn = oldMessages[index];
      if (!turn) break;
      const line = messageForSummary(turn);
      const lineTokens = estimateTokens(line);
      if (lines.length && tokens + lineTokens > chunkBudget) break;
      lines.push(line);
      tokens += lineTokens;
      index += 1;
    }
    const chunk = lines.join('\n\n');
    const input = summary ? `[已有摘要]\n${summary}\n\n[新增对话]\n${chunk}` : chunk;
    const next = await requestSummary(input, config);
    if (!next) {
      failed = true;
      break;
    }
    summary = next;
  }

  if (!failed && summary) {
    const lastOld = oldMessages[oldMessages.length - 1];
    useDb()
      .prepare('UPDATE chat_conversations SET summary = ?, summarized_until = ? WHERE id = ?')
      .run(summary, lastOld?.id ?? conversation.summarizedUntil, conversation.id);
    return {
      messages: toTurnsMessages(summary, keepMessages, now, imageMap),
      compressed: true,
      summary,
    };
  }

  // 压缩失败：不持久化，本次丢弃最旧消息直到回到预算内（始终保留最后一条）
  const trimmed = [...pending];
  while (trimmed.length > 1 && contextTokens(conversation.summary, trimmed, now) > threshold) trimmed.shift();
  return {
    messages: toTurnsMessages(conversation.summary, trimmed, now, imageMap),
    compressed: false,
    summary: conversation.summary,
  };
}

export interface ChatStreamDelta {
  content?: string;
  reasoning?: string;
}

export interface ChatStreamResult {
  content: string;
  reasoning: string;
  finishReason: string;
  /** 本轮模型请求的工具调用（finish_reason=tool_calls 时非空） */
  toolCalls: ChatToolCall[];
  /** 上游回传的 token 用量（网关未支持 include_usage 时为空，由调用方估算） */
  usage?: ChatUsage;
}

/** 单轮 token 用量 */
export interface ChatUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/** 上游流式 tool_calls 增量：按 index 拼接 id/name/arguments */
interface RawToolCallDelta {
  index?: number;
  id?: string;
  function?: { name?: string | null; arguments?: string | null };
}

function accumulateToolCalls(
  acc: Map<number, { id: string; name: string; arguments: string }>,
  parts: RawToolCallDelta[],
): void {
  for (const part of parts) {
    const index = typeof part.index === 'number' ? part.index : 0;
    const entry = acc.get(index) ?? { id: '', name: '', arguments: '' };
    if (typeof part.id === 'string' && part.id) entry.id = part.id;
    if (typeof part.function?.name === 'string' && part.function.name) entry.name += part.function.name;
    if (typeof part.function?.arguments === 'string') entry.arguments += part.function.arguments;
    acc.set(index, entry);
  }
}

/** 上游 usage 字段（OpenAI 兼容）→ 内部用量结构；缺失或全 0 时返回 undefined */
function mapUpstreamUsage(usage?: {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}): ChatUsage | undefined {
  if (!usage) return undefined;
  const promptTokens = Math.max(0, Math.round(usage.prompt_tokens ?? 0));
  const completionTokens = Math.max(0, Math.round(usage.completion_tokens ?? 0));
  const totalTokens = Math.max(0, Math.round(usage.total_tokens ?? promptTokens + completionTokens));
  if (!promptTokens && !completionTokens && !totalTokens) return undefined;
  return { promptTokens, completionTokens, totalTokens };
}

/**
 * 估算本轮 token 用量：上游未回传 usage（网关不支持 include_usage）时的兜底。
 * 上下文 token = 各条消息估算值 + 协议开销；输出 token = 生成正文估算值。
 */
/** 估算单条上下文消息的 token：字符串直接估算，多模态 parts 按文本累加、每张图片计 1000 */
function contentTokens(content: ChatCompletionMessage['content']): number {
  if (typeof content === 'string') return estimateTokens(content);
  return content.reduce((sum, part) => sum + (part.type === 'text' ? estimateTokens(part.text) : 1000), 0);
}

export function estimateUsage(messages: ChatCompletionMessage[], content: string): ChatUsage {
  const promptTokens = messages.reduce((sum, message) => sum + contentTokens(message.content) + MESSAGE_OVERHEAD, 0);
  const completionTokens = estimateTokens(content);
  return { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens };
}

/**
 * 调上游 chat/completions 并把增量转发给回调。
 * 返回完整正文、思考内容与工具调用（调用方负责落库/执行工具）。
 * 传入 tools 时按 OpenAI function calling 协议下发；网关不支持 tools 时自动降级重试。
 */
export async function streamChatCompletion(
  config: AiSettings,
  messages: ChatCompletionMessage[],
  handlers: {
    signal: AbortSignal;
    onDelta: (delta: ChatStreamDelta) => void;
    tools?: unknown[];
    /** 深度思考开关：true 开启思考；false/未传沿用 AI 设置的关闭思考方案 */
    thinking?: boolean;
  },
): Promise<ChatStreamResult> {
  const endpoint = resolveEndpoint(config.baseUrl, config.fullUrl);
  const payload: Record<string, unknown> = {
    model: config.model,
    messages,
    stream: true,
  };
  /*
   * 输出上限：
   * 设置里填了值才下发 max_tokens；留空则完全不带这个参数，
   * 让模型按自身上下文上限输出（不再用默认值兜底，避免长回答被截断）。
   */
  if (typeof config.maxOutputTokens === 'number' && config.maxOutputTokens > 0) {
    payload.max_tokens = Math.min(Math.max(64, Math.round(config.maxOutputTokens)), 65536);
  }
  // 请求上游回传 token 用量（部分网关不认 stream_options，会降级重试）
  payload.stream_options = { include_usage: true };
  if (typeof config.temperature === 'number') payload.temperature = config.temperature;
  if (typeof config.topP === 'number') payload.top_p = config.topP;
  if (handlers.tools?.length) payload.tools = handlers.tools;
  if (handlers.thinking) applyThinkingEnabledPayload(payload, config);
  else applyThinkingPayload(payload, config);

  const post = (body: Record<string, unknown>): Promise<Response> =>
    fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: handlers.signal,
    });

  const withoutThinking = (body: Record<string, unknown>): Record<string, unknown> => {
    const retried = { ...body };
    delete retried.chat_template_kwargs;
    delete retried.enable_thinking;
    delete retried.reasoning_effort;
    return retried;
  };

  const withoutStreamOptions = (body: Record<string, unknown>): Record<string, unknown> => {
    const retried = { ...body };
    delete retried.stream_options;
    return retried;
  };

  /*
   * 逐级降级重试：网关可能不认 stream_options（回传 usage）、思考参数或 tools，
   * 逐个去掉重试，保证普通对话始终可用。
   */
  const minimal = withoutThinking(withoutStreamOptions(payload));
  delete minimal.tools;
  const candidates: Array<Record<string, unknown>> = [
    payload,
    withoutStreamOptions(payload),
    withoutThinking(payload),
    minimal,
  ];

  let upstream = await post(candidates[0] as Record<string, unknown>);
  for (let index = 1; index < candidates.length; index += 1) {
    if (upstream.ok || (upstream.status !== 400 && upstream.status !== 422)) break;
    await upstream.text().catch(() => '');
    upstream = await post(candidates[index] as Record<string, unknown>);
  }
  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => '');
    throw new Error(`AI 服务：${describeUpstreamError(upstream.status, detail)}`);
  }

  const contentType = upstream.headers.get('content-type') ?? '';
  if (!contentType.includes('text/event-stream') || !upstream.body) {
    // 网关忽略 stream 参数直接返回完整 JSON 时也要能正常展示
    const json = (await upstream.json().catch(() => null)) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          reasoning_content?: string | null;
          tool_calls?: Array<{ id?: string; function?: { name?: string | null; arguments?: string | null } }>;
        };
        finish_reason?: string;
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    } | null;
    const message = json?.choices?.[0]?.message;
    const content = typeof message?.content === 'string' ? message.content : '';
    const reasoning = typeof message?.reasoning_content === 'string' ? message.reasoning_content : '';
    const toolCalls: ChatToolCall[] = (message?.tool_calls ?? [])
      .map((call, index) => ({
        id: call.id || `call_${index}`,
        name: call.function?.name ?? '',
        arguments: call.function?.arguments ?? '',
      }))
      .filter((call) => call.name);
    if (reasoning) handlers.onDelta({ reasoning });
    if (content) handlers.onDelta({ content });
    return {
      content,
      reasoning,
      finishReason: json?.choices?.[0]?.finish_reason ?? 'stop',
      toolCalls,
      usage: mapUpstreamUsage(json?.usage),
    };
  }

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let content = '';
  let reasoning = '';
  let finishReason = '';
  let usage: ChatUsage | undefined;
  const toolAcc = new Map<number, { id: string; name: string; arguments: string }>();

  const consumeLine = (rawLine: string): void => {
    const line = rawLine.replace(/\r$/, '');
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (!data || data === '[DONE]') return;
    try {
      const parsed = JSON.parse(data) as {
        choices?: Array<{
          delta?: {
            content?: string | null;
            reasoning_content?: string | null;
            reasoning?: string | null;
            tool_calls?: RawToolCallDelta[];
          };
          finish_reason?: string | null;
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      };
      // 上游回传的 token 用量（stream_options.include_usage）：与正文增量分开发送
      const upstreamUsage = mapUpstreamUsage(parsed.usage);
      if (upstreamUsage) usage = upstreamUsage;
      const choice = parsed.choices?.[0];
      const delta = choice?.delta;
      if (!delta) return;
      if (Array.isArray(delta.tool_calls)) accumulateToolCalls(toolAcc, delta.tool_calls);
      const reasonPart =
        typeof delta.reasoning_content === 'string'
          ? delta.reasoning_content
          : typeof delta.reasoning === 'string'
            ? delta.reasoning
            : '';
      if (reasonPart) {
        reasoning += reasonPart;
        handlers.onDelta({ reasoning: reasonPart });
      }
      if (typeof delta.content === 'string' && delta.content) {
        content += delta.content;
        handlers.onDelta({ content: delta.content });
      }
      if (choice?.finish_reason) finishReason = choice.finish_reason;
    } catch {
      // 非 JSON 心跳/注释行直接忽略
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

  const toolCalls: ChatToolCall[] = [...toolAcc.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, call]) => ({
      id: call.id || `call_${index}`,
      name: call.name,
      arguments: call.arguments,
    }))
    .filter((call) => call.name);

  return { content, reasoning, finishReason, toolCalls, usage };
}
