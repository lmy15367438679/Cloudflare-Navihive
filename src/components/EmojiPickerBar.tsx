import { Box, Button, TextField, Typography } from '@mui/material';

const CURATED_EMOJIS = [
  '🤖',
  '✨',
  '💻',
  '🛠️',
  '🚀',
  '⚡',
  '🌐',
  '📡',
  '📚',
  '🎓',
  '📝',
  '🔬',
  '💡',
  '🎬',
  '🎵',
  '🎮',
  '📷',
  '🎨',
  '☁️',
  '🗂️',
  '📦',
  '🔒',
  '🔑',
  '🏠',
  '🧭',
  '⭐',
  '🔥',
  '💼',
  '🛒',
  '📰',
  '📊',
  '🧩',
] as const;

interface EmojiPickerBarProps {
  value: string;
  onChange: (emoji: string) => void;
  label?: string;
  allowClear?: boolean;
}

export default function EmojiPickerBar({
  value,
  onChange,
  label = '分组图标（可选 Emoji）',
  allowClear = true,
}: EmojiPickerBarProps) {
  const trimmed = value.trim();

  return (
    <Box sx={{ mb: 2 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          mb: 1,
        }}
      >
        <Typography variant='body2' color='text.secondary'>
          {label}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <TextField
            size='small'
            value={value}
            onChange={(e) => onChange(e.target.value.slice(0, 8))}
            placeholder='自定义'
            inputProps={{
              'aria-label': '自定义 Emoji 图标',
              maxLength: 8,
              style: { textAlign: 'center', padding: '4px 8px', width: 64, fontSize: '15px' },
            }}
          />
          {allowClear && trimmed && (
            <Button
              type='button'
              size='small'
              variant='text'
              onClick={() => onChange('')}
              sx={{ minWidth: 'auto', px: 1, color: 'var(--text-tertiary)' }}
            >
              清除
            </Button>
          )}
        </Box>
      </Box>

      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 0.65,
          p: 1,
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--color-border)',
          bgcolor: 'var(--color-card)',
        }}
      >
        {CURATED_EMOJIS.map((emoji) => {
          const active = trimmed === emoji;
          return (
            <Box
              key={emoji}
              component='button'
              type='button'
              onClick={() => onChange(active ? '' : emoji)}
              aria-label={`选择图标 ${emoji}`}
              aria-pressed={active}
              sx={{
                width: 32,
                height: 32,
                borderRadius: '7px',
                border: active ? '1px solid var(--color-accent)' : '1px solid transparent',
                bgcolor: active ? 'var(--color-accent-dim)' : 'transparent',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '17px',
                lineHeight: 1,
                transition: 'background-color 140ms ease, transform 120ms ease',
                '&:hover': {
                  bgcolor: active ? 'var(--color-accent-dim)' : 'var(--color-card-hover)',
                  transform: 'scale(1.08)',
                },
              }}
            >
              {emoji}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
