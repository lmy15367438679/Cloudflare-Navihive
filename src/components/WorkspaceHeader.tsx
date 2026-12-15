import { memo } from 'react';
import {
  Box,
  Button,
  IconButton,
  MenuItem,
  Select,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewListIcon from '@mui/icons-material/ViewList';
import AppsIcon from '@mui/icons-material/Apps';
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import KeyboardIcon from '@mui/icons-material/Keyboard';
import type { LayoutMode, SiteSortOrder } from '../hooks/useWorkspacePreferences';

interface WorkspaceHeaderProps {
  hideHero: boolean;
  siteName?: string;
  currentViewLabel: string;
  isFavoritesView: boolean;
  activeGroupId: number | null;
  activeGroupSiteCount: number;
  isAuthenticated: boolean;
  isEditMode: boolean;
  groupCount: number;
  siteCount: number;
  favoriteCount: number;
  showSearchBox: boolean;
  layoutMode: LayoutMode;
  siteSortOrder: SiteSortOrder;
  allCollapsed: boolean;
  onOpenSearch: () => void;
  onLayoutChange: (e: React.MouseEvent<HTMLElement>, next: LayoutMode | null) => void;
  onSiteSortChange: (next: SiteSortOrder) => void;
  onToggleCollapseAll: () => void;
  onOpenShortcuts: () => void;
}

const WorkspaceHeader = memo(function WorkspaceHeader({
  hideHero,
  siteName,
  currentViewLabel,
  isFavoritesView,
  activeGroupId,
  activeGroupSiteCount,
  isAuthenticated,
  isEditMode,
  groupCount,
  siteCount,
  favoriteCount,
  showSearchBox,
  layoutMode,
  siteSortOrder,
  allCollapsed,
  onOpenSearch,
  onLayoutChange,
  onSiteSortChange,
  onToggleCollapseAll,
  onOpenShortcuts,
}: WorkspaceHeaderProps) {
  const controls = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
      {!hideHero && showSearchBox && (
        <Button
          size='small'
          variant='outlined'
          onClick={onOpenSearch}
          startIcon={<SearchIcon sx={{ fontSize: 16 }} />}
          sx={{
            px: 1.25,
            minHeight: 32,
            borderColor: 'var(--color-border)',
            bgcolor: 'var(--color-card)',
            color: 'var(--text-secondary)',
            fontSize: '12.5px',
            justifyContent: 'space-between',
            gap: 1.5,
            '&:hover': {
              borderColor: 'var(--color-border-strong)',
              bgcolor: 'var(--color-card-hover)',
              color: 'var(--text-primary)',
            },
          }}
        >
          <span>搜索 {siteCount} 个站点…</span>
          <Box
            component='kbd'
            sx={{
              display: { xs: 'none', sm: 'inline-block' },
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: '10.5px',
              px: 0.6,
              py: 0.1,
              borderRadius: '4px',
              bgcolor: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              color: 'var(--text-tertiary)',
            }}
          >
            ⌘K
          </Box>
        </Button>
      )}

      <ToggleButtonGroup
        value={layoutMode}
        exclusive
        size='small'
        onChange={onLayoutChange}
        aria-label='切换视图布局'
        sx={{
          '& .MuiToggleButton-root': {
            px: 1,
            py: hideHero ? 0.4 : 0.5,
            borderColor: 'var(--color-border)',
            color: 'var(--text-secondary)',
            '&.Mui-selected': {
              color: 'var(--color-accent)',
              bgcolor: 'var(--color-accent-dim)',
              borderColor: 'var(--color-accent-muted)',
            },
          },
        }}
      >
        <ToggleButton value='grid' aria-label='标准卡片视图'>
          <Tooltip title='标准卡片'>
            <GridViewIcon sx={{ fontSize: 16 }} />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value='list' aria-label='紧凑列表视图'>
          <Tooltip title='紧凑列表'>
            <ViewListIcon sx={{ fontSize: 16 }} />
          </Tooltip>
        </ToggleButton>
        <ToggleButton value='icons' aria-label='极简图标墙'>
          <Tooltip title='极简图标墙'>
            <AppsIcon sx={{ fontSize: 16 }} />
          </Tooltip>
        </ToggleButton>
      </ToggleButtonGroup>

      {!isFavoritesView && !isEditMode && (
        <Select
          size='small'
          value={siteSortOrder}
          onChange={(e) => onSiteSortChange(e.target.value as SiteSortOrder)}
          aria-label='站点排序方式'
          sx={{
            height: 30,
            fontSize: '12px',
            color: 'var(--text-secondary)',
            bgcolor: 'var(--color-card)',
            '& .MuiSelect-select': { py: 0.4, px: 1.25 },
          }}
        >
          <MenuItem value='custom'>默认顺序</MenuItem>
          <MenuItem value='recent'>最近访问</MenuItem>
          <MenuItem value='name'>名称 A-Z</MenuItem>
          <MenuItem value='newest'>最新添加</MenuItem>
        </Select>
      )}

      {!isFavoritesView && activeGroupId === null && groupCount > 1 && (
        <Button
          size='small'
          variant={hideHero ? 'text' : 'outlined'}
          onClick={onToggleCollapseAll}
          startIcon={
            allCollapsed ? <UnfoldMoreIcon fontSize='small' /> : <UnfoldLessIcon fontSize='small' />
          }
          sx={{
            borderColor: 'var(--color-border)',
            color: 'var(--text-secondary)',
            '&:hover': {
              borderColor: 'var(--color-border-strong)',
              bgcolor: 'var(--color-card-hover)',
            },
          }}
        >
          {allCollapsed ? '全部展开' : '全部折叠'}
        </Button>
      )}

      {!hideHero && (
        <Tooltip title='键盘快捷键 (?)'>
          <IconButton
            size='small'
            aria-label='键盘快捷键'
            onClick={onOpenShortcuts}
            sx={{
              border: '1px solid var(--color-border)',
              color: 'var(--text-tertiary)',
              '&:hover': {
                color: 'var(--text-primary)',
                borderColor: 'var(--color-border-strong)',
                bgcolor: 'var(--color-card-hover)',
              },
            }}
          >
            <KeyboardIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      )}
    </Box>
  );

  if (hideHero) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 1,
          mb: 1.5,
        }}
      >
        {controls}
      </Box>
    );
  }

  return (
    <Box
      className='hero-header'
      sx={{
        mb: 2.25,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        flexWrap: 'wrap',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, flexWrap: 'wrap' }}>
        <Typography
          component='h1'
          sx={{
            color: 'var(--text-primary)',
            fontFamily: 'var(--font-heading)',
            fontSize: { xs: '1.25rem', md: '1.5rem' },
            fontWeight: 720,
            lineHeight: 1.2,
            letterSpacing: '-0.025em',
          }}
        >
          {isFavoritesView
            ? '我的收藏'
            : activeGroupId === null
              ? siteName || '你的数字工作台'
              : currentViewLabel}
        </Typography>
        <Typography
          component='p'
          className='tabular-nums'
          sx={{
            color: 'var(--text-tertiary)',
            fontSize: '12.5px',
            lineHeight: 1.4,
          }}
        >
          {isFavoritesView
            ? `共收藏 ${favoriteCount} 个常用站点（${
                isAuthenticated ? '已云端同步' : '当前浏览器本地'
              }）`
            : activeGroupId === null
              ? `${groupCount} 个分组 · ${siteCount} 个网站`
              : `当前分组共 ${activeGroupSiteCount} 个站点`}
        </Typography>
      </Box>

      {controls}
    </Box>
  );
});

export default WorkspaceHeader;
