/**
 * 回答开头时间前缀过滤器。
 *
 * 历史消息前带 [YYYY-MM-DD HH:MM:SS] 发送时间，模型有时会模仿该格式并输出到回答开头。
 * 流式转发时先缓冲开头少量字符：确认是时间前缀就剥掉，不是则原样放出。
 */
export function createLeadingTimeFilter(): { push: (chunk: string) => string; flush: () => string } {
  const TIME_PREFIX = /^\s*\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\]\s*/;
  const MAX_PREFIX_LENGTH = 24;
  let buffer = '';
  let resolved = false;
  let stripLeadingSpace = false;

  const decide = (): string => {
    const matched = buffer.match(TIME_PREFIX);
    if (matched) {
      const rest = buffer.slice(matched[0].length);
      buffer = '';
      if (rest) {
        resolved = true;
        return rest;
      }
      stripLeadingSpace = true;
      return '';
    }
    // 仍可能只是时间前缀的开头：以 [ 开头且目前只含数字、横杠、冒号、空格、右括号
    if (buffer.length <= MAX_PREFIX_LENGTH && /^\s*\[[\d\- :\]]*$/.test(buffer)) return '';
    const rest = buffer;
    buffer = '';
    resolved = true;
    return rest;
  };

  return {
    push(chunk: string): string {
      if (resolved) return chunk;
      if (stripLeadingSpace) {
        stripLeadingSpace = false;
        const trimmed = chunk.replace(/^\s+/, '');
        if (!trimmed) return '';
        buffer += trimmed;
      } else {
        buffer += chunk;
      }
      return decide();
    },
    flush(): string {
      if (resolved) return '';
      const rest = buffer;
      buffer = '';
      resolved = true;
      return rest;
    },
  };
}
