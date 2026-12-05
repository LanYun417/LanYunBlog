<script setup lang="ts">
/**
 * hero 气泡粒子场（canvas）：
 * - 主层：大量小气泡缓慢漂移，距离够近时画半透明连线；
 * - 副层：几颗大号柔光气泡缓慢上浮，制造景深；
 * - 鼠标指针会轻微吸附附近气泡并提亮连线。
 * 全程只动 canvas，不触发布局；reduced-motion 与隐藏标签页自动停帧。
 */
const canvas = ref<HTMLCanvasElement | null>(null);

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Glow {
  x: number;
  y: number;
  r: number;
  vy: number;
}

const reduced = usePreferredReducedMotion();
let particles: Particle[] = [];
let glows: Glow[] = [];
let frame = 0;
let last = 0;
let width = 0;
let height = 0;
let dpr = 1;
const pointer = { x: -999, y: -999, active: false };

function resize(): void {
  const element = canvas.value;
  if (!element) return;
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = rect.width;
  height = rect.height;
  element.width = Math.round(width * dpr);
  element.height = Math.round(height * dpr);

  const ctx = element.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  seed();
}

function seed(): void {
  const count = Math.round(Math.min(78, Math.max(44, width / 11)));
  particles = Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.18,
    vy: (Math.random() - 0.5) * 0.18,
    r: 1.4 + Math.random() * 2.4,
  }));

  glows = Array.from({ length: 4 }, (_, index) => ({
    x: Math.random() * width,
    y: height * (0.2 + index * 0.16),
    r: 60 + Math.random() * 70,
    vy: -(0.12 + Math.random() * 0.12),
  }));
}

function draw(now: number): void {
  const element = canvas.value;
  const ctx = element?.getContext('2d');
  if (!element || !ctx || !width || !height) return;

  const delta = Math.min(48, now - last);
  last = now;
  const step = delta / 16.6667;

  ctx.clearRect(0, 0, width, height);

  // 柔光大气泡：先画，作为底层氛围
  for (const glow of glows) {
    glow.y += glow.vy * step;
    if (glow.y + glow.r < 0) {
      glow.y = height + glow.r;
      glow.x = Math.random() * width;
    }

    const gradient = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, glow.r);
    gradient.addColorStop(0, 'rgba(255,255,255,0.14)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(glow.x, glow.y, glow.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 小气泡 + 连线
  for (const p of particles) {
    p.x += p.vx * step;
    p.y += p.vy * step;

    if (p.x < -20) p.x = width + 20;
    if (p.x > width + 20) p.x = -20;
    if (p.y < -20) p.y = height + 20;
    if (p.y > height + 20) p.y = -20;

    // 鼠标吸引：轻微，制造跟随感而不抖动
    if (pointer.active && width && height) {
      const dx = pointer.x - p.x;
      const dy = pointer.y - p.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 160 && distance > 1) {
        const pull = ((160 - distance) / 160) * 0.035;
        p.x += (dx / distance) * pull * step;
        p.y += (dy / distance) * pull * step;
      }
    }

    // 双层绘制：外层柔光 + 内层亮点，气泡感更强
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const linkRange = 134;
  for (let i = 0; i < particles.length; i += 1) {
    for (let j = i + 1; j < particles.length; j += 1) {
      const a = particles[i]!;
      const b = particles[j]!;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const distance = Math.hypot(dx, dy);
      if (distance > linkRange) continue;

      const alpha = (1 - distance / linkRange) * 0.62;
      ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  frame = requestAnimationFrame(draw);
}

function start(): void {
  if (reduced.value === 'reduce') {
    renderStatic();
    return;
  }
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(draw);
}

function stop(): void {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

/** 减少动效时只画一帧静态粒子，保留视觉层次 */
function renderStatic(): void {
  const ctx = canvas.value?.getContext('2d');
  if (!ctx || !width || !height) return;

  ctx.clearRect(0, 0, width, height);
  for (const p of particles) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function onPointer(event: PointerEvent): void {
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
  pointer.x = event.clientX - rect.left;
  pointer.y = event.clientY - rect.top;
  pointer.active = true;
}

function onPointerLeave(): void {
  pointer.active = false;
}

let observer: ResizeObserver | null = null;

onMounted(() => {
  resize();
  start();

  if (canvas.value) {
    canvas.value.addEventListener('pointermove', onPointer);
    canvas.value.addEventListener('pointerleave', onPointerLeave);
  }

  observer = new ResizeObserver(() => resize());
  if (canvas.value) observer.observe(canvas.value);

  document.addEventListener('visibilitychange', handleVisibility);
});

function handleVisibility(): void {
  if (document.hidden) stop();
  else start();
}

onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
  document.removeEventListener('visibilitychange', handleVisibility);
  canvas.value?.removeEventListener('pointermove', onPointer);
  canvas.value?.removeEventListener('pointerleave', onPointerLeave);
});
</script>

<template>
  <canvas ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true" />
</template>
