<script setup lang="ts">
import type { SiteContext } from '#shared/types/blog';

const props = defineProps<{
  archives: SiteContext['archives'];
  month: string;
  day?: string;
  days?: Record<string, number>;
}>();
const emit = defineEmits<{ select: [month: string, day?: string] }>();
const expanded = ref(false);
const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
const index = computed(() => props.archives.findIndex((item) => item.month === props.month));
const older = computed(() => props.archives[index.value + 1]);
const newer = computed(() => props.archives[index.value - 1]);
const calendar = computed(() => {
  const start = new Date(`${props.month}-01T00:00:00Z`);
  const length = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const offset = (start.getUTCDay() + 6) % 7;
  return Array.from({ length }, (_, i) => {
    const value = String(i + 1).padStart(2, '0');
    const count = props.days?.[value] ?? 0;
    return {
      value,
      count,
      column: i === 0 ? offset + 1 : undefined,
      label: `${monthLabel(props.month)} ${i + 1} 日，${count} 篇文章`,
    };
  });
});

function monthLabel(month: string) {
  return `${month.slice(0, 4)} 年 ${Number(month.slice(-2))} 月`;
}
function selectDay(value?: string) {
  emit('select', props.month, props.day === value ? undefined : value);
  expanded.value = false;
}
</script>

<template>
  <aside class="blog-sidebar grid min-w-0 gap-5" aria-label="归档日期">
    <section class="blog-panel px-4 py-3 sm:px-5 lg:py-5">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <UIcon name="i-lucide-calendar-days" class="size-5 text-primary" />
          <span class="hidden font-bold lg:block lg:text-[17px]">{{ monthLabel(month) }}</span>
          <select
            class="max-w-40 bg-transparent text-sm font-semibold lg:hidden"
            aria-label="选择月份"
            :value="month"
            @change="emit('select', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="item in archives" :key="item.month" :value="item.month" class="bg-(--ly-card-bg)">
              {{ monthLabel(item.month) }}
            </option>
          </select>
        </div>
        <div class="hidden items-center gap-1 lg:flex">
          <button
            type="button"
            class="month-arrow"
            :disabled="!older"
            aria-label="上一个有文章的月份"
            @click="older && emit('select', older.month)"
          >
            <UIcon name="i-lucide-chevron-left" class="size-4.5" />
          </button>
          <button
            type="button"
            class="month-arrow"
            :disabled="!newer"
            aria-label="下一个有文章的月份"
            @click="newer && emit('select', newer.month)"
          >
            <UIcon name="i-lucide-chevron-right" class="size-4.5" />
          </button>
        </div>
        <button
          type="button"
          class="flex min-h-8 items-center gap-1 text-sm text-primary lg:hidden"
          aria-controls="publication-days"
          :aria-expanded="expanded"
          @click="expanded = !expanded"
        >
          {{ expanded ? '收起日历' : '按日筛选' }}
          <UIcon name="i-lucide-chevron-down" class="size-4" :class="{ 'rotate-180': expanded }" />
        </button>
      </div>
      <button
        v-if="day && !expanded"
        type="button"
        class="mt-2 inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1.5 text-sm text-primary lg:hidden"
        aria-label="查看整月"
        @click="selectDay()"
      >
        {{ Number(day) }} 日 <UIcon name="i-lucide-x" class="size-4" />
      </button>
      <div id="publication-days" :class="expanded ? 'block' : 'hidden lg:block'">
        <div class="mt-4 grid grid-cols-7 justify-items-center gap-y-1.5 text-sm tabular-nums">
          <span v-for="w in weekdays" :key="w" class="mb-1 text-[13px] font-medium text-muted">{{ w }}</span>
          <button
            v-for="(cell, i) in calendar"
            :key="cell.value"
            type="button"
            :disabled="!cell.count"
            :aria-label="cell.label"
            :title="cell.count ? cell.label : undefined"
            :aria-pressed="day === cell.value"
            :style="{ gridColumnStart: cell.column }"
            class="grid size-8 place-items-center rounded-lg font-medium transition-colors sm:size-8.5"
            :class="
              day === cell.value
                ? 'bg-[#226fe8] text-white'
                : cell.count
                  ? 'bg-primary/10 text-(--ly-accent) hover:bg-primary/20'
                  : 'text-dimmed'
            "
            @click="selectDay(cell.value)"
          >
            {{ i + 1 }}
          </button>
        </div>
        <div
          class="mt-4 flex min-h-7 items-center justify-between border-t border-(--ly-card-border) pt-4 text-[13px] text-muted"
        >
          <span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-primary/15"></span>有文章的日期</span>
          <button v-if="day" type="button" class="font-medium text-primary hover:underline" @click="selectDay()">
            查看整月
          </button>
          <span v-else-if="days">共 {{ Object.keys(days).length }} 天</span>
        </div>
      </div>
    </section>
    <nav v-if="archives.length > 1" aria-label="按月浏览" class="blog-panel hidden p-5 lg:block">
      <h2 class="mb-3 flex items-center gap-2 text-[17px] font-bold">
        <UIcon name="i-lucide-archive" class="size-5 text-primary" />按月浏览
      </h2>
      <div class="space-y-1">
        <button
          v-for="item in archives"
          :key="item.month"
          type="button"
          :aria-pressed="month === item.month"
          class="flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-sm text-muted transition-colors hover:bg-(--ly-soft-bg) aria-pressed:bg-primary/10 aria-pressed:font-semibold aria-pressed:text-primary"
          @click="emit('select', item.month)"
        >
          <span class="size-1.5 rounded-full bg-current"></span>
          {{ monthLabel(item.month) }}
          <span class="ml-auto text-[13px] tabular-nums">{{ item.count }} 篇</span>
        </button>
      </div>
    </nav>
  </aside>
</template>

<style scoped>
.month-arrow {
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 0.5rem;
}
.month-arrow:disabled {
  opacity: 0.3;
}
.month-arrow:enabled:hover {
  color: var(--ui-primary);
  background: var(--ly-soft-bg);
}
</style>
