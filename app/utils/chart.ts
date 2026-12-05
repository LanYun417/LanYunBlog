/**
 * 后台图表统一配色与通用配置。
 *
 * Canvas 无法解析 CSS 变量，因此颜色必须按当前主题显式取值，
 * 主题切换时重新计算 option，图表会随之重绘。
 */
export const CHART_COLORS = ['#409eff', '#36cfc9', '#9254de', '#f59e0b', '#f5222d', '#13c2c2'];

export interface ChartTheme {
  text: string;
  textSecondary: string;
  line: string;
  splitLine: string;
  bg: string;
  tooltipBg: string;
  tooltipBorder: string;
}

export function readChartTheme(isDark: boolean): ChartTheme {
  return isDark
    ? {
        text: '#e5eaf3',
        textSecondary: '#a3a6ad',
        line: '#363637',
        splitLine: '#2b2c2c',
        bg: '#171a21',
        tooltipBg: 'rgba(29, 30, 31, 0.96)',
        tooltipBorder: '#414243',
      }
    : {
        text: '#303133',
        textSecondary: '#909399',
        line: '#dcdfe6',
        splitLine: '#ebeef5',
        bg: '#ffffff',
        tooltipBg: 'rgba(255, 255, 255, 0.96)',
        tooltipBorder: '#e4e7ed',
      };
}

/** 坐标轴通用样式 */
export function axisStyle(theme: ChartTheme, withSplit = true) {
  return {
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: theme.textSecondary, fontSize: 11 },
    splitLine: withSplit ? { lineStyle: { color: theme.splitLine, type: 'dashed' as const } } : { show: false },
  };
}

/** 统一的提示框样式，跟随当前主题 */
export function tooltipStyle(theme: ChartTheme) {
  return {
    backgroundColor: theme.tooltipBg,
    borderColor: theme.tooltipBorder,
    borderWidth: 1,
    textStyle: { color: theme.text, fontSize: 12 },
    extraCssText: 'box-shadow: 0 6px 20px rgba(15,23,42,0.14); border-radius: 8px;',
  };
}

/** 折线/柱状图通用网格，留出足够空间给标签 */
export const GRID_STYLE = { left: 12, right: 16, top: 28, bottom: 8, containLabel: true };
