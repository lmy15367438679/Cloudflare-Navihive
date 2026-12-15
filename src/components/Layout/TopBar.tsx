import {
  Box,
  Typography,
  IconButton,
  Menu,
  MenuItem,
  ListItemText,
  Divider,
  Tooltip,
  Button,
} from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import MenuIcon from '@mui/icons-material/Menu';
import HomeIcon from '@mui/icons-material/Home';
import SearchIcon from '@mui/icons-material/Search';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DoneIcon from '@mui/icons-material/Done';
import PublicIcon from '@mui/icons-material/Public';
import HomeWorkOutlinedIcon from '@mui/icons-material/HomeWorkOutlined';
import ThemeToggle, { type ThemePreference } from '../ThemeToggle';
import { useState } from 'react';

interface TopBarProps {
  title: string;
  /** 当前视图面包屑名称（桌面端避免与侧边栏顶部重复显示站点名称） */
  viewLabel?: string;
  darkMode: boolean;
  themePreference?: ThemePreference;
  isAuthenticated: boolean;
  /** 是否处于游客会话（只读浏览公开内容） */
  isGuestMode?: boolean;
  showSearchButton?: boolean;
  onOpenSearch?: () => void;
  onToggleTheme: () => void;
  onOpenExport: () => void;
  onExportHtml?: () => void;
  onOpenImport: () => void;
  onOpenLinkChecker: () => void;
  onOpenBookmarklet: () => void;
  onOpenBatchMove: () => void;
  onOpenEnhancedSettings: () => void;
  onLogout: () => void;
  onMobileMenuOpen?: () => void;
  /** 一键回到全部分组 */
  onShowAll?: () => void;
  /** 当前是否处于某个分组或收藏子视图（用于显示“回到全部”按钮） */
  isGroupView?: boolean;
  /** 是否处于布局管理编辑模式 */
  isEditWorkspace?: boolean;
  /** 切换布局管理模式 */
  onToggleEditWorkspace?: () => void;
  /** 当前访问网络模式（公网 / 内网） */
  networkMode?: 'external' | 'internal';
  /** 是否存在任意配置了内网地址的站点 */
  hasAnyInternalUrl?: boolean;
  /** 切换公网/内网访问 */
  onToggleNetworkMode?: () => void;
  /** 桌面端侧边栏是否已固定 */
  sidebarPinned?: boolean;
  /** 桌面端切换弹出式侧边栏 */
  onDesktopSidebarToggle?: () => void;
}

