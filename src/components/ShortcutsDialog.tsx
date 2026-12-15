import { Dialog, DialogTitle, DialogContent, IconButton, Box, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

interface ShortcutsDialogProps {
  open: boolean;
  isAuthenticated: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: ['⌘K', 'Ctrl K'], label: '打开全局快速搜索（站内 + 站外）', authOnly: false },
  { keys: ['/'], label: '非输入状态下快速聚焦搜索', authOnly: false },
  { keys: ['↑', '↓', 'Enter'], label: '在搜索面板中上下切换并打开站点', authOnly: false },
  { keys: ['t'], label: '循环切换主题（跟随系统 / 浅色 / 深色）', authOnly: false },
  { keys: ['e'], label: '切换布局管理模式（排序/编辑分组）', authOnly: true },
  { keys: ['n'], label: '快速新增站点（支持粘贴网址自动识别）', authOnly: true },
  { keys: ['?'], label: '打开或关闭快捷键速查表', authOnly: false },
  { keys: ['Esc'], label: '关闭当前弹窗或面板', authOnly: false },
] as const;

export default function ShortcutsDialog({ open, isAuthenticated, onClose }: ShortcutsDialogProps) {
  if (!open) return null;

  const visibleShortcuts = SHORTCUTS.filter((s) => !s.authOnly || isAuthenticated);

  return (
    <Dialog open={open} onClose={onClose} maxWidth='xs' fullWidth>
      <DialogTitle>
        键盘快捷键
        <IconButton
          aria-label='关闭'
          onClick={onClose}
          size='small'
          sx={{ position: 'absolute', right: 12, top: 12 }}
        >
          <CloseIcon fontSize='small' />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ pb: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
          {visibleShortcuts.map((item) => (
            <Box
              key={item.label}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
                py: 0.75,
                borderBottom: '1px solid var(--color-border)',
                '&:last-of-type': { borderBottom: 'none' },
              }}
            >
              <Typography variant='body2' sx={{ color: 'var(--text-secondary)' }}>
                {item.label}
              </Typography>
              <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
                {item.keys.map((k) => (
                  <Box
                    key={k}
                    component='kbd'
                    sx={{
                      px: 0.85,
                      py: 0.25,
                      fontSize: '11px',
                      fontWeight: 600,
                      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                      borderRadius: '6px',
                      bgcolor: 'var(--color-card)',
                      border: '1px solid var(--color-border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {k}
                  </Box>
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
