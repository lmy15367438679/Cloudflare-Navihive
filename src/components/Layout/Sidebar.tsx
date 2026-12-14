import { memo, useMemo } from 'react';
import {
  Box,
  List,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  Typography,
  Divider,
  Tooltip,
  ButtonBase,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SettingsIcon from '@mui/icons-material/Settings';
import LogoutIcon from '@mui/icons-material/Logout';
import LoginIcon from '@mui/icons-material/Login';
import FolderIcon from '@mui/icons-material/Folder';
import AppsIcon from '@mui/icons-material/Apps';
import StarIcon from '@mui/icons-material/Star';
import SearchIcon from '@mui/icons-material/Search';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import type { Group, Site } from '../../API/http';

interface SidebarProps {
  groups: Group[];
  activeGroupId: number | null;
  isFavoritesView?: boolean;
  favoriteCount?: number;
  isAuthenticated: boolean;
  viewMode: 'authenticated' | 'readonly';
  /** 是否处于游客会话（只读浏览公开内容） */
  isGuestMode?: boolean;
  configs: Record<string, string>;
  onGroupClick: (groupId: number) => void;
  onAddGroup: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  onOpenSearch: () => void;
  /** 展示全部分组 */
  onShowAll: () => void;
  /** 展示我的收藏 */
  onShowFavorites?: () => void;
  /** 移动端完成选择后关闭抽屉 */
  onSidebarCollapse?: () => void;
}

const Sidebar = memo(function Sidebar({
  groups,
  activeGroupId,
  isFavoritesView = false,
  favoriteCount = 0,
  isAuthenticated,
  viewMode,
  isGuestMode = false,
  configs,
  onGroupClick,
  onAddGroup,
  onOpenSettings,
  onLogout,
  onOpenSearch,
  onShowAll,
  onShowFavorites,
  onSidebarCollapse,
}: SidebarProps) {
  const isMac = useMemo(
    () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent),
    []
  );

  // 搜索框显隐由个性化设置控制（site.searchBoxEnabled）：总开关关闭则管理员也看不到；
  // 访客（readonly）视图还需 site.searchBoxGuestEnabled 允许
  const showSearchBox =
    configs['site.searchBoxEnabled'] !== 'false' &&
    (isAuthenticated || configs['site.searchBoxGuestEnabled'] !== 'false');

  return (
    <Box
      component='nav'
      sx={{
        position: 'relative',
        width: '100%',
        height: '100%',
        bgcolor: 'color-mix(in srgb, var(--color-surface) 90%, transparent)',
        backdropFilter: 'blur(16px)',
        borderRight: '1px solid var(--color-border)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Box
        sx={{
          minHeight: 72,
          px: 2,
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <Box
          aria-hidden='true'
          sx={{
            width: 34,
            height: 34,
            borderRadius: '11px',
            display: 'grid',
            placeItems: 'center',
            bgcolor: 'var(--color-accent)',
            color: 'var(--text-on-accent)',
            fontFamily: 'var(--font-heading)',
            fontWeight: 750,
            fontSize: '15px',
            boxShadow: '0 5px 16px var(--color-accent-muted)',
            flexShrink: 0,
          }}
        >
          {(configs['site.name'] || 'N').charAt(0).toUpperCase()}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            noWrap
            sx={{
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-heading)',
              fontWeight: 700,
              fontSize: '15px',
              letterSpacing: '-0.01em',
            }}
          >
            {configs['site.name'] || 'Navihive'}
          </Typography>
          <Typography sx={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>
            个人导航目录
          </Typography>
        </Box>
      </Box>

      {/* 居中 Command Palette 搜索入口条（取代原先在 264px 窄栏中严重挤压的输入框） */}
      {showSearchBox && (
        <Box sx={{ p: 1.5 }}>
          <ButtonBase
            onClick={() => {
              onSidebarCollapse?.();
              onOpenSearch();
            }}
            aria-label='打开搜索面板'
            sx={{
              width: '100%',
              px: 1.5,
              py: 1,
              borderRadius: 'var(--radius-md)',
              bgcolor: 'var(--color-card)',
              border: '1px solid var(--color-border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              color: 'var(--text-tertiary)',
              transition: 'border-color 150ms ease, background-color 150ms ease',
              '&:hover': {
                bgcolor: 'var(--color-card-hover)',
                borderColor: 'var(--color-border-strong)',
                color: 'var(--text-secondary)',
              },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
              <SearchIcon sx={{ fontSize: 17, flexShrink: 0 }} />
              <Typography variant='body2' noWrap sx={{ fontSize: '13px', color: 'inherit' }}>
                搜索站点或分组…
              </Typography>
            </Box>
            <Box
              component='kbd'
              sx={{
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: '11px',
                px: 0.75,
                py: 0.15,
                borderRadius: '5px',
                bgcolor: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                color: 'var(--text-tertiary)',
                flexShrink: 0,
              }}
            >
              {isMac ? '⌘K' : 'Ctrl K'}
            </Box>
          </ButtonBase>
        </Box>
      )}

      <Divider sx={{ borderColor: 'var(--color-border)' }} />

      {/* 分组列表 */}
      <Box sx={{ flex: 1, overflowY: 'auto', px: 0.5 }}>
        <List dense>
          <ListItemButton
            onClick={() => {
              onShowAll();
              onSidebarCollapse?.();
            }}
            selected={activeGroupId === null && !isFavoritesView}
            sx={{
              borderRadius: 'var(--radius-md)',
              mx: 0.5,
              mb: 0.25,
              minHeight: 42,
              '&.Mui-selected': {
                bgcolor: 'var(--color-accent-dim)',
                color: 'var(--color-accent)',
                boxShadow: 'inset 3px 0 0 var(--color-accent)',
                '&:hover': {
                  bgcolor: 'var(--color-accent-dim)',
                },
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
              <AppsIcon fontSize='small' />
            </ListItemIcon>
            <ListItemText
              primary='全部站点'
              primaryTypographyProps={{
                fontFamily: 'var(--font-heading)',
                fontSize: '14px',
                fontWeight: 500,
                noWrap: true,
              }}
            />
          </ListItemButton>

          {/* 我的收藏虚拟分组：有收藏时提供跨组聚合入口 */}
          {favoriteCount > 0 && onShowFavorites && (
            <ListItemButton
              onClick={() => {
                onShowFavorites();
                onSidebarCollapse?.();
              }}
              selected={isFavoritesView}
              sx={{
                borderRadius: 'var(--radius-md)',
                mx: 0.5,
                mb: 0.25,
                minHeight: 42,
                '&.Mui-selected': {
                  bgcolor: 'var(--color-accent-dim)',
                  color: 'var(--color-accent)',
                  boxShadow: 'inset 3px 0 0 var(--color-accent)',
                  '&:hover': {
                    bgcolor: 'var(--color-accent-dim)',
                  },
                },
              }}
            >
              <ListItemIcon
                sx={{ minWidth: 32, color: isFavoritesView ? 'inherit' : 'var(--color-warning)' }}
              >
                <StarIcon fontSize='small' />
              </ListItemIcon>
              <ListItemText
                primary='我的收藏'
                primaryTypographyProps={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '14px',
                  fontWeight: 500,
                  noWrap: true,
                }}
              />
              <Typography
                variant='caption'
                className='tabular-nums'
                sx={{
                  fontFamily: 'var(--font-body)',
                  color: 'var(--text-secondary)',
                  fontSize: '11px',
                  bgcolor: 'var(--color-border)',
                  px: 0.75,
                  py: 0.25,
                  borderRadius: '10px',
                  minWidth: 22,
                  textAlign: 'center',
                  fontWeight: 500,
                }}
              >
                {favoriteCount}
              </Typography>
            </ListItemButton>
          )}

          {groups.map((group) => (
            <Tooltip
              key={group.id}
              title={group.name.length > 12 ? group.name : ''}
              placement='right'
            >
              <ListItemButton
                onClick={() => {
                  onGroupClick(group.id as number);
                  onSidebarCollapse?.();
                }}
                selected={!isFavoritesView && activeGroupId === group.id}
                sx={{
                  borderRadius: 'var(--radius-md)',
                  mx: 0.5,
                  mb: 0.25,
                  minHeight: 42,
                  '&.Mui-selected': {
                    bgcolor: 'var(--color-accent-dim)',
                    color: 'var(--color-accent)',
                    boxShadow: 'inset 3px 0 0 var(--color-accent)',
                    '&:hover': {
                      bgcolor: 'var(--color-accent-dim)',
                    },
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
                  <FolderIcon fontSize='small' />
                </ListItemIcon>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
                      <Typography
                        noWrap
                        sx={{
                          fontFamily: 'var(--font-heading)',
                          fontSize: '14px',
                          fontWeight: 500,
                        }}
                      >
                        {group.name}
                      </Typography>
                      {isAuthenticated && group.is_public === 0 && (
                        <LockOutlinedIcon
                          sx={{ fontSize: 13, color: 'var(--text-tertiary)', flexShrink: 0 }}
                        />
                      )}
                    </Box>
                  }
                />
                <Typography
                  variant='caption'
                  className='tabular-nums'
                  sx={{
                    fontFamily: 'var(--font-body)',
                    color: 'var(--text-secondary)',
                    fontSize: '11px',
                    bgcolor: 'var(--color-border)',
                    px: 0.75,
                    py: 0.25,
                    borderRadius: '10px',
                    minWidth: 22,
                    textAlign: 'center',
                    fontWeight: 500,
                  }}
                >
                  {(group as Group & { sites?: Site[] }).sites?.length || 0}
                </Typography>
              </ListItemButton>
            </Tooltip>
          ))}
        </List>
      </Box>

      {/* 底部操作区 */}
      <Divider sx={{ borderColor: 'var(--color-border)' }} />
      <Box sx={{ p: 1 }}>
        {isAuthenticated && (
          <ListItemButton
            onClick={() => {
              onSidebarCollapse?.();
              onAddGroup();
            }}
            sx={{
              borderRadius: 'var(--radius-md)',
              mb: 0.5,
              color: 'var(--color-accent)',
              '&:hover': { bgcolor: 'var(--color-accent-dim)' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
              <AddIcon fontSize='small' />
            </ListItemIcon>
            <ListItemText
              primary='新增分组'
              primaryTypographyProps={{
                fontFamily: 'var(--font-heading)',
                fontSize: '14px',
                fontWeight: 500,
              }}
            />
          </ListItemButton>
        )}

        {isAuthenticated && (
          <ListItemButton
            onClick={() => {
              onSidebarCollapse?.();
              onOpenSettings();
            }}
            sx={{
              borderRadius: 'var(--radius-md)',
              mb: 0.5,
              '&:hover': { bgcolor: 'var(--color-card-hover)' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 32, color: 'var(--text-secondary)' }}>
              <SettingsIcon fontSize='small' />
            </ListItemIcon>
            <ListItemText
              primary='个性化设置'
              primaryTypographyProps={{
                fontFamily: 'var(--font-heading)',
                fontSize: '14px',
                fontWeight: 500,
                color: 'var(--text-secondary)',
              }}
            />
          </ListItemButton>
        )}

        {viewMode === 'readonly' ? (
          <>
            {isGuestMode && (
              <Box
                sx={{
                  px: 1,
                  py: 0.75,
                  mb: 0.5,
                  borderRadius: 'var(--radius-md)',
                  fontSize: '12px',
                  lineHeight: 1.5,
                  color: 'var(--color-accent)',
                  bgcolor: 'var(--color-accent-dim)',
                  border: '1px solid var(--color-accent-muted)',
                }}
              >
                游客模式 · 仅浏览公开内容
              </Box>
            )}
            <ListItemButton
              onClick={onLogout}
              sx={{
                borderRadius: 'var(--radius-md)',
                '&:hover': { bgcolor: 'var(--color-card-hover)' },
              }}
            >
              <ListItemIcon sx={{ minWidth: 32, color: 'var(--text-secondary)' }}>
                <LoginIcon fontSize='small' />
              </ListItemIcon>
              <ListItemText
                primary={isGuestMode ? '登录管理员' : '管理员登录'}
                primaryTypographyProps={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '14px',
                  fontWeight: 500,
                  color: 'var(--text-secondary)',
                }}
              />
            </ListItemButton>
          </>
        ) : (
          <ListItemButton
            onClick={onLogout}
            sx={{
              borderRadius: 'var(--radius-md)',
              color: 'var(--color-destructive)',
              '&:hover': { bgcolor: 'var(--color-destructive-dim)' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
              <LogoutIcon fontSize='small' />
            </ListItemIcon>
            <ListItemText
              primary='退出登录'
              primaryTypographyProps={{
                fontFamily: 'var(--font-heading)',
                fontSize: '14px',
                fontWeight: 500,
              }}
            />
          </ListItemButton>
        )}
      </Box>
    </Box>
  );
});

export default Sidebar;