export default function TopBar({
  title,
  viewLabel,
  darkMode,
  themePreference,
  isAuthenticated,
  isGuestMode = false,
  showSearchButton = true,
  onOpenSearch,
  onToggleTheme,
  onOpenExport,
  onExportHtml,
  onOpenImport,
  onOpenLinkChecker,
  onOpenBookmarklet,
  onOpenBatchMove,
  onOpenEnhancedSettings,
  onLogout,
  onMobileMenuOpen,
  onShowAll,
  isGroupView = false,
  isEditWorkspace = false,
  onToggleEditWorkspace,
  networkMode = 'external',
  hasAnyInternalUrl = false,
  onToggleNetworkMode,
  sidebarPinned = false,
  onDesktopSidebarToggle,
}: TopBarProps) {
  const [menuAnchor, setMenuAnchor] = useState<null | HTMLElement>(null);

  return (
    <Box
      component='header'
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 'var(--topbar-height)',
        px: { xs: 1.5, sm: 2.5, md: 4 },
        bgcolor: 'color-mix(in srgb, var(--color-canvas) 88%, transparent)',
        backdropFilter: 'blur(14px)',
        borderBottom: '1px solid var(--color-border)',
        position: 'sticky',
        top: 0,
        zIndex: 1100,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
        <IconButton
          size='small'
          onClick={onMobileMenuOpen}
          aria-label='打开导航菜单'
          sx={{ display: { xs: 'inline-flex', md: 'none' }, color: 'var(--text-secondary)' }}
        >
          <MenuIcon fontSize='small' />
        </IconButton>

        {!sidebarPinned && onDesktopSidebarToggle && (
          <Tooltip title='打开侧边栏（也可将鼠标移至屏幕左边缘）'>
            <IconButton
              size='small'
              onClick={onDesktopSidebarToggle}
              aria-label='打开侧边栏'
              sx={{
                display: { xs: 'none', md: 'inline-flex' },
                color: 'var(--text-secondary)',
                '&:hover': {
                  color: 'var(--color-accent)',
                  bgcolor: 'var(--color-accent-dim)',
                },
              }}
            >
              <MenuIcon fontSize='small' />
            </IconButton>
          </Tooltip>
        )}

        {/* 移动端显示站点标题；桌面端侧栏未固定时一并显示站点名称 + 当前视图 */}
        <Typography
          variant='h6'
          component='span'
          noWrap
          sx={{
            display: { xs: 'inline', md: !sidebarPinned ? 'inline' : 'none' },
            fontFamily: 'var(--font-heading)',
            fontWeight: 600,
            fontSize: '14px',
            letterSpacing: '-0.01em',
            color: 'var(--text-primary)',
          }}
        >
          {title || '导航站'}
        </Typography>
        <Typography
          variant='h6'
          component='span'
          noWrap
          sx={{
            display: { xs: 'none', md: 'inline' },
            fontFamily: 'var(--font-heading)',
            fontWeight: 600,
            fontSize: '14px',
            letterSpacing: '-0.01em',
            color: 'var(--text-secondary)',
          }}
        >
          {!sidebarPinned ? `/ ${viewLabel || '全部站点'}` : viewLabel || '全部站点'}
        </Typography>

        {isGuestMode && (
          <Box
            sx={{
              ml: 0.5,
              px: 1,
              py: 0.25,
              borderRadius: 'var(--radius-sm)',
              fontSize: '11px',
              lineHeight: 1.4,
              fontWeight: 600,
              letterSpacing: '0.04em',
              color: 'var(--color-accent)',
              bgcolor: 'var(--color-accent-dim)',
              border: '1px solid var(--color-accent-muted)',
              whiteSpace: 'nowrap',
            }}
          >
            游客
          </Box>
        )}
        {isGroupView && (
          <Tooltip title='回到全部'>
            <IconButton
              size='small'
              onClick={onShowAll}
              aria-label='回到全部'
              sx={{
                color: 'var(--text-secondary)',
                '&:hover': {
                  color: 'var(--color-accent)',
                  bgcolor: 'var(--color-accent-dim)',
                },
              }}
            >
              <HomeIcon fontSize='small' />
            </IconButton>
          </Tooltip>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        {showSearchButton && onOpenSearch && (
          <Tooltip title='快速搜索 (⌘K / Ctrl+K)'>
            <IconButton
              size='small'
              onClick={onOpenSearch}
              aria-label='打开搜索'
              sx={{
                borderRadius: '50%',
                bgcolor: 'var(--color-elevated)',
                boxShadow: 'var(--shadow-sm)',
                color: 'var(--text-secondary)',
                '&:hover': {
                  bgcolor: 'var(--color-card-hover)',
                  color: 'var(--text-primary)',
                },
              }}
            >
              <SearchIcon fontSize='small' />
            </IconButton>
          </Tooltip>
        )}

        {hasAnyInternalUrl && onToggleNetworkMode && (
          <Tooltip
            title={
              networkMode === 'internal'
                ? '当前使用内网地址（点击切回公网）'
                : '当前使用公网地址（点击切换内网）'
            }
          >
            <Button
              size='small'
              variant={networkMode === 'internal' ? 'contained' : 'outlined'}
              onClick={onToggleNetworkMode}
              aria-label={networkMode === 'internal' ? '切换为外网地址' : '切换为内网地址'}
              sx={{
                minWidth: 'auto',
                px: { xs: 0.9, sm: 1.25 },
                py: 0.4,
                minHeight: 30,
                borderRadius: 'var(--radius-full)',
                fontSize: '12px',
                fontWeight: 600,
                gap: { xs: 0, sm: 0.5 },
                ...(networkMode === 'internal'
                  ? {
                      bgcolor: 'var(--color-info)',
                      color: '#081826',
                      '&:hover': { bgcolor: 'var(--color-info)' },
                    }
                  : {
                      borderColor: 'var(--color-border)',
                      color: 'var(--text-secondary)',
                      bgcolor: 'var(--color-elevated)',
                      '&:hover': {
                        borderColor: 'var(--color-border-strong)',
                        color: 'var(--text-primary)',
                      },
                    }),
              }}
            >
              {networkMode === 'internal' ? (
                <HomeWorkOutlinedIcon sx={{ fontSize: 15 }} />
              ) : (
                <PublicIcon sx={{ fontSize: 15 }} />
              )}
              <Box component='span' sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {networkMode === 'internal' ? '内网' : '外网'}
              </Box>
            </Button>
          </Tooltip>
        )}

        {isAuthenticated && onToggleEditWorkspace && (
          <Tooltip title={isEditWorkspace ? '退出布局管理模式 (E)' : '进入布局管理模式 (E)'}>
            <Button
              size='small'
              variant={isEditWorkspace ? 'contained' : 'outlined'}
              onClick={onToggleEditWorkspace}
              aria-label={isEditWorkspace ? '完成编辑' : '管理布局'}
              sx={{
                minWidth: 'auto',
                px: { xs: 0.9, sm: 1.4 },
                py: 0.4,
                minHeight: 30,
                borderRadius: 'var(--radius-full)',
                fontSize: '12px',
                fontWeight: 600,
                gap: { xs: 0, sm: 0.5 },
                ...(isEditWorkspace
                  ? {
                      bgcolor: 'var(--color-accent)',
                      color: 'var(--text-on-accent)',
                      '&:hover': { bgcolor: 'var(--color-accent-hover)' },
                    }
                  : {
                      borderColor: 'var(--color-border)',
                      color: 'var(--text-secondary)',
                      bgcolor: 'var(--color-elevated)',
                      '&:hover': {
                        borderColor: 'var(--color-accent-muted)',
                        color: 'var(--color-accent)',
                        bgcolor: 'var(--color-accent-dim)',
                      },
                    }),
              }}
            >
              {isEditWorkspace ? (
                <DoneIcon sx={{ fontSize: 15 }} />
              ) : (
                <EditOutlinedIcon sx={{ fontSize: 15 }} />
              )}
              <Box component='span' sx={{ display: { xs: 'none', sm: 'inline' } }}>
                {isEditWorkspace ? '完成编辑' : '管理布局'}
              </Box>
            </Button>
          </Tooltip>
        )}

        <ThemeToggle
          darkMode={darkMode}
          themePreference={themePreference}
          onToggle={onToggleTheme}
        />

        {isAuthenticated && (
          <>
            <IconButton
              size='small'
              onClick={(e) => setMenuAnchor(e.currentTarget)}
              aria-label='打开管理菜单'
              sx={{ color: 'var(--text-secondary)' }}
            >
              <MoreVertIcon fontSize='small' />
            </IconButton>

            <Menu
              anchorEl={menuAnchor}
              open={Boolean(menuAnchor)}
              onClose={() => setMenuAnchor(null)}
              slotProps={{
                paper: {
                  sx: { bgcolor: 'var(--color-elevated)', border: '1px solid var(--color-border)' },
                },
              }}
            >
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  onOpenLinkChecker();
                }}
              >
                <ListItemText>链接检测</ListItemText>
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  onOpenBookmarklet();
                }}
              >
                <ListItemText>一键收藏</ListItemText>
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  onOpenBatchMove();
                }}
              >
                <ListItemText>批量管理</ListItemText>
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  onOpenEnhancedSettings();
                }}
              >
                <ListItemText>个性化设置</ListItemText>
              </MenuItem>
              <Divider sx={{ borderColor: 'var(--color-border)' }} />
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  onOpenExport();
                }}
              >
                <ListItemText>导出 JSON 备份</ListItemText>
              </MenuItem>
              {onExportHtml && (
                <MenuItem
                  onClick={() => {
                    setMenuAnchor(null);
                    onExportHtml();
                  }}
                >
                  <ListItemText>导出 HTML 书签</ListItemText>
                </MenuItem>
              )}
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  onOpenImport();
                }}
              >
                <ListItemText>导入数据</ListItemText>
              </MenuItem>
              <Divider sx={{ borderColor: 'var(--color-border)' }} />
              <MenuItem
                onClick={() => {
                  setMenuAnchor(null);
                  onLogout();
                }}
                sx={{ color: 'var(--color-destructive)' }}
              >
                <ListItemText>退出登录</ListItemText>
              </MenuItem>
            </Menu>
          </>
        )}
      </Box>
    </Box>
  );
}
