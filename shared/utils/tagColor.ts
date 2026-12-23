/**
 * 标签自动配色（前后端共用）。
 *
 * 颜色只是视觉区分，不需要语义理解；按名称哈希取色稳定、零成本、无外部依赖，
 * 同名标签永远得到同一颜色，比调用 AI 分配更可靠也更省资源。
 * 与 AI 自动分类创建标签（classify.post.ts）、后台新建/编辑标签共用同一套色板。
 */
export const TAG_PALETTE = ['#2f7cf6', '#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#64748b'];

function hashOf(name: string): number {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return hash;
}

/** 单个标签名的稳定取色 */
export function autoTagColor(name: string): string {
  return TAG_PALETTE[hashOf(name) % TAG_PALETTE.length] ?? TAG_PALETTE[0]!;
}

/**
 * 给一批标签名分配尽量分散的颜色（用于一键补齐默认标签）：
 * 以哈希首选色为基础，若该色已被更多标签占用则让给使用次数更少的颜色。
 */
export function assignTagColors(names: string[]): Map<string, string> {
  const usage = new Map<string, number>(TAG_PALETTE.map((color) => [color, 0]));
  const result = new Map<string, string>();
  for (const name of [...names].sort((a, b) => hashOf(a) - hashOf(b))) {
    const preferred = autoTagColor(name);
    const start = TAG_PALETTE.indexOf(preferred);
    let best = preferred;
    let bestCount = usage.get(preferred) ?? 0;
    for (let i = 1; i < TAG_PALETTE.length; i++) {
      const candidate = TAG_PALETTE[(start + i) % TAG_PALETTE.length]!;
      const count = usage.get(candidate) ?? 0;
      if (count < bestCount) {
        best = candidate;
        bestCount = count;
      }
    }
    result.set(name, best);
    usage.set(best, bestCount + 1);
  }
  return result;
}
