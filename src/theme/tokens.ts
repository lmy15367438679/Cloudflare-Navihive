/**
 * 设计令牌（Design Tokens）——单一事实来源
 *
 * 深色（默认）与浅色两套语义色板 + 5 套和谐主题预设（含微妙色温联动底色）。
 */
export const tokens = {
  color: {
    canvas: '#181816', // 温和墨黑页面底色
    surface: '#1F1F1C', // 侧栏 / 顶栏
    card: '#242420', // 卡片
    cardHover: '#2A2925', // 卡片 hover
    elevated: '#292824', // 弹窗 / 菜单
    elevatedHover: '#302F2A', // 浮层 hover
    accent: '#E29A70', // 陶土色品牌强调
    accentDim: 'rgba(226, 154, 112, 0.13)',
    accentHover: '#EAA983',
    accentMuted: 'rgba(226, 154, 112, 0.34)',
    destructive: '#EF4444',
    destructiveDim: 'rgba(239, 68, 68, 0.12)',
    success: '#22C55E',
    warning: '#F59E0B',
    info: '#38BDF8',
    muted: '#A39E94',
    border: 'rgba(224, 216, 202, 0.11)',
    borderStrong: 'rgba(224, 216, 202, 0.22)',
    focusRing: '#E29A70',
    overlay: 'rgba(17, 16, 14, 0.62)',
  },
  text: {
    primary: '#F3EFE7',
    secondary: '#C9C2B6',
    tertiary: '#9F988D',
    disabled: '#716C64',
    onAccent: '#25150E',
  },
  light: {
    canvas: '#F3F0E9',
    surface: '#EAE6DD',
    card: '#FBF9F5',
    cardHover: '#FFFFFF',
    elevated: '#FFFEFB',
    elevatedHover: '#F8F5EF',
    border: 'rgba(55, 49, 40, 0.1)',
    borderStrong: 'rgba(55, 49, 40, 0.2)',
    muted: '#756F66',
    accent: '#9A4F2E',
    accentHover: '#7E3E24',
    accentDim: 'rgba(154, 79, 46, 0.1)',
    accentMuted: 'rgba(154, 79, 46, 0.3)',
    destructive: '#DC2626',
    destructiveDim: 'rgba(239, 68, 68, 0.1)',
    success: '#16A34A',
    warning: '#B45309',
    info: '#0369A1',
    focusRing: '#9A4F2E',
    overlay: 'rgba(42, 36, 28, 0.42)',
    text: {
      primary: '#292620',
      secondary: '#565149',
      tertiary: '#746E64',
      disabled: '#A39D92',
      onAccent: '#FFFFFF',
    },
    shadowSm: '0 1px 2px rgba(48, 39, 29, 0.05)',
    shadowMd: '0 10px 30px rgba(48, 39, 29, 0.09)',
    shadowLg: '0 20px 52px rgba(48, 39, 29, 0.14)',
  },
  radius: {
    sm: '6px',
    md: '8px',
    lg: '12px',
    xl: '16px',
    full: '9999px',
  },
  spacing: {
    1: '4px',
    2: '8px',
    3: '12px',
    4: '16px',
    6: '24px',
    8: '32px',
    12: '48px',
    16: '64px',
  },
  font: {
    heading: "'Avenir Next', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
    body: "'Avenir Next', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
  },
  layout: {
    topbarHeight: '64px',
    sidebarWidth: '264px',
  },
} as const;

export type ThemePresetKey = 'terracotta' | 'indigo' | 'forest' | 'graphite' | 'plum';

export interface ThemePresetPalette {
  canvas: string;
  surface: string;
  card: string;
  cardHover: string;
  elevated: string;
  elevatedHover: string;
  accent: string;
  accentHover: string;
  accentDim: string;
  accentMuted: string;
  onAccent: string;
  border: string;
  borderStrong: string;
}

export interface ThemePreset {
  key: ThemePresetKey;
  name: string;
  description: string;
  dark: ThemePresetPalette;
  light: ThemePresetPalette;
}

/**
 * 5 套完整主题预设（强调色 + 微妙色温同步的底色/卡片/边框，同时同步 MUI palette）
 */
