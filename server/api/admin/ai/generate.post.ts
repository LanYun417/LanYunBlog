/**
 * AI 文本生成（slug / 摘要 / 选中润色 / 全文润色四种任务，非流式）。
 *
 * 参考桌面 lyblog 的 AI 写作代理：走 OpenAI 兼容 chat/completions，
 * API Key 与模型参数从设置页配置读取，绝不回显给前端。
 *
 * 思考型模型兼容（NVIDIA nemotron / Qwen3 / o 系列等）：按设置注入关闭思考的
 * 参数；网关不认该参数返回 400/422 时自动降级重试；若思考仍占满输出预算
 * （finish_reason=length 且 content 为空），slug 从思考文本兜底提取，摘要提示换模型。
 */
type GenerateType = 'slug' | 'summary' | 'polish' | 'polish-article';

interface GenerateBody {
  type?: unknown;
  /** 名称/标题 */
  title?: unknown;
  /** 分类/标签上下文（可选） */
  context?: unknown;
  /** 文章正文（摘要生成用） */
  content?: unknown;
}

const MAX_TITLE = 200;
const MAX_CONTEXT = 300;
const MAX_CONTENT = 8000;
/** 全文润色：整篇文章以 HTML 传入，预算放宽到 2 万字 */
const MAX_CONTENT_ARTICLE = 20_000;
const MAX_RESULT_SLUG = 100;
const DEFAULT_MAX_RESULT_SLUG = 60; // slug 默认最大长度
const MAX_RESULT_SUMMARY = 400;
const DEFAULT_MAX_TOKENS = 512;

/** 各类型的系统提示词：严格要求只输出目标文本，不要解释/引号/Markdown */
function systemPrompt(type: GenerateType, maxSlugLen: number): string {
  if (type === 'slug') {
    return [
      '你是博客系统的 slug 生成器。根据用户给出的文章标题，生成一个英文小写 URL slug。',
      '规则：中文标题请意译为 2~6 个常见英文单词，用单个连字符连接（例如「从 0 到 1 搞定 FRP 内网穿透」→ frp-intranet-penetration-guide）；',
      '只使用小写英文字母、数字和连字符；不要空格、中文、拼音、引号、Markdown 或任何解释；',
      `不要把字母逐个拆开（错误示范：i-n-n-e-r）；长度不超过 ${maxSlugLen} 字符；只输出 slug 本身。`,
    ].join(' ');
  }
  if (type === 'polish') {
    return [
      '你是专业的中文技术博客文字编辑。润色用户给出的文本，使其更通顺、简洁、易读。',
      '规则：保持原意、语言、人称与风格；保留 Markdown 格式（标题、列表、代码块、链接）与技术术语、代码、数字不变；只输出润色后的正文，不要任何解释、引号或 Markdown 代码块包装。',
    ].join(' ');
  }
  if (type === 'polish-article') {
    return [
      '你是专业的中文技术博客编辑。润色用户给出的整篇 HTML 文章，让文字更通顺、简洁、易读。',
      '规则：输入是 HTML 片段，输出也必须是完整 HTML 片段；严格保留所有标签、层级、段落、标题、列表、引用、链接、图片与代码块结构，只改写文字内容；',
      '技术术语、代码、数字、链接地址、图片地址保持不变；保持原意、语言、人称与写作风格；',
      '只输出润色后的 HTML 正文，不要解释、引号、Markdown 代码块包装，也不要 <html>/<body> 外壳。',
    ].join(' ');
  }
  return [
    '你是博客摘要生成器。根据文章标题与正文，生成一段 60~120 字的中文摘要，用于列表页与 SEO 描述。',
    '规则：必须使用与标题和正文一致的语言（中文内容一律输出中文）；抓住文章核心信息，语言简洁自然；不要 Markdown、引号、前缀标签或解释；只输出摘要正文。',
  ].join(' ');
}

function userPrompt(type: GenerateType, title: string, _context: string, content: string): string {
  if (type === 'slug') {
    // slug 只依据名称本身生成，拼接场景描述会把模型带偏（如生成 scenario-url-encoding）
    return [`名称：${title}`, '请只输出 slug：'].join('\n');
  }
  if (type === 'polish') {
    return ['请润色以下文本：', '', content.slice(0, MAX_CONTENT)].join('\n');
  }
  if (type === 'polish-article') {
    return [
      '请润色以下 HTML 文章，保持结构与代码不变，只输出润色后的完整 HTML：',
      '',
      content.slice(0, MAX_CONTENT_ARTICLE),
    ].join('\n');
  }
  const snippet = content.length > MAX_CONTENT ? content.slice(0, MAX_CONTENT) : content;
  return [`标题：${title}`, `正文：\n${snippet}`, '请只输出摘要：'].join('\n\n');
}

