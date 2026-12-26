/** 首页和关于页共用，浏览器不支持剪贴板 API 时回退到文本选择。 */
export function useCopyContact() {
  const toast = useToast();

  async function copyContact(label: string, value: string): Promise<boolean> {
    if (!value) return false;
    let copied: boolean;
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      const input = document.createElement('textarea');
      input.value = value;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      try {
        input.select();
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      } finally {
        input.remove();
      }
    }

    if (copied) toast.add({ title: `${label}已复制`, icon: 'i-lucide-check', color: 'success' });
    else toast.add({ title: '复制失败，请手动复制', description: value, color: 'warning' });
    return copied;
  }

  return { copyContact };
}