export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    key: 'terracotta',
    name: '暖墨陶土',
    description: '默认暖调纸感',
    dark: {
      canvas: tokens.color.canvas,
      surface: tokens.color.surface,
      card: tokens.color.card,
      cardHover: tokens.color.cardHover,
      elevated: tokens.color.elevated,
      elevatedHover: tokens.color.elevatedHover,
      accent: tokens.color.accent,
      accentHover: tokens.color.accentHover,
      accentDim: tokens.color.accentDim,
      accentMuted: tokens.color.accentMuted,
      onAccent: tokens.text.onAccent,
      border: tokens.color.border,
      borderStrong: tokens.color.borderStrong,
    },
    light: {
      canvas: tokens.light.canvas,
      surface: tokens.light.surface,
      card: tokens.light.card,
      cardHover: tokens.light.cardHover,
      elevated: tokens.light.elevated,
      elevatedHover: tokens.light.elevatedHover,
      accent: tokens.light.accent,
      accentHover: tokens.light.accentHover,
      accentDim: tokens.light.accentDim,
      accentMuted: tokens.light.accentMuted,
      onAccent: tokens.light.text.onAccent,
      border: tokens.light.border,
      borderStrong: tokens.light.borderStrong,
    },
  },
  {
    key: 'indigo',
    name: '午夜靛蓝',
    description: '冷静科技感',
    dark: {
      canvas: '#121520',
      surface: '#171B29',
      card: '#1C2132',
      cardHover: '#22283C',
      elevated: '#20263A',
      elevatedHover: '#283047',
      accent: '#818CF8',
      accentHover: '#A5B4FC',
      accentDim: 'rgba(129, 140, 248, 0.15)',
      accentMuted: 'rgba(129, 140, 248, 0.36)',
      onAccent: '#11132B',
      border: 'rgba(199, 210, 254, 0.11)',
      borderStrong: 'rgba(199, 210, 254, 0.24)',
    },
    light: {
      canvas: '#F1F3FA',
      surface: '#E7EBF6',
      card: '#FAFBFD',
      cardHover: '#FFFFFF',
      elevated: '#FFFFFF',
      elevatedHover: '#F4F6FC',
      accent: '#4F46E5',
      accentHover: '#4338CA',
      accentDim: 'rgba(79, 70, 229, 0.1)',
      accentMuted: 'rgba(79, 70, 229, 0.28)',
      onAccent: '#FFFFFF',
      border: 'rgba(30, 41, 82, 0.1)',
      borderStrong: 'rgba(30, 41, 82, 0.2)',
    },
  },
  {
    key: 'forest',
    name: '松林青绿',
    description: '舒缓护眼绿',
    dark: {
      canvas: '#121916',
      surface: '#17201C',
      card: '#1C2722',
      cardHover: '#223029',
      elevated: '#202C26',
      elevatedHover: '#27362F',
      accent: '#34D399',
      accentHover: '#6EE7B7',
      accentDim: 'rgba(52, 211, 153, 0.14)',
      accentMuted: 'rgba(52, 211, 153, 0.34)',
      onAccent: '#072219',
      border: 'rgba(167, 243, 208, 0.11)',
      borderStrong: 'rgba(167, 243, 208, 0.23)',
    },
    light: {
      canvas: '#EFF5F2',
      surface: '#E4EFE9',
      card: '#F9FCFA',
      cardHover: '#FFFFFF',
      elevated: '#FFFFFF',
      elevatedHover: '#F2F8F5',
      accent: '#059669',
      accentHover: '#047857',
      accentDim: 'rgba(5, 150, 105, 0.1)',
      accentMuted: 'rgba(5, 150, 105, 0.28)',
      onAccent: '#FFFFFF',
      border: 'rgba(20, 60, 46, 0.1)',
      borderStrong: 'rgba(20, 60, 46, 0.2)',
    },
  },
  {
    key: 'graphite',
    name: '极简石墨',
    description: '纯粹单色系',
    dark: {
      canvas: '#141416',
      surface: '#1A1A1D',
      card: '#202024',
      cardHover: '#27272C',
      elevated: '#242429',
      elevatedHover: '#2D2D33',
      accent: '#E4E4E7',
      accentHover: '#F4F4F5',
      accentDim: 'rgba(228, 228, 231, 0.12)',
      accentMuted: 'rgba(228, 228, 231, 0.3)',
      onAccent: '#18181B',
      border: 'rgba(255, 255, 255, 0.1)',
      borderStrong: 'rgba(255, 255, 255, 0.22)',
    },
    light: {
      canvas: '#F4F4F5',
      surface: '#EAEAEF',
      card: '#FAFAFB',
      cardHover: '#FFFFFF',
      elevated: '#FFFFFF',
      elevatedHover: '#F4F4F6',
      accent: '#27272A',
      accentHover: '#18181B',
      accentDim: 'rgba(39, 39, 42, 0.08)',
      accentMuted: 'rgba(39, 39, 42, 0.24)',
      onAccent: '#FFFFFF',
      border: 'rgba(24, 24, 27, 0.1)',
      borderStrong: 'rgba(24, 24, 27, 0.2)',
    },
  },
  {
    key: 'plum',
    name: '暮光紫韵',
    description: '柔和优雅紫',
    dark: {
      canvas: '#17141D',
      surface: '#1E1A26',
      card: '#241F2E',
      cardHover: '#2B2537',
      elevated: '#292334',
      elevatedHover: '#322B40',
      accent: '#C084FC',
      accentHover: '#D8B4FE',
      accentDim: 'rgba(192, 132, 252, 0.15)',
      accentMuted: 'rgba(192, 132, 252, 0.35)',
      onAccent: '#220E35',
      border: 'rgba(233, 213, 255, 0.11)',
      borderStrong: 'rgba(233, 213, 255, 0.24)',
    },
    light: {
      canvas: '#F5F2F9',
      surface: '#ECE6F4',
      card: '#FCFBFD',
      cardHover: '#FFFFFF',
      elevated: '#FFFFFF',
      elevatedHover: '#F7F4FB',
      accent: '#7C3AED',
      accentHover: '#6D28D9',
      accentDim: 'rgba(124, 58, 237, 0.1)',
      accentMuted: 'rgba(124, 58, 237, 0.28)',
      onAccent: '#FFFFFF',
      border: 'rgba(59, 32, 92, 0.1)',
      borderStrong: 'rgba(59, 32, 92, 0.2)',
    },
  },
] as const;

