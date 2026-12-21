/**
 * 全局 AI 思考模式中属于「关闭思考」的方案（前后端共用）：
 * 这些模式下视为模型本身不支持思考——聊天页不显示深度思考开关，后端也忽略 thinking=true。
 * 其余模式（低思考 / 不调整 / 自定义）保留开关，开启思考时沿用全局方案的反向参数。
 */
const THINKING_OFF_MODES = [
  'chat_template_thinking_false',
  'chat_template_enable_thinking_false',
  'enable_thinking_false',
];

export function isThinkingOffMode(mode: string): boolean {
  return THINKING_OFF_MODES.includes(mode);
}
