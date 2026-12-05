<script setup lang="ts">
/**
 * hero 气泡粒子（对齐 Lyblog 的效果）：
 * 固定 30 个蓝色小点缓慢漂移，距离够近时画浅蓝连线。
 * 没有鼠标吸附、柔光气泡等附加特效——保持克制。
 * reduced-motion 与后台标签页自动停帧。
 */
const canvas = ref<HTMLCanvasElement | null>(null);

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

const reduced = usePreferredReducedMotion();
let particles: Particle[] = [];
let frame = 0;
let last = 0;
let width = 0;
let height = 0;
let dpr = 1;

const COUNT = 30;
const LINK_RANGE = 130;
const PARTICLE_COLOR = 'rgba(43, 127, 255, 0.85)';
const LINK_COLOR = 'rgba(64, 158, 255, 0.5)';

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
  particles = Array.from({ length: COUNT }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.4,
    vy: (Math.random() - 0.5) * 0.4,
    r: 1.5 + Math.random() * 1.5,
  }));
}

function render(now: number): void {
  const ctx = canvas.value?.getContext('2d');
  if (!ctx || !width || !height) return;

  const delta = Math.min(48, now - last);
  last = now;
  const step = delta / 16.6667;

  ctx.clearRect(0, 0, width, height);

  for (const p of particles) {
    p.x += p.vx * step;
    p.y += p.vy * step;

    if (p.x < 0 || p.x > width) p.vx *= -1;
    if (p.y < 0 || p.y > height) p.vy *= -1;
    p.x = Math.min(width, Math.max(0, p.x));
    p.y = Math.min(height, Math.max(0, p.y));
  }

  ctx.strokeStyle = LINK_COLOR;
  ctx.lineWidth = 1;
  for (let i = 0; i < particles.length; i += 1) {
    for (let j = i + 1; j < particles.length; j += 1) {
      const a = particles[i]!;
      const b = particles[j]!;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > LINK_RANGE) continue;
      ctx.globalAlpha = 1 - distance / LINK_RANGE;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = PARTICLE_COLOR;
  for (const p of particles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  frame = requestAnimationFrame(render);
}

function start(): void {
  if (reduced.value === 'reduce') {
    renderStatic();
    return;
  }
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(render);
}

function stop(): void {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

/** 减少动效时只画一帧，保留同样的视觉层次 */
function renderStatic(): void {
  const ctx = canvas.value?.getContext('2d');
  if (!ctx || !width || !height) return;

  ctx.clearRect(0, 0, width, height);
  for (const p of particles) {
    ctx.fillStyle = PARTICLE_COLOR;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function onVisibility(): void {
  if (document.hidden) stop();
  else start();
}

let observer: ResizeObserver | null = null;

onMounted(() => {
  resize();
  start();
  observer = new ResizeObserver(() => resize());
  if (canvas.value) observer.observe(canvas.value);
  document.addEventListener('visibilitychange', onVisibility);
});

onBeforeUnmount(() => {
  stop();
  observer?.disconnect();
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<template>
  <canvas ref="canvas" class="absolute inset-0 h-full w-full" aria-hidden="true" />
</template>