export function getThemePreset(key?: string): ThemePreset {
  return THEME_PRESETS.find((p) => p.key === key) ?? THEME_PRESETS[0]!;
}

const themePresetCss = THEME_PRESETS.filter((p) => p.key !== 'terracotta')
  .map(
    (p) => `
html[data-theme='${p.key}'] {
  --color-canvas: ${p.dark.canvas};
  --color-surface: ${p.dark.surface};
  --color-card: ${p.dark.card};
  --color-card-hover: ${p.dark.cardHover};
  --color-elevated: ${p.dark.elevated};
  --color-elevated-hover: ${p.dark.elevatedHover};
  --color-accent: ${p.dark.accent};
  --color-accent-hover: ${p.dark.accentHover};
  --color-accent-dim: ${p.dark.accentDim};
  --color-accent-muted: ${p.dark.accentMuted};
  --color-focus-ring: ${p.dark.accent};
  --color-border: ${p.dark.border};
  --color-border-strong: ${p.dark.borderStrong};
  --text-on-accent: ${p.dark.onAccent};
}
html.light[data-theme='${p.key}'] {
  --color-canvas: ${p.light.canvas};
  --color-surface: ${p.light.surface};
  --color-card: ${p.light.card};
  --color-card-hover: ${p.light.cardHover};
  --color-elevated: ${p.light.elevated};
  --color-elevated-hover: ${p.light.elevatedHover};
  --color-accent: ${p.light.accent};
  --color-accent-hover: ${p.light.accentHover};
  --color-accent-dim: ${p.light.accentDim};
  --color-accent-muted: ${p.light.accentMuted};
  --color-focus-ring: ${p.light.accent};
  --color-border: ${p.light.border};
  --color-border-strong: ${p.light.borderStrong};
  --text-on-accent: ${p.light.onAccent};
}`
  )
  .join('\n');

