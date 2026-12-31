<script setup lang="ts">
const props = defineProps<{ images: { src: string; alt: string }[] }>();
const index = defineModel<number>({ required: true });
const current = computed(() => props.images[index.value]);

const MIN_SCALE = 1;
const MAX_SCALE = 8;

const stage = ref<HTMLElement | null>(null);
const scale = ref(1);
const translate = ref({ x: 0, y: 0 });
/** 拖拽/捏合进行中时关闭过渡动画，松手恢复 */
const interacting = ref(false);

const imgStyle = computed(() => ({
  transform: `translate(${translate.value.x}px, ${translate.value.y}px) scale(${scale.value})`,
  transition: interacting.value ? 'none' : 'transform 0.18s ease-out',
}));

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

/** 限制平移幅度，避免图片被甩出视野 */
function clampTranslate(): void {
  const rect = stage.value?.getBoundingClientRect();
  if (!rect) return;
  const limitX = (scale.value * rect.width) / 2 + rect.width / 2;
  const limitY = (scale.value * rect.height) / 2 + rect.height / 2;
  translate.value.x = Math.min(limitX, Math.max(-limitX, translate.value.x));
  translate.value.y = Math.min(limitY, Math.max(-limitY, translate.value.y));
}

function resetZoom(): void {
  scale.value = 1;
  translate.value = { x: 0, y: 0 };
  interacting.value = false;
}

/** 以某个屏幕坐标为锚点缩放，保持指针指向的图片内容不动 */
function zoomAt(clientX: number, clientY: number, nextScale: number): void {
  const rect = stage.value?.getBoundingClientRect();
  if (!rect) return;
  const prev = scale.value;
  const next = clampScale(nextScale);
  if (next === prev) return;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  translate.value = {
    x: translate.value.x + ((prev - next) * (clientX - cx - translate.value.x)) / prev,
    y: translate.value.y + ((prev - next) * (clientY - cy - translate.value.y)) / prev,
  };
  scale.value = next;
  if (next <= MIN_SCALE + 0.01) translate.value = { x: 0, y: 0 };
  clampTranslate();
}

function onWheel(event: WheelEvent): void {
  event.preventDefault();
  interacting.value = true;
  const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
  zoomAt(event.clientX, event.clientY, scale.value * factor);
  window.setTimeout(() => (interacting.value = false), 160);
}

function zoomStep(factor: number): void {
  const rect = stage.value?.getBoundingClientRect();
  if (!rect) return;
  interacting.value = true;
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, scale.value * factor);
  window.setTimeout(() => (interacting.value = false), 160);
}

/** 双击：在 1x 与 2.5x 之间切换，以点击点为锚 */
function onDoubleClick(event: MouseEvent): void {
  if (scale.value > MIN_SCALE + 0.01) {
    resetZoom();
    return;
  }
  interacting.value = true;
  zoomAt(event.clientX, event.clientY, 2.5);
  window.setTimeout(() => (interacting.value = false), 160);
}

/* ---------- 指针：单指拖拽平移，双指捏合缩放 ---------- */
const pointers = new Map<number, { x: number; y: number }>();
let pinchBase: { dist: number; scale: number } | null = null;
let dragBase: { x: number; y: number; tx: number; ty: number } | null = null;
/** 本次按下后是否发生了拖拽/捏合（超过阈值）：pointer capture 会把松手后的 click 目标重定向到舞台，需据此忽略 */
let dragMoved = false;
const DRAG_THRESHOLD = 4;

function onPointerDown(event: PointerEvent): void {
  if (!current.value) return;
  (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  dragMoved = false;
  interacting.value = true;
  if (pointers.size === 2) {
    const points = Array.from(pointers.values());
    const a = points[0];
    const b = points[1];
    if (!a || !b) return;
    pinchBase = {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      scale: scale.value,
    };
    dragBase = null;
    dragMoved = true;
  } else {
    dragBase = { x: event.clientX, y: event.clientY, tx: translate.value.x, ty: translate.value.y };
  }
}

function onPointerMove(event: PointerEvent): void {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

  if (pointers.size >= 2 && pinchBase) {
    dragMoved = true;
    const points = Array.from(pointers.values());
    const a = points[0];
    const b = points[1];
    if (!a || !b) return;
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    zoomAt(cx, cy, pinchBase.scale * (dist / pinchBase.dist));
    return;
  }

  const base = dragBase;
  if (!base) return;
  const dx = event.clientX - base.x;
  const dy = event.clientY - base.y;
  if (Math.hypot(dx, dy) > DRAG_THRESHOLD) dragMoved = true;
  if (scale.value > MIN_SCALE && dragMoved) {
    translate.value = { x: base.tx + dx, y: base.ty + dy };
    clampTranslate();
  }
}

/** 舞台点击：仅「未发生拖拽的空白点击」关闭（pointer capture 会把拖拽后的 click 重定向到舞台） */
function onStageClick(event: MouseEvent): void {
  if (event.target !== event.currentTarget) return;
  if (dragMoved) {
    dragMoved = false;
    return;
  }
  index.value = -1;
}

function onPointerUp(event: PointerEvent): void {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchBase = null;
  if (pointers.size === 0) {
    dragBase = null;
    interacting.value = false;
  }
}

/** 切换图片或关闭时回到初始状态 */
watch(index, resetZoom);

function move(step: number): void {
  if (props.images[index.value + step]) index.value += step;
}

useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (!current.value) return;
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key === 'ArrowRight') move(1);
  if (event.key === '+' || event.key === '=') zoomStep(1.25);
  if (event.key === '-') zoomStep(1 / 1.25);
  if (event.key === '0') resetZoom();
});
</script>

