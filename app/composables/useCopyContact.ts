/**
 * 联系方式点击复制：优先用 Clipboard API，非 HTTPS / 权限拒绝时降级 textarea + execCommand。
 * 首页 HeroBanner 与侧栏 SidebarPanel 共用，保证行为一致。
 */
export function useCopyContact() {
  async function copyContact(label: string, value: string): Promise<void> {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      ElMessage.success(`已复制${label}：${value}`);
    } catch {
      const input = document.createElement('textarea');
      input.value = value;
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(input);
      if (copied) ElMessage.success(`已复制${label}：${value}`);
      else ElMessage.error(`复制失败，请手动复制：${value}`);
    }
  }

  return { copyContact };
}
