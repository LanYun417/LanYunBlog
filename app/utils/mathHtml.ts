/**
 * 在富文本 HTML 的文本节点中渲染 LaTeX 公式（KaTeX）。
 *
 * 文章正文由 UEditor 保存为 HTML，不适合整段交给 Markdown 解析；
 * 这里按「标签 / 文本」切分，只处理文本节点里的 $$...$$（块级）与 $...$（行内），
 * 并跳过 <pre> / <code> / <script> / <style> 内部，避免破坏代码与标签属性。
 */
import katex from 'katex';

const SKIP_TAGS = new Set(['pre', 'code', 'script', 'style', 'textarea']);

function renderMathText(text: string): string {
  if (!text.includes('$')) return text;
  const tokens: Array<{ token: string; html: string }> = [];
  const stash = (tex: string, display: boolean): string => {
    const token = `\u0000XLYMATH${tokens.length}\u0000`;
    const html = katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: false });
    tokens.push({
      token,
      html: display
        ? `<span class="katex-article-block">${html}</span>`
        : `<span class="katex-article-inline">${html}</span>`,
    });
    return token;
  };

  let out = text.replace(/\$\$([\s\S]+?)\$\$/g, (_match, tex: string) => stash(tex.trim(), true));
  // 行内公式：$ 后不能紧跟空格，避免误伤货币金额
  out = out.replace(/(?<!\\)\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, (_match, tex: string) => stash(tex.trim(), false));
  for (const { token, html } of tokens) out = out.replaceAll(token, html);
  return out;
}

export function renderMathInHtml(html: string): string {
  if (!html || !html.includes('$')) return html;
  let skipDepth = 0;

  return html.replace(
    /(<\/?([a-zA-Z][\w-]*)\b[^>]*>)|([^<]+)/g,
    (match, tag: string | undefined, name: string | undefined, text: string | undefined) => {
      if (tag) {
        const lower = name?.toLowerCase() ?? '';
        if (SKIP_TAGS.has(lower)) {
          if (tag.startsWith('</')) skipDepth = Math.max(0, skipDepth - 1);
          else if (!tag.endsWith('/>')) skipDepth += 1;
        }
        return tag;
      }
      return skipDepth > 0 || !text ? match : renderMathText(text);
    },
  );
}
