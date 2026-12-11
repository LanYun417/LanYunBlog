<script setup lang="ts">
/**
 * 弹窗二次封装（参考 zyf saf-web 的 BasicDialog，基于 Element Plus ElDialog）。
 *
 * - 受控显隐：调用方用 v-model 持有开关状态，组件用 defineModel 双向绑定；
 * - 响应式宽度：视口 ≤768px 自动压到 98%，固定宽度不再溢出移动端；
 * - 默认 footer 为「取消 / 确定」：确定只 emit confirm，是否关闭由调用方决定
 *   （表单校验失败时不应关闭）；自定义 footer 用 #footer 插槽；
 * - 默认禁止点击遮罩关闭，防止手误丢失表单数据；确需开启时透传
 *   :close-on-click-modal="true" 即可覆盖；
 * - 可选内容区内部滚动（宽体长表单弹窗开启后底部按钮不会被挤出视口）；
 * - 其余 ElDialog 属性/事件（append-to-body、destroy-on-close、@open 等）全量透传。
 */
defineOptions({ name: 'AdminDialog', inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    /** 弹窗标题 */
    title?: string;
    /** 桌面端宽度；窄屏自动压为 98% */
    width?: string | number;
    /** 确定按钮 loading（默认 footer 时生效） */
    confirmLoading?: boolean;
    /** 确定按钮禁用（默认 footer 时生效） */
    confirmDisabled?: boolean;
    /** 是否渲染默认 footer；自定义 footer 时用 #footer 插槽 */
    showFooter?: boolean;
    cancelText?: string;
    confirmText?: string;
    /** 内容区是否启用内部滚动（宽体长表单建议开启） */
    scrollable?: boolean;
    /** 内容滚动区最大高度，内容短时自动收缩 */
    scrollMaxHeight?: string | number;
  }>(),
  {
    title: '',
    width: '520px',
    confirmLoading: false,
    confirmDisabled: false,
    showFooter: true,
    cancelText: '取消',
    confirmText: '确定',
    scrollable: false,
    scrollMaxHeight: 'calc(100vh - 220px)',
  },
);

const emit = defineEmits<{
  (e: 'confirm'): void;
}>();

/** 显隐双向绑定 */
const visible = defineModel<boolean>({ required: true });

const { width: windowWidth } = useWindowSize();

/** 响应式宽度：小屏自动压缩 */
const responsiveWidth = computed(() => {
  if (windowWidth.value > 0 && windowWidth.value <= 768) return '98%';
  return typeof props.width === 'number' ? `${props.width}px` : props.width;
});

/** 取消：仅关闭弹窗，调用方通过 v-model 感知 */
function handleCancel(): void {
  visible.value = false;
}

/** 确定：关闭行为交由调用方（校验失败时不应关闭） */
function handleConfirm(): void {
  emit('confirm');
}
</script>

<template>
  <ElDialog v-model="visible" :title="title" :width="responsiveWidth" :close-on-click-modal="false" v-bind="$attrs">
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>

    <ElScrollbar v-if="scrollable" class="pr-1" :max-height="scrollMaxHeight">
      <slot />
    </ElScrollbar>
    <slot v-else />

    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
    <template v-else-if="showFooter" #footer>
      <ElButton @click="handleCancel">{{ cancelText }}</ElButton>
      <ElButton type="primary" :loading="confirmLoading" :disabled="confirmDisabled" @click="handleConfirm">
        {{ confirmText }}
      </ElButton>
    </template>
  </ElDialog>
</template>