<template>
  <UModal
    :open="!!current"
    title="图片预览"
    :ui="{
      content: 'w-fit max-w-[96vw] bg-transparent shadow-none ring-0',
      overlay: 'bg-[#030b18]/90 backdrop-blur-sm',
    }"
    @update:open="!$event && (index = -1)"
  >
    <template #content>
      <div
        class="relative flex min-h-0 min-w-[min(80vw,22rem)] flex-col items-center gap-4 p-2 text-white"
        @click.self="index = -1"
      >
        <!-- 缩放舞台：滚轮/捏合缩放，拖拽平移，双击放大；点击舞台空白关闭 -->
        <div
          ref="stage"
          class="relative flex min-h-0 max-h-[72dvh] w-[min(90vw,80rem)] items-center justify-center overflow-hidden"
          @wheel="onWheel"
          @dblclick="onDoubleClick"
          @click="onStageClick"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <img
            v-if="current"
            :src="current.src"
            :alt="current.alt"
            draggable="false"
            class="max-h-[72dvh] max-w-[88vw] select-none rounded-xl object-contain will-change-transform"
            :style="imgStyle"
          />
        </div>

        <!-- 底部控制条：上一张/名称/下一张一行，缩放工具栏居中放在名称正下方 -->
        <div class="flex w-full max-w-[88vw] shrink-0 flex-col items-center gap-3">
          <div class="flex items-center justify-center gap-4">
            <button
              type="button"
              class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:cursor-default disabled:opacity-35"
              aria-label="上一张"
              :disabled="index <= 0"
              @click="move(-1)"
            >
              <UIcon name="i-lucide-chevron-left" class="size-5" />
            </button>

            <!-- 名称区固定宽度：连续切换时左右按钮位置不随名字长度跳动 -->
            <div class="w-64 min-w-0 text-center" aria-live="polite" :title="current?.alt">
              <p class="truncate text-sm">{{ current?.alt }}</p>
              <p class="mt-1 text-xs text-white/75 tabular-nums">{{ index + 1 }} / {{ images.length }}</p>
            </div>

            <button
              type="button"
              class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:cursor-default disabled:opacity-35"
              aria-label="下一张"
              :disabled="index >= images.length - 1"
              @click="move(1)"
            >
              <UIcon name="i-lucide-chevron-right" class="size-5" />
            </button>
          </div>

          <div class="flex shrink-0 items-center gap-1 rounded-full bg-white/10 p-1">
            <button
              type="button"
              class="grid size-9 cursor-pointer place-items-center rounded-full hover:bg-white/20 disabled:cursor-default disabled:opacity-35"
              aria-label="缩小"
              :disabled="scale <= MIN_SCALE + 0.01"
              @click="zoomStep(1 / 1.25)"
            >
              <UIcon name="i-lucide-zoom-out" class="size-4.5" />
            </button>
            <button
              type="button"
              class="min-w-13 cursor-pointer rounded-full px-1 py-1 text-xs tabular-nums hover:bg-white/20"
              aria-label="重置缩放"
              title="重置缩放"
              @click="resetZoom"
            >
              {{ Math.round(scale * 100) }}%
            </button>
            <button
              type="button"
              class="grid size-9 cursor-pointer place-items-center rounded-full hover:bg-white/20 disabled:cursor-default disabled:opacity-35"
              aria-label="放大"
              :disabled="scale >= MAX_SCALE - 0.01"
              @click="zoomStep(1.25)"
            >
              <UIcon name="i-lucide-zoom-in" class="size-4.5" />
            </button>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>
