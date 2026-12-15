import { memo, useMemo, useState } from 'react';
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
  IconButton,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import SettingsIcon from '@mui/icons-material/Settings';
import LogoutIcon from '@mui/icons-material/Logout';
import LoginIcon from '@mui/icons-material/Login';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import AppsIcon from '@mui/icons-material/Apps';
import StarIcon from '@mui/icons-material/Star';
import SearchIcon from '@mui/icons-material/Search';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PushPinIcon from '@mui/icons-material/PushPin';
import PushPinOutlinedIcon from '@mui/icons-material/PushPinOutlined';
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
  /** 桌面端是否固定到左侧（false 为边缘自动滑出弹出式） */
  pinned?: boolean;
  onTogglePin?: () => void;
  /** 是否渲染在移动端抽屉中 */
  isMobileDrawer?: boolean;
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
  /** 选中后收起弹出侧栏 / 移动端抽屉 */
  onSidebarCollapse?: () => void;
  /** 支持把站点卡片拖拽到侧栏分组 */
  canDropSite?: boolean;
  onDropSiteToGroup?: (siteId: number, targetGroupId: number) => void;
}

const Sidebar = memo(function Sidebar({
  groups,
  activeGroupId,
  isFavoritesView = false,
  favoriteCount = 0,
  isAuthenticated,
  viewMode,
  isGuestMode = false,
  pinned = false,
  onTogglePin,
  isMobileDrawer = false,
  configs,
  onGroupClick,
  onAddGroup,
  onOpenSettings,
  onLogout,
  onOpenSearch,
  onShowAll,
  onShowFavorites,
  onSidebarCollapse,
  canDropSite = false,
  onDropSiteToGroup,
}: SidebarProps) {
  const [dragOverGroupId, setDragOverGroupId] = useState<number | null>(null);
  const isMac = useMemo(
    () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent),
    []
  );

  // 搜索框显隐由个性化设置控制（site.searchBoxEnabled）：总开关关闭则管理员也看不到；
  // 访客（readonly）视图还需 site.searchBoxGuestEnabled 允许
  const showSearchBox =
    configs['site.searchBoxEnabled'] !== 'false' &&
    (isAuthenticated || configs['site.searchBoxGuestEnabled'] !== 'false');

  const allGroupsPrivate =
    isAuthenticated && groups.length > 0 && groups.every((g) => g.is_public === 0);

  return (
    <Box
      component='nav'
      sx={{
        position: 'relative',
        width: '100%',
        height: '100%',
        bgcolor: 'color-mix(in srgb, var(--color-surface) 92%, transparent)',
        backdropFilter: 'blur(18px)',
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
          justifyContent: 'space-between',
          gap: 1.25,
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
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
              {allGroupsPrivate ? '私密目录' : '个人导航目录'}
            </Typography>
          </Box>
        </Box>

        {!isMobileDrawer && onTogglePin && (
          <Tooltip
            title={pinned ? '取消固定（改为边缘自动滑出）' : '固定侧边栏到左侧'}
            placement='right'
          >
            <IconButton
              size='small'
              onClick={onTogglePin}
              aria-label={pinned ? '取消固定侧边栏' : '固定侧边栏'}
              sx={{
                color: pinned ? 'var(--color-accent)' : 'var(--text-tertiary)',
                bgcolor: pinned ? 'var(--color-accent-dim)' : 'transparent',
                width: 30,
                height: 30,
                '&:hover': {
                  color: 'var(--color-accent)',
                  bgcolor: 'var(--color-accent-dim)',
                },
              }}
            >
              {pinned ? (
                <PushPinIcon sx={{ fontSize: 16 }} />
              ) : (
                <PushPinOutlinedIcon sx={{ fontSize: 16 }} />
              )}
            </IconButton>
          </Tooltip>
        )}
      </Box>

      {/* 居中 Command Palette 搜索入口条 */}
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
              position: 'relative',
              borderRadius: 'var(--radius-md)',
              mx: 0.5,
              mb: 0.25,
              minHeight: 42,
              '&.Mui-selected': {
                bgcolor: 'var(--color-accent-dim)',
                color: 'var(--color-accent)',
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  left: 0,
                  top: 8,
                  bottom: 8,
                  width: 3,
                  borderRadius: '0 3px 3px 0',
                  bgcolor: 'var(--color-accent)',
                },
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
                position: 'relative',
                borderRadius: 'var(--radius-md)',
                mx: 0.5,
                mb: 0.25,
                minHeight: 42,
                '&.Mui-selected': {
                  bgcolor: 'var(--color-accent-dim)',
                  color: 'var(--color-accent)',
                  '&::before': {
                    content: '""',
                    position: 'absolute',
                    left: 0,
                    top: 8,
                    bottom: 8,
                    width: 3,
                    borderRadius: '0 3px 3px 0',
                    bgcolor: 'var(--color-accent)',
                  },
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

          {groups.map((group) => {
            const isSelected = !isFavoritesView && activeGroupId === group.id;
            const isDragTarget = canDropSite && dragOverGroupId === group.id;
            const siteCount = (group as Group & { sites?: Site[] }).sites?.length || 0;
            return (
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
                  onDragOver={(e) => {
                    if (!canDropSite || !group.id) return;
                    if (e.dataTransfer.types.includes('application/x-navihive-site-id')) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverGroupId !== group.id) setDragOverGroupId(group.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverGroupId === group.id) setDragOverGroupId(null);
                  }}
                  onDrop={(e) => {
                    setDragOverGroupId(null);
                    if (!canDropSite || !onDropSiteToGroup || !group.id) return;
                    const raw = e.dataTransfer.getData('application/x-navihive-site-id');
                    const siteId = Number.parseInt(raw, 10);
                    if (Number.isSafeInteger(siteId) && siteId > 0) {
                      e.preventDefault();
                      onDropSiteToGroup(siteId, group.id);
                    }
                  }}
                  selected={isSelected}
                  sx={{
                    position: 'relative',
                    borderRadius: 'var(--radius-md)',
                    mx: 0.5,
                    mb: 0.25,
                    minHeight: 42,
                    outline: isDragTarget ? '2px dashed var(--color-accent)' : 'none',
                    bgcolor: isDragTarget ? 'var(--color-accent-dim)' : undefined,
                    '&.Mui-selected': {
                      bgcolor: 'var(--color-accent-dim)',
                      color: 'var(--color-accent)',
                      '&::before': {
                        content: '""',
                        position: 'absolute',
                        left: 0,
                        top: 8,
                        bottom: 8,
                        width: 3,
                        borderRadius: '0 3px 3px 0',
                        bgcolor: 'var(--color-accent)',
                      },
                      '&:hover': {
                        bgcolor: 'var(--color-accent-dim)',
                      },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 32,
                      color: isSelected ? 'var(--color-accent)' : 'var(--text-tertiary)',
                    }}
                  >
                    {group.icon ? (
                      <Box component='span' sx={{ fontSize: '17px', lineHeight: 1 }}>
                        {group.icon}
                      </Box>
                    ) : (
                      <FolderOutlinedIcon fontSize='small' />
                    )}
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
                        {isAuthenticated && !allGroupsPrivate && group.is_public === 0 && (
                          <LockOutlinedIcon
                            sx={{
                              fontSize: 12,
                              color: 'var(--text-tertiary)',
                              opacity: 0.55,
                              flexShrink: 0,
                            }}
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
                    {siteCount}
                  </Typography>
                </ListItemButton>
              </Tooltip>
            );
          })}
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
