/**
 * AI 文本生成（仅 slug / 摘要两种短文本任务，非流式）。
 *
 * 参考桌面 lyblog 的 AI 写作代理：走 OpenAI 兼容 chat/completions，
 * API Key 从设置页配置的 ai setting 读取，绝不回显给前端。
 */
type GenerateType = 'slug' | 'summary';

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
const MAX_RESULT_SLUG = 100;
const MAX_RESULT_SUMMARY = 400;

/** 各类型的系统提示词：严格要求只输出目标文本，不要解释/引号/Markdown */
function systemPrompt(type: GenerateType): string {
  if (type === 'slug') {
    return [
      '你是博客系统的 slug 生成器。根据用户给出的名称，生成一个英文小写 URL slug。',
      '规则：只使用小写英文字母、数字和连字符；单词间用单个连字符；不要空格、中文、引号、Markdown 或任何解释；只输出 slug 本身。',
    ].join(' ');
  }
  return [
    '你是博客摘要生成器。根据文章标题与正文，生成一段 60~120 字的中文摘要，用于列表页与 SEO 描述。',
    '规则：抓住文章核心信息，语言简洁自然；不要 Markdown、引号、前缀标签或解释；只输出摘要正文。',
  ].join(' ');
}

function userPrompt(type: GenerateType, title: string, context: string, content: string): string {
  if (type === 'slug') {
    return [`名称：${title}`, context ? `所属场景：${context}` : '', '请只输出 slug：'].filter(Boolean).join('\n');
  }
  const snippet = content.length > MAX_CONTENT ? content.slice(0, MAX_CONTENT) : content;
  return [`标题：${title}`, `正文：\n${snippet}`, '请只输出摘要：'].join('\n\n');
}

/** 清洗模型输出：slug 只留合法字符；摘要去掉代码块/引号包装与多余空白 */
function cleanResult(type: GenerateType, raw: string): string {
  let text = raw.trim();
  // 去掉模型常见的 ``` 包装与首尾引号
  text = text
    .replace(/^```[a-z]*\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  text = text.replace(/^["'「『]|["'」』]$/g, '').trim();
  if (type === 'slug') {
    text = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, MAX_RESULT_SLUG)
      .replace(/-+$/, '');
  } else {
    text = text.replace(/\s+/g, ' ').slice(0, MAX_RESULT_SUMMARY);
  }
  return text;
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);

  const body = await readBody<GenerateBody>(event);
  const type = body.type === 'slug' || body.type === 'summary' ? (body.type as GenerateType) : null;
  if (!type) throw createError({ statusCode: 400, statusMessage: '无效的生成类型' });

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title)
    throw createError({ statusCode: 400, statusMessage: type === 'slug' ? '请先填写名称' : '请先填写文章标题' });
  assertLength(title, MAX_TITLE, '名称');

  const context = typeof body.context === 'string' ? body.context.trim().slice(0, MAX_CONTEXT) : '';
  const content = typeof body.content === 'string' ? body.content.trim().slice(0, MAX_CONTENT) : '';

  const config = getAiSettings();
  if (!config.apiKey) {
    throw createError({ statusCode: 400, statusMessage: '请先在站点设置中配置 AI API Key' });
  }

  // 30s 超时：用 AbortController + setTimeout（AbortSignal.timeout 在当前 nitro 打包下会构建失败）
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);

  let upstream: Response;
  try {
    upstream = await fetch(config.baseUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: systemPrompt(type) },
          { role: 'user', content: userPrompt(type, title, context, content) },
        ],
        temperature: 0.3,
        max_tokens: type === 'slug' ? 64 : 400,
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw createError({ statusCode: 502, statusMessage: `AI 服务连接失败：${errorMessageOf(error)}` });
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok) {
    const detail = (await upstream.text().catch(() => '')).slice(0, 300);
    throw createError({
      statusCode: 502,
      statusMessage: `AI 服务返回 ${upstream.status}${detail ? `：${detail}` : ''}`,
    });
  }

  const json = (await upstream.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const raw = json?.choices?.[0]?.message?.content;
  if (typeof raw !== 'string' || !raw.trim()) {
    throw createError({ statusCode: 502, statusMessage: 'AI 未返回有效内容' });
  }

  const result = cleanResult(type, raw);
  if (!result) throw createError({ statusCode: 502, statusMessage: 'AI 生成结果无效，请重试' });

  return ok({ result });
});