/** 清洗模型输出：slug 只留合法字符；摘要去掉代码块/引号包装与多余空白 */
function cleanResult(type: GenerateType, raw: string, maxSlugLen = MAX_RESULT_SLUG): string {
  let text = raw.trim();
  // 去掉模型常见的 ``` 包装与首尾引号
  text = text
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  text = text.replace(/^["'「『]|["'」』]$/g, '').trim();
  if (type === 'slug') {
    const normalized = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const segments = normalized.split('-').filter(Boolean);
    // 模型偶尔把字母逐个拆开（"i n n e r" / "i-n-n-e-r"）：全是单字符段时合并成一个词，
    // 避免 [^a-z0-9]+ → '-' 把每个字母间隙都变成连字符
    const joined =
      segments.length > 1 && segments.every((segment) => segment.length === 1) ? segments.join('') : segments.join('-');
    text = joined.slice(0, maxSlugLen).replace(/-+$/, '');
  } else if (type === 'polish-article') {
    // 模型偶尔会套 <html>/<body> 外壳，剥掉后只留正文片段
    text = text
      .replace(/^\s*<(?:!doctype html|html)[^>]*>/i, '')
      .replace(/<\/html>\s*$/i, '')
      .replace(/^\s*<body[^>]*>/i, '')
      .replace(/<\/body>\s*$/i, '')
      .trim()
      .slice(0, MAX_CONTENT_ARTICLE);
  } else if (type === 'polish') {
    // 润色保留 Markdown 结构与换行，不做扁平化
    text = text.slice(0, MAX_CONTENT);
  } else {
    text = text.replace(/\s+/g, ' ').slice(0, MAX_RESULT_SUMMARY);
  }
  return text;
}

/** 把思考模式的参数按点路径写入请求体（值自动解析布尔/数字） */
function applyThinkingPayload(payload: Record<string, unknown>, settings: AiSettingsConfig): void {
  switch (settings.thinkingMode) {
    case 'chat_template_thinking_false':
      payload.chat_template_kwargs = { thinking: false };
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
      // none：不注入思考参数
      break;
  }
}

/** 单次调用上游 */
async function callUpstream(
  endpoint: string,
  config: { apiKey: string },
  payload: Record<string, unknown>,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    return await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

interface AiSettingsConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  fullUrl: boolean;
  thinkingMode: 'none' | 'chat_template_thinking_false' | 'enable_thinking_false' | 'reasoning_effort_low' | 'custom';
  thinkingParam: string;
  thinkingValue: string;
  temperature: number | null;
  topP: number | null;
  maxOutputTokens: number | null;
}

interface UpstreamMessage {
  content?: string | null;
  reasoning_content?: string | null;
}

interface UpstreamChoice {
  message?: UpstreamMessage;
  finish_reason?: string;
}

/** 从思考文本里提取 slug 候选（取最后一个合法片段作为兜底） */
function slugFromReasoning(reasoning: string): string {
  const matches = reasoning.toLowerCase().match(/[a-z0-9]+(?:-[a-z0-9]+)+/g) ?? [];
  return matches.length ? (matches[matches.length - 1] ?? '') : '';
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);

  // AI 调用直接消耗 API Key 额度：已登录也按 IP 限流，防脚本刷接口烧钱
  assertRateLimit(event, 'ai-generate', 60_000, 20);

  const body = await readBody<GenerateBody>(event);
  const type =
    body.type === 'slug' || body.type === 'summary' || body.type === 'polish' || body.type === 'polish-article'
      ? (body.type as GenerateType)
      : null;
  if (!type) throw createError({ statusCode: 400, statusMessage: '无效的生成类型' });

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if ((type === 'slug' || type === 'summary') && !title)
    throw createError({ statusCode: 400, statusMessage: type === 'slug' ? '请先填写名称' : '请先填写文章标题' });
  assertLength(title, MAX_TITLE, '名称');

  const maxContent = type === 'polish-article' ? MAX_CONTENT_ARTICLE : MAX_CONTENT;
  const content = typeof body.content === 'string' ? body.content.trim().slice(0, maxContent) : '';
  if ((type === 'polish' || type === 'polish-article') && !content) {
    throw createError({
      statusCode: 400,
      statusMessage: type === 'polish-article' ? '文章正文为空，无法润色' : '请先选中要润色的文字',
    });
  }

  const context = typeof body.context === 'string' ? body.context.trim().slice(0, MAX_CONTEXT) : '';

  const config = getAiSettings();
  if (!config.apiKey) {
    throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置 AI API Key' });
  }
  if (!config.model) {
    throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置 AI 模型 ID' });
  }
  if (!config.baseUrl) {
    throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置 AI 请求地址' });
  }

  // 多模态全文润色：把正文里的图片一并交给模型（本地图片转 data URL）
  const imageParts = type === 'polish-article' ? await buildAiImageParts(content, config.multimodal) : [];
  const imageHint = imageParts.length
    ? ' 用户额外提供了文章中的图片，请结合图片理解上下文；仍只输出 HTML，保留所有 img 标签与 src 原样不变。'
    : '';
  const imageFailureHint = imageParts.length
    ? '；若网关不支持图片或图片审核服务不可用，可关闭多模态或换用支持图片的网关'
    : '';
  const userContent = imageParts.length
    ? [{ type: 'text', text: userPrompt(type, title, context, content) }, ...imageParts]
    : userPrompt(type, title, context, content);

  const maxSlugLen = type === 'slug' ? (config.maxResultSlug ?? DEFAULT_MAX_RESULT_SLUG) : 0;
  const payload: Record<string, unknown> = {
    model: config.model,
    messages: [
      { role: 'system', content: systemPrompt(type, maxSlugLen) + imageHint },
      { role: 'user', content: userContent },
    ],
    stream: false,
    // 润色要输出改写后的正文，全文润色预算最大
    max_tokens:
      config.maxOutputTokens ?? (type === 'polish-article' ? 8192 : type === 'polish' ? 2048 : DEFAULT_MAX_TOKENS),
  };
  if (typeof config.temperature === 'number') payload.temperature = config.temperature;
  if (typeof config.topP === 'number') payload.top_p = config.topP;
  applyThinkingPayload(payload, config);

  const endpoint = resolveEndpoint(config.baseUrl, config.fullUrl);
  let upstream = await callUpstream(endpoint, config, payload).catch((error) => {
    throw createError({
      statusCode: 502,
      statusMessage: `AI 服务连接失败：${errorMessageOf(error)}${imageFailureHint}`,
    });
  });

  // 网关不认思考参数（400/422）时去掉参数降级重试一次
  if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
    await upstream.text().catch(() => '');
    const retried = { ...payload };
    delete retried.chat_template_kwargs;
    delete retried.enable_thinking;
    delete retried.reasoning_effort;
    upstream = await callUpstream(endpoint, config, retried).catch((error) => {
      throw createError({
        statusCode: 502,
        statusMessage: `AI 服务连接失败：${errorMessageOf(error)}${imageFailureHint}`,
      });
    });
    if (!upstream.ok) {
      const retryDetail = await upstream.text().catch(() => '');
      throw createError({
        statusCode: 502,
        statusMessage: `AI 服务：${describeUpstreamError(upstream.status, retryDetail)}${imageFailureHint}`,
      });
    }
  }

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => '');
    throw createError({
      statusCode: 502,
      statusMessage: `AI 服务：${describeUpstreamError(upstream.status, detail)}${imageFailureHint}`,
    });
  }

  const json = (await upstream.json().catch(() => null)) as { choices?: UpstreamChoice[] } | null;
  const choice = json?.choices?.[0];
  const raw = choice?.message?.content;
  const reasoning = choice?.message?.reasoning_content ?? '';

  let text = typeof raw === 'string' ? raw : '';
  // 思考型模型可能把输出全部放进 reasoning_content（content 为空）
  if (!text.trim() && reasoning) {
    if (type === 'slug') {
      text = slugFromReasoning(reasoning);
      if (!text)
        throw createError({
          statusCode: 502,
          statusMessage: '当前模型为思考型且未输出正文，请在 AI 设置的「思考模式」中选择对应的关闭方案',
        });
    } else {
      throw createError({
        statusCode: 502,
        statusMessage: '当前模型为思考型，未输出有效正文，请在 AI 设置的「思考模式」中选择对应的关闭方案',
      });
    }
  }
  if (!text.trim()) {
    const finish = choice?.finish_reason ?? '';
    throw createError({
      statusCode: 502,
      statusMessage:
        finish === 'length' ? '模型输出因长度限制被截断，可在 AI 设置中调大「最大输出 Token」' : 'AI 未返回有效内容',
    });
  }

  const result = cleanResult(type, text, maxSlugLen || MAX_RESULT_SLUG);
  if (!result) throw createError({ statusCode: 502, statusMessage: 'AI 生成结果无效，请重试' });

  return ok({ result });
});
