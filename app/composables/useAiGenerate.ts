/**
 * AI 生成按钮的公共逻辑：loading 状态、错误提示、结果回填。
 * 供分类/标签/文章表单的 slug 与文章摘要生成复用。
 */
import { generateAiTextApi, type AiGenerateInput } from '~/api';
import { errorMessage } from '~/utils/error';

export function useAiGenerate() {
  const generating = ref(false);

  /**
   * 调用 AI 生成文本并回填。
   * @param input 生成参数（type/title/context/content）
   * @param apply 结果回填回调，由调用方决定写入哪个字段
   * @param successMessage 成功提示，默认「AI 生成完成」
   */
  async function generate(
    input: AiGenerateInput,
    apply: (result: string) => void,
    successMessage = 'AI 生成完成',
  ): Promise<void> {
    if (generating.value) return;
    generating.value = true;
    try {
      const result = await generateAiTextApi(input);
      if (result) {
        apply(result);
        ElMessage.success(successMessage);
      }
    } catch (error: unknown) {
      ElMessage.error(errorMessage(error) || 'AI 生成失败');
    } finally {
      generating.value = false;
    }
  }

  return { generating, generate };
}
