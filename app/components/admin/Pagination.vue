<script setup lang="ts">
/**
 * 分页器二次封装（参考 zyf saf-web 的 Pagination，基于 Element Plus el-pagination）。
 *
 * - 受控式：父组件用 v-model:current-page / v-model:page-size 持有分页状态，
 *   组件只做事件转译（update:* 与 size-change / current-change），不镜像 prop。
 * - 响应式：视口 ≤768px 自动切 small 尺寸 + 简化布局（prev/pager/next）+ 收起条数选择，
 *   避免移动端横向溢出；宽度用 @vueuse 的 useWindowSize，无需手写 resize 监听。
 * - 切每页条数时重置到第 1 页，避免切到更大条数后停留在越界页码。
 */
const props = withDefaults(
  defineProps<{
    /** 总条数 */
    total: number;
    /** 当前页码（v-model:current-page） */
    currentPage?: number;
    /** 每页条数（v-model:page-size） */
    pageSize?: number;
    /** 可选每页条数 */
    pageSizes?: number[];
    /** 桌面端布局 */
    layout?: string;
    /** 是否带背景色 */
    background?: boolean;
    /** 最多显示页码按钮数（5-21 奇数） */
    pagerCount?: number;
  }>(),
  {
    currentPage: 1,
    pageSize: 20,
    pageSizes: () => [10, 20, 30, 50],
    layout: 'total, sizes, prev, pager, next, jumper',
    background: true,
    pagerCount: 7,
  },
);

defineOptions({ name: 'AdminPagination' });

const emit = defineEmits<{
  (e: 'update:currentPage' | 'update:pageSize' | 'size-change' | 'current-change', value: number): void;
}>();

const { width } = useWindowSize();

/** width 为 0 表示 SSR/首帧，按桌面处理避免水合前后结构差异 */
const isMobile = computed(() => width.value > 0 && width.value <= 768);
const paginationSize = computed<'small' | 'default'>(() => (isMobile.value ? 'small' : 'default'));
const responsiveLayout = computed(() => (isMobile.value ? 'prev, pager, next' : props.layout));
const responsivePagerCount = computed(() => (isMobile.value ? 5 : props.pagerCount));

/** 每页条数变化：同步回父组件，并重置到第 1 页 */
function handleSizeChange(size: number): void {
  emit('update:pageSize', size);
  emit('update:currentPage', 1);
  emit('size-change', size);
}

function handleCurrentChange(current: number): void {
  emit('update:currentPage', current);
  emit('current-change', current);
}
</script>

<template>
  <!-- 外层横向滚动：移动端分页器较宽时在自身区域滚动，不撑破父级布局 -->
  <div class="flex justify-end overflow-x-auto">
    <ElPagination
      :current-page="currentPage"
      :page-size="pageSize"
      :total="total"
      :page-sizes="pageSizes"
      :layout="responsiveLayout"
      :background="background"
      :size="paginationSize"
      :pager-count="responsivePagerCount"
      @size-change="handleSizeChange"
      @current-change="handleCurrentChange"
    />
  </div>
</template>