export const cssVariables = `
:root {
  color-scheme: dark;
  --color-canvas: ${tokens.color.canvas};
  --color-surface: ${tokens.color.surface};
  --color-card: ${tokens.color.card};
  --color-card-hover: ${tokens.color.cardHover};
  --color-elevated: ${tokens.color.elevated};
  --color-elevated-hover: ${tokens.color.elevatedHover};
  --color-accent: ${tokens.color.accent};
  --color-accent-dim: ${tokens.color.accentDim};
  --color-accent-hover: ${tokens.color.accentHover};
  --color-accent-muted: ${tokens.color.accentMuted};
  --color-destructive: ${tokens.color.destructive};
  --color-destructive-dim: ${tokens.color.destructiveDim};
  --color-success: ${tokens.color.success};
  --color-warning: ${tokens.color.warning};
  --color-info: ${tokens.color.info};
  --color-muted: ${tokens.color.muted};
  --color-border: ${tokens.color.border};
  --color-border-strong: ${tokens.color.borderStrong};
  --color-focus-ring: ${tokens.color.focusRing};
  --color-overlay: ${tokens.color.overlay};
  --color-disabled: ${tokens.text.disabled};
  --text-primary: ${tokens.text.primary};
  --text-secondary: ${tokens.text.secondary};
  --text-tertiary: ${tokens.text.tertiary};
  --text-on-accent: ${tokens.text.onAccent};
  --font-heading: ${tokens.font.heading};
  --font-body: ${tokens.font.body};
  --radius-sm: ${tokens.radius.sm};
  --radius-md: ${tokens.radius.md};
  --radius-lg: ${tokens.radius.lg};
  --radius-xl: ${tokens.radius.xl};
  --radius-full: ${tokens.radius.full};
  --spacing-1: ${tokens.spacing[1]};
  --spacing-2: ${tokens.spacing[2]};
  --spacing-3: ${tokens.spacing[3]};
  --spacing-4: ${tokens.spacing[4]};
  --spacing-6: ${tokens.spacing[6]};
  --spacing-8: ${tokens.spacing[8]};
  --spacing-12: ${tokens.spacing[12]};
  --spacing-16: ${tokens.spacing[16]};
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.16);
  --shadow-md: 0 10px 28px rgba(0, 0, 0, 0.22);
  --shadow-lg: 0 20px 48px rgba(0, 0, 0, 0.28);
  --sidebar-width: ${tokens.layout.sidebarWidth};
  --topbar-height: ${tokens.layout.topbarHeight};
}

.light {
  color-scheme: light;
  --color-canvas: ${tokens.light.canvas};
  --color-surface: ${tokens.light.surface};
  --color-card: ${tokens.light.card};
  --color-card-hover: ${tokens.light.cardHover};
  --color-elevated: ${tokens.light.elevated};
  --color-elevated-hover: ${tokens.light.elevatedHover};
  --color-accent: ${tokens.light.accent};
  --color-accent-hover: ${tokens.light.accentHover};
  --color-accent-dim: ${tokens.light.accentDim};
  --color-accent-muted: ${tokens.light.accentMuted};
  --color-destructive: ${tokens.light.destructive};
  --color-destructive-dim: ${tokens.light.destructiveDim};
  --color-success: ${tokens.light.success};
  --color-warning: ${tokens.light.warning};
  --color-info: ${tokens.light.info};
  --color-border: ${tokens.light.border};
  --color-border-strong: ${tokens.light.borderStrong};
  --color-focus-ring: ${tokens.light.focusRing};
  --color-overlay: ${tokens.light.overlay};
  --color-disabled: ${tokens.light.text.disabled};
  --color-muted: ${tokens.light.muted};
  --text-primary: ${tokens.light.text.primary};
  --text-secondary: ${tokens.light.text.secondary};
  --text-tertiary: ${tokens.light.text.tertiary};
  --text-on-accent: ${tokens.light.text.onAccent};
  --shadow-sm: ${tokens.light.shadowSm};
  --shadow-md: ${tokens.light.shadowMd};
  --shadow-lg: ${tokens.light.shadowLg};
}
${themePresetCss}
`;
