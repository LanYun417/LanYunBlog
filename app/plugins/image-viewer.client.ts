/**
 * 全局图片查看器增强：点击遮罩/空白处关闭。
 *
 * 覆盖 Element Plus ElImage 的 viewer（`el-image-viewer`，如后台文章列表封面
 * 预览、未来任何 ElImage preview 入口）。EP 的 viewer 自带的「点遮罩关闭」
 * 需要给每个 ElImage 显式传 `hide-on-click-modal`（默认 false）。
 *
 * 实现要点：EP viewer 的全屏遮罩 `.el-image-viewer__mask` 是 absolute 且
 * paint 在 canvas/img 之上——点图片本体时 hit-test 命中的也是 mask，DOM
 * 层级无法区分「点图」与「点空白」。因此用几何判断：
 * - 点击点落在图片本体矩形内 → 不关（保留拖拽/双击缩放/左右切换等 EP 行为）
 * - 点击点落在图片矩形外（真正的深色空白）或落在工具栏/圆形按钮上 → 不关
 * - 其余（空白遮罩）→ 触发关闭按钮
 * ESC 关闭 EP 默认已支持。
 *
 * 另一类灯箱（相册页 Nuxt UI UModal）由调用处传 `dismissible` 处理。
 */
export default defineNuxtPlugin(() => {
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest?.('.el-image-viewer__wrapper')) return;
      // 工具栏与各个圆形按钮（prev/next/close/操作）交给 EP 自身逻辑
      if (target.closest('.el-image-viewer__actions, .el-image-viewer__btn')) return;
      // mask 全屏覆盖导致点图时 target 也是 mask：用坐标判断是否落在图片矩形内
      const img = document.querySelector<HTMLElement>('.el-image-viewer__img');
      if (img) {
        const rect = img.getBoundingClientRect();
        const { clientX: x, clientY: y } = event as MouseEvent;
        if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return;
      }
      document.querySelector<HTMLElement>('.el-image-viewer__close')?.click();
    },
    true,
  );
});
