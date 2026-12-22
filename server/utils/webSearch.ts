/**
 * 联网搜索工具：以 OpenAI function calling 协议暴露 web_search，
 * 让模型在需要最新信息、实时事实或站外资料时自行检索 LangSearch Web Search API。
 *
 * 仅在配置了 LangSearch API Key 时挂载；响应收敛为精简的来源列表（标题/链接/摘要），
 * 避免把整页全文塞进上下文撑爆 token。
 */
const SEARCH_ENDPOINT = 'https://api.langsearch.com/v1/web-search';
const DEFAULT_COUNT = 5;
const MAX_COUNT = 10;
const MAX_QUERY_CHARS = 200;
const MAX_SNIPPET_CHARS = 500;
const SEARCH_TIMEOUT_MS = 15_000;
const FRESHNESS_VALUES = new Set(['noLimit', 'oneDay', 'oneWeek', 'oneMonth', 'oneYear']);

/** 暴露给模型的工具定义（OpenAI tools 格式） */
export const WEB_SEARCH_TOOL: Record<string, unknown> = {
  type: 'function',
  function: {
    name: 'web_search',
    description:
      '检索互联网获取最新信息。当用户询问实时新闻、近期事件、当前数据、天气、股价、站外资料，或问题涉及时效性而你不确定时，调用此工具。返回来源标题、链接与摘要；回答时须注明来源链接。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '搜索关键词或自然语言问题，尽量具体' },
        count: { type: 'number', description: '返回条数，1-10，默认 5' },
        freshness: {
          type: 'string',
          description:
            '时间范围过滤：noLimit（默认）、oneDay、oneWeek、oneMonth、oneYear；查最新消息时用 oneWeek 或 oneMonth',
          enum: ['noLimit', 'oneDay', 'oneWeek', 'oneMonth', 'oneYear'],
        },
      },
      required: ['query'],
    },
  },
};

interface WebPageItem {
  name?: unknown;
  url?: unknown;
  snippet?: unknown;
  text?: unknown;
  datePublished?: unknown;
}

function toText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** 执行联网搜索，返回回填给模型的 JSON 字符串；失败也返回结构化 error，保证对话可继续 */
export async function executeWebSearch(apiKey: string, rawArguments: string): Promise<string> {
  let args: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(rawArguments || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      args = parsed as Record<string, unknown>;
    }
  } catch {
    // 参数不是合法 JSON：按空参数执行，下面会因 query 为空直接返回提示
  }

  const query = toText(args.query, MAX_QUERY_CHARS);
  if (!query) return JSON.stringify({ error: '缺少搜索关键词 query' });

  const countRaw = Number(args.count);
  const count = Number.isFinite(countRaw) ? Math.min(MAX_COUNT, Math.max(1, Math.round(countRaw))) : DEFAULT_COUNT;
  const freshness =
    typeof args.freshness === 'string' && FRESHNESS_VALUES.has(args.freshness) ? args.freshness : 'noLimit';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
  try {
    const response = await fetch(SEARCH_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, count, freshness, contents: { text: { maxCharacters: 1200 } } }),
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.warn('[web-search] 请求失败：', response.status, detail.slice(0, 300));
      return JSON.stringify({ error: `联网搜索服务返回 ${response.status}，可稍后重试或改用站内知识库` });
    }
    const json = (await response.json().catch(() => null)) as {
      code?: number;
      msg?: string | null;
      data?: { webPages?: { value?: WebPageItem[] } };
    } | null;
    if (!json || (typeof json.code === 'number' && json.code !== 200)) {
      return JSON.stringify({ error: `联网搜索未返回有效结果：${json?.msg || '未知错误'}` });
    }
    const items = json.data?.webPages?.value ?? [];
    const results = items
      .map((item) => {
        const url = toText(item.url, 500);
        const snippet = toText(item.text, MAX_SNIPPET_CHARS) || toText(item.snippet, MAX_SNIPPET_CHARS);
        return {
          title: toText(item.name, 200),
          url,
          snippet,
          datePublished: toText(item.datePublished, 40) || undefined,
        };
      })
      .filter((item) => item.url);
    return JSON.stringify({
      query,
      count: results.length,
      results,
      hint: results.length
        ? '请基于以上来源作答并注明来源链接；来源不足时如实说明。'
        : '未检索到相关网页，可放宽关键词重试。',
    });
  } catch (error) {
    const reason = error instanceof Error && error.name === 'AbortError' ? '请求超时' : '网络异常';
    console.warn('[web-search] 执行失败：', error);
    return JSON.stringify({ error: `联网搜索${reason}，请稍后重试或改用站内知识库` });
  } finally {
    clearTimeout(timer);
  }
}
