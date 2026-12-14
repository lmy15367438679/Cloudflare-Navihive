// src/components/ThemeToggle.tsx
import { IconButton, Tooltip } from '@mui/material';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import BrightnessAutoIcon from '@mui/icons-material/BrightnessAuto';

export type ThemePreference = 'system' | 'light' | 'dark';

interface ThemeToggleProps {
  darkMode: boolean;
  themePreference?: ThemePreference;
  onToggle: () => void;
}

export default function ThemeToggle({ darkMode, themePreference, onToggle }: ThemeToggleProps) {
  const mode: ThemePreference = themePreference ?? (darkMode ? 'dark' : 'light');

  const tooltipTitle =
    mode === 'system'
      ? `主题：跟随系统（当前${darkMode ? '深色' : '浅色'}，点击切浅色）`
      : mode === 'light'
        ? '主题：浅色模式（点击切深色）'
        : '主题：深色模式（点击切跟随系统）';

  const icon =
    mode === 'system' ? (
      <BrightnessAutoIcon fontSize='small' />
    ) : mode === 'light' ? (
      <LightModeIcon fontSize='small' />
    ) : (
      <DarkModeIcon fontSize='small' />
    );

  return (
    <Tooltip title={tooltipTitle}>
      <IconButton
        size='small'
        onClick={onToggle}
        color='inherit'
        aria-label='切换主题'
        sx={{
          borderRadius: '50%',
          bgcolor: 'var(--color-elevated)',
          boxShadow: 'var(--shadow-sm)',
          color: 'var(--text-primary)',
          '&:hover': {
            bgcolor: 'var(--color-card-hover)',
          },
        }}
      >
        {icon}
      </IconButton>
    </Tooltip>
  );
}
