import { createTheme } from '@mui/material/styles';
import { getThemePreset, tokens } from './tokens';

export function createAppTheme(darkMode: boolean, themePresetKey?: string) {
  const isDark = darkMode;
  const preset = getThemePreset(themePresetKey);
  const p = isDark ? preset.dark : preset.light;
  const base = isDark ? tokens.color : tokens.light;
  const t = isDark ? tokens.text : tokens.light.text;

  return createTheme({
    palette: {
      mode: isDark ? 'dark' : 'light',
      primary: {
        main: p.accent,
        contrastText: p.onAccent,
      },
      secondary: { main: base.muted },
      error: { main: base.destructive },
      success: { main: base.success },
      warning: { main: base.warning },
      info: { main: base.info },
      background: {
        default: p.canvas,
        paper: p.card,
      },
      text: {
        primary: t.primary,
        secondary: t.secondary,
        disabled: t.disabled,
      },
      divider: p.border,
      action: {
        hover: p.cardHover,
        selected: p.accentDim,
        focus: p.accentDim,
      },
    },
    shape: {
      borderRadius: 10,
    },
    typography: {
      fontFamily: tokens.font.body,
      h1: { fontFamily: tokens.font.heading, fontWeight: 700, letterSpacing: '-0.02em' },
      h2: { fontFamily: tokens.font.heading, fontWeight: 700, letterSpacing: '-0.02em' },
      h3: {
        fontFamily: tokens.font.heading,
        fontWeight: 700,
        fontSize: '1.5rem',
        lineHeight: 1.35,
        letterSpacing: '-0.01em',
        textWrap: 'balance' as const,
      },
      h4: {
        fontFamily: tokens.font.heading,
        fontWeight: 600,
        fontSize: '1.25rem',
        lineHeight: 1.4,
        letterSpacing: '-0.01em',
        textWrap: 'balance' as const,
      },
      h5: {
        fontFamily: tokens.font.heading,
        fontWeight: 600,
        fontSize: '1.125rem',
        lineHeight: 1.4,
        letterSpacing: '-0.005em',
      },
      h6: {
        fontFamily: tokens.font.heading,
        fontWeight: 600,
        fontSize: '1rem',
        lineHeight: 1.5,
        letterSpacing: '-0.005em',
      },
      subtitle1: { fontWeight: 600 },
      subtitle2: { fontWeight: 600 },
      body1: {
        fontFamily: tokens.font.body,
        fontSize: '0.875rem',
        lineHeight: 1.6,
      },
      body2: {
        fontFamily: tokens.font.body,
        fontSize: '0.8125rem',
        lineHeight: 1.6,
      },
      button: {
        fontFamily: tokens.font.heading,
        fontWeight: 500,
        textTransform: 'none' as const,
        letterSpacing: '0.01em',
      },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: 'var(--color-canvas)',
            color: 'var(--text-primary)',
            fontFamily: tokens.font.body,
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 'var(--radius-md)',
            textTransform: 'none' as const,
            minHeight: 36,
            fontWeight: 500,
          },
          sizeSmall: {
            minHeight: 32,
          },
          containedPrimary: {
            '&:hover': {
              backgroundColor: p.accentHover,
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: 'var(--radius-md)',
            transition: 'background-color 150ms ease, color 150ms ease',
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            transition: 'background-color 150ms ease, color 150ms ease',
          },
        },
      },
      MuiModal: {
        defaultProps: {
          // 禁止弹窗/菜单/抽屉锁死 body 滚动并注入 padding-right，
          // 彻底消除长页面打开搜索框或设置弹窗时卡片横向位移与右侧遮罩白边
          disableScrollLock: true,
        },
      },
      MuiDialog: {
        defaultProps: {
          disableScrollLock: true,
        },
        styleOverrides: {
          paper: {
            backgroundColor: 'var(--color-elevated)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-lg)',
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            fontFamily: tokens.font.heading,
            fontWeight: 600,
            fontSize: '1.0625rem',
          },
        },
      },
      MuiMenu: {
        defaultProps: {
          disableScrollLock: true,
        },
        styleOverrides: {
          paper: {
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-lg)',
          },
        },
      },
      MuiPopover: {
        defaultProps: {
          disableScrollLock: true,
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          notchedOutline: {
            borderColor: 'var(--color-border)',
          },
          root: {
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: 'var(--color-border-strong)',
            },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
              borderColor: 'var(--color-focus-ring)',
              borderWidth: 2,
            },
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.75rem',
            backgroundColor: 'var(--color-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--color-border)',
            boxShadow: 'var(--shadow-md)',
          },
        },
      },
      MuiSnackbarContent: {
        styleOverrides: {
          root: {
            borderRadius: 'var(--radius-md)',
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 500,
          },
        },
      },
      MuiDivider: {
        styleOverrides: {
          root: {
            borderColor: 'var(--color-border)',
          },
        },
      },
    },
  });
}
