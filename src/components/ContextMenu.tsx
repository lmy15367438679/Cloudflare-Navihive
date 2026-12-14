import { Menu, MenuItem, ListItemIcon, ListItemText, Divider, Box } from '@mui/material';
import type { ContextMenuAction } from './ContextMenuActions';

interface ContextMenuPopperProps {
  position: { x: number; y: number } | null;
  onClose: () => void;
  actions: ContextMenuAction[];
  popperRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * 使用 MUI Menu 的 anchorPosition 模式：
 * 自动处理视口边界防溢出翻转、Esc 关闭、焦点管理与滚动遮罩，避免手写 fixed 坐标被裁切。
 */
export function ContextMenuPopper({ position, onClose, actions }: ContextMenuPopperProps) {
  if (!position) return null;

  return (
    <Menu
      open={Boolean(position)}
      onClose={onClose}
      anchorReference='anchorPosition'
      anchorPosition={{ top: position.y, left: position.x }}
      slotProps={{
        paper: {
          sx: {
            minWidth: 168,
            bgcolor: 'var(--color-elevated)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-lg)',
          },
        },
        list: {
          dense: true,
        },
      }}
    >
      {actions.map((action, i) => (
        <Box key={i}>
          <MenuItem
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              action.onClick();
            }}
            sx={{
              fontFamily: 'var(--font-body)',
              fontSize: '13px',
              color: action.destructive ? 'var(--color-destructive)' : 'var(--text-primary)',
              '&:hover': {
                bgcolor: action.destructive
                  ? 'var(--color-destructive-dim)'
                  : 'var(--color-card-hover)',
              },
            }}
          >
            {action.icon && (
              <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>{action.icon}</ListItemIcon>
            )}
            <ListItemText
              primaryTypographyProps={{ fontSize: '13px', fontFamily: 'var(--font-body)' }}
            >
              {action.label}
            </ListItemText>
          </MenuItem>
          {action.dividerAfter && <Divider sx={{ borderColor: 'var(--color-border)', my: 0.5 }} />}
        </Box>
      ))}
    </Menu>
  );
}
