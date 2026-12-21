/**
 * AI 自动分类与标签：根据文章标题与正文，让模型从现有分类/标签中匹配最合适的；
 * 没有合适的则由模型给出新名称，服务端自动创建后返回 id，供文章编辑页回填。
 *
 * 走与 generate 相同的 OpenAI 兼容上游与思考型模型兼容策略。
 */
interface ClassifyBody {
  title?: unknown;
  content?: unknown;
}

const MAX_TITLE = 200;
const MAX_CONTENT = 6000;
const MAX_CATEGORY_NAME = 60;
const MAX_TAG_NAME = 40;
const MAX_TAGS = 5;
const TAG_COLORS = ['#2f7cf6', '#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#64748b'];

/** 富文本正文转纯文本，控制长度，避免把整篇 HTML 塞给模型 */
function plainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CONTENT);
}

/** 从模型输出里稳健地抽取 JSON（容忍 ```json 代码块与前后多余文字） */
function extractResult(raw: string): { category: string; tags: string[] } | null {
  let text = raw.trim();
  text = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const category = typeof parsed.category === 'string' ? parsed.category.trim() : '';
    let rawTags: unknown[] = [];
    if (Array.isArray(parsed.tags)) rawTags = parsed.tags;
    else if (typeof parsed.tags === 'string') rawTags = parsed.tags.split(/[,，、]/);
    const tags = rawTags
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
    return { category, tags };
  } catch {
    return null;
  }
}

function normName(name: string): string {
  return name.trim().toLowerCase();
}

/** 生成表内唯一的 slug（中文名 slugify 会退化为 category-xxx，冲突时追加序号） */
function uniqueSlug(table: 'categories' | 'tags', name: string, prefix: string): string {
  const db = useDb();
  const base = slugify(name, prefix);
  let slug = base;
  let index = 2;
  while (db.prepare(`SELECT 1 FROM ${table} WHERE slug = ?`).get(slug)) {
    slug = `${base}-${index}`;
    index += 1;
  }
  return slug;
}

