export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ChartThemePalette {
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
  chart6: string;
  grid: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
}

export const THEME_META_COLOR: Record<ResolvedTheme, string> = {
  light: '#F5F7FB',
  dark: '#071426',
};

export const THEME_APPLE_BAR_STYLE: Record<ResolvedTheme, string> = {
  light: 'default',
  dark: 'black-translucent',
};

export const LAYOUT_TOKENS = {
  topBarHeightPx: 56,
  bottomNavHeightPx: 60,
  stickyBarHeightPx: 60,
  contentMaxWidthPx: 1120,
  pagePaddingPx: {
    phone: 16,
    tablet: 24,
    desktop: 32,
  },
  sectionGapPx: 20,
  cardRadiusPx: 16,
  inputHeightPx: 48,
  buttonHeightPx: 48,
  buttonCompactHeightPx: 40,
  chipHeightPx: 36,
  zIndex: {
    base: 1,
    sticky: 20,
    nav: 30,
    fab: 35,
    sheet: 50,
    toast: 60,
  },
} as const;

export function readCssToken(name: string, fallback: string): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return fallback;
  }
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

export function getChartThemePalette(resolved: ResolvedTheme): ChartThemePalette {
  const isDark = resolved === 'dark';
  return {
    chart1: readCssToken('--chart-1', isDark ? '#DDAA45' : '#0B1F3A'),
    chart2: readCssToken('--chart-2', isDark ? '#60A5FA' : '#DDAA45'),
    chart3: readCssToken('--chart-3', isDark ? '#16B981' : '#0F9F6E'),
    chart4: readCssToken('--chart-4', isDark ? '#818CF8' : '#2563EB'),
    chart5: readCssToken('--chart-5', isDark ? '#F59E0B' : '#D97706'),
    chart6: readCssToken('--chart-6', isDark ? '#94A3B8' : '#5A677D'),
    grid: readCssToken('--chart-grid', isDark ? '#1C3559' : '#E2E8F0'),
    axis: readCssToken('--chart-axis', isDark ? '#94A3B8' : '#5A677D'),
    tooltipBg: readCssToken('--surface-raised', isDark ? '#11294B' : '#FFFFFF'),
    tooltipBorder: readCssToken('--border', isDark ? '#1C3559' : '#E2E8F0'),
    tooltipText: readCssToken('--text', isDark ? '#F8FAFC' : '#17243A'),
  };
}