async function callUpstream(endpoint: string, apiKey: string, payload: Record<string, unknown>): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    return await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  assertRateLimit(event, 'ai-classify', 60_000, 20);

  const body = await readJson<ClassifyBody>(event);
  const title = toStr(body.title);
  if (!title) throw apiError('请先填写文章标题', 400);
  assertLength(title, MAX_TITLE, '标题');
  const content = plainText(typeof body.content === 'string' ? body.content : '');

  const config = getAiSettings();
  if (!config.apiKey) throw apiError('请先在站点设置中配置 AI API Key', 400);
  if (!config.model) throw apiError('请先在站点设置中配置 AI 模型 ID', 400);
  if (!config.baseUrl) throw apiError('请先在站点设置中配置 AI 请求地址', 400);

  const categories = listCategories();
  const tags = listTags();
  const categoryNames = categories.map((item) => item.name).join('、') || '（无）';
  const tagNames = tags.map((item) => item.name).join('、') || '（无）';

  const system = [
    '你是博客文章的分类与标签助手。根据文章标题和正文，完成两件事：',
    '1. 分类：从「现有分类」中选择最合适的一个（必须原样使用现有分类名）；如果现有分类都不合适，创建一个新的分类名（2~8 个字，概括主题，不要标点）。',
    '2. 标签：给出 2~5 个标签，优先复用「现有标签」中的名称（原样使用）；没有合适的可以新建（每个 2~8 个字）。',
    '只输出一个 JSON 对象，格式：{"category":"分类名","tags":["标签1","标签2"]}；不要输出解释、Markdown 或代码块。',
  ].join('\n');

  const user = [
    `现有分类：${categoryNames}`,
    `现有标签：${tagNames}`,
    `文章标题：${title}`,
    content ? `文章正文：\n${content}` : '',
    '请输出 JSON：',
  ]
    .filter(Boolean)
    .join('\n\n');

  const endpoint = resolveEndpoint(config.baseUrl, config.fullUrl);
  const payload: Record<string, unknown> = {
    model: config.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    stream: false,
    max_tokens: config.maxOutputTokens ?? 512,
  };
  if (typeof config.temperature === 'number') payload.temperature = config.temperature;
  if (typeof config.topP === 'number') payload.top_p = config.topP;
  applyThinkingPayload(payload, config);

  let upstream = await callUpstream(endpoint, config.apiKey, payload).catch((error) => {
    throw createError({ statusCode: 502, statusMessage: `AI 服务连接失败：${errorMessageOf(error)}` });
  });
  // 网关不认思考参数（400/422）时去掉参数降级重试一次
  if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
    await upstream.text().catch(() => '');
    const retried = { ...payload };
    delete retried.chat_template_kwargs;
    delete retried.enable_thinking;
    delete retried.reasoning_effort;
    upstream = await callUpstream(endpoint, config.apiKey, retried).catch((error) => {
      throw createError({ statusCode: 502, statusMessage: `AI 服务连接失败：${errorMessageOf(error)}` });
    });
  }
  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => '');
    throw createError({ statusCode: 502, statusMessage: `AI 服务：${describeUpstreamError(upstream.status, detail)}` });
  }

  const json = (await upstream.json().catch(() => null)) as {
    choices?: Array<{
      message?: { content?: string | null; reasoning_content?: string | null };
      finish_reason?: string;
    }>;
  } | null;
  const choice = json?.choices?.[0];
  let text = typeof choice?.message?.content === 'string' ? choice.message.content : '';
  // 思考型模型正文为空时用 Nemotron 系关闭思考参数补试一次
  if (!text.trim() && choice?.message?.reasoning_content) {
    const forced = await callUpstream(endpoint, config.apiKey, forceThinkingOffPayload(payload)).catch(() => null);
    if (forced?.ok) {
      const forcedJson = (await forced.json().catch(() => null)) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      } | null;
      const forcedText = forcedJson?.choices?.[0]?.message?.content;
      if (typeof forcedText === 'string') text = forcedText;
    }
  }
  if (!text.trim()) {
    throw createError({
      statusCode: 502,
      statusMessage:
        'AI 未返回有效分类结果（若为思考型模型，请在 AI 设置中把「思考模式」切换为「关闭思考（NVIDIA Nemotron）」）',
    });
  }

  const parsed = extractResult(text);
  if (!parsed || (!parsed.category && !parsed.tags.length)) {
    throw createError({ statusCode: 502, statusMessage: 'AI 返回的分类结果无法解析，请重试' });
  }

  const db = useDb();
  const categoryName = parsed.category.slice(0, MAX_CATEGORY_NAME).trim();
  const tagNamesWanted: string[] = [];
  const seenTags = new Set<string>();
  for (const name of parsed.tags) {
    const clean = name.slice(0, MAX_TAG_NAME).trim();
    const key = normName(clean);
    if (!clean || seenTags.has(key)) continue;
    seenTags.add(key);
    tagNamesWanted.push(clean);
    if (tagNamesWanted.length >= MAX_TAGS) break;
  }

  db.exec('BEGIN');
  try {
    // ---- 分类：优先匹配现有，没有则新建 ----
    let category: { id: number; name: string; created: boolean } | null = null;
    if (categoryName) {
      const existingCategory = categories.find((item) => normName(item.name) === normName(categoryName));
      if (existingCategory) {
        category = { id: existingCategory.id, name: existingCategory.name, created: false };
      } else {
        const slug = uniqueSlug('categories', categoryName, 'category');
        const result = db
          .prepare('INSERT INTO categories (name, slug, parent_id, description, sort) VALUES (?, ?, NULL, ?, 0)')
          .run(categoryName, slug, '');
        category = { id: Number(result.lastInsertRowid), name: categoryName, created: true };
      }
    }

    // ---- 标签：逐个匹配现有，没有则新建 ----
    const resolvedTags: Array<{ id: number; name: string; created: boolean }> = [];
    for (const name of tagNamesWanted) {
      const existingTag = tags.find((item) => normName(item.name) === normName(name));
      if (existingTag) {
        resolvedTags.push({ id: existingTag.id, name: existingTag.name, created: false });
        continue;
      }
      const slug = uniqueSlug('tags', name, 'tag');
      let hash = 0;
      for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
      const color = TAG_COLORS[hash % TAG_COLORS.length] ?? TAG_COLORS[0] ?? '#2f7cf6';
      const result = db.prepare('INSERT INTO tags (name, slug, color) VALUES (?, ?, ?)').run(name, slug, color);
      resolvedTags.push({ id: Number(result.lastInsertRowid), name, created: true });
    }

    db.exec('COMMIT');
    return ok({ category, tags: resolvedTags });
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      /* ignore */
    }
    throw error;
  }
});
