import { useState, useEffect, memo, useCallback } from 'react';
import { Site } from '../API/http';
import { GroupWithSites } from '../types';
import SiteSettingsModal from './SiteSettingsModal';
import ConfirmDialog from './ConfirmDialog';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Box,
  Typography,
  Skeleton,
  Dialog,
  DialogTitle,
  DialogContent,
  List,
  ListItemButton,
  ListItemText,
  IconButton,
  Tooltip,
} from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import NoteIcon from '@mui/icons-material/StickyNote2Outlined';
import { useContextMenu } from './useContextMenu';
import { ContextMenuPopper } from './ContextMenu';
import { siteContextActions } from './ContextMenuActions';
import { getIconProxyUrl } from '../utils/url';

interface SiteCardProps {
  site: Site;
  onUpdate: (updatedSite: Site) => void;
  onDelete: (siteId: number) => void;
  isEditMode?: boolean;
  viewMode?: 'readonly' | 'edit';
  index?: number;
  iconApi?: string;
  groups?: GroupWithSites[];
  onMoveGroup?: (siteId: number, targetGroupId: number) => void;
  /** 是否已收藏（浏览模式的本地置顶收藏） */
  isFavorite?: boolean;
  /** 切换收藏状态 */
  onToggleFavorite?: (siteId: number) => void;
  /** 图标懒加载开关（site.lazyLoadImages，默认关闭即 eager） */
  lazyLoadImages?: boolean;
  /** 图标本地缓存开关（site.imageCache，叠加 /api/icon 边缘缓存） */
  imageCache?: boolean;
}

const SiteCard = memo(function SiteCard({
  site,
  onUpdate,
  onDelete,
  isEditMode = false,
  viewMode = 'edit',
  index = 0,
  iconApi,
  groups,
  onMoveGroup,
  isFavorite = false,
  onToggleFavorite,
  lazyLoadImages = false,
  imageCache = false,
}: SiteCardProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [iconError, setIconError] = useState(!site.icon);
  const [imageLoaded, setImageLoaded] = useState(false);

  // 图标资源地址：默认直连 /api/icon 代理（内含 Cloudflare 边缘缓存）；
  // 开启 site.imageCache 后优先用 Cache API 命中本地副本，二次渲染时零网络往返
  const iconHref = site.icon ? getIconProxyUrl(site.icon) : '';
  const [iconSrc, setIconSrc] = useState(iconHref);

  // 站点图标 URL 更新时重置加载/错误状态，避免编辑图标后卡片不刷新
  useEffect(() => {
    setIconError(!site.icon);
    setImageLoaded(false);
  }, [site.icon]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    if (
      !site.icon ||
      !imageCache ||
      typeof window === 'undefined' ||
      !('caches' in window) ||
      !window.isSecureContext
    ) {
      setIconSrc(iconHref);
      return;
    }

    (async () => {
      try {
        const cache = await caches.open('navihive-icons');
        const req = new Request(iconHref, { method: 'GET' });
        let res = await cache.match(req);
        if (!res) {
          res = await fetch(req);
          if (res && res.ok) {
            await cache.put(req, res.clone());
          }
        }
        if (!res || !res.ok || cancelled) return;
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setIconSrc(objectUrl);
      } catch {
        if (!cancelled) setIconSrc(iconHref);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [iconHref, imageCache, site.icon]);

  const { position, close, open } = useContextMenu();

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `site-${site.id || index}`,
    disabled: !isEditMode,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 9999 : 'auto',
    opacity: isDragging ? 0.7 : 1,
    position: 'relative' as const,
  };

  const fallbackIcon = site.name.charAt(0).toUpperCase();
  const isPrivate = viewMode === 'edit' && site.is_public === 0;

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (viewMode !== 'edit') return;
      e.stopPropagation();
      open(e);
    },
    [viewMode, open]
  );

  const handleMoreClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();
      open(e);
    },
    [open]
  );

  const contextActions = siteContextActions(
    () => setShowSettings(true),
    () => setShowDeleteConfirm(true),
    groups && groups.length > 1
      ? () => {
          close();
          setShowMoveDialog(true);
        }
      : undefined
  );

  const linkInner = (
    <>
      {/* Icon */}
      {!iconError && site.icon ? (
        <Box position='relative' width={34} height={34} flexShrink={0} className='site-card-icon'>
          {!imageLoaded && (
            <Skeleton
              variant='rounded'
              width={34}
              height={34}
              animation={false}
              sx={{ position: 'absolute' }}
            />
          )}
          <Box
            component='img'
            src={iconSrc}
            alt=''
            loading={lazyLoadImages ? 'lazy' : 'eager'}
            decoding='async'
            fetchPriority={lazyLoadImages ? 'low' : 'auto'}
            sx={{
              width: 34,
              height: 34,
              borderRadius: '8px',
              objectFit: 'contain',
              display: imageLoaded ? 'block' : 'none',
            }}
            onError={() => setIconError(true)}
            onLoad={() => setImageLoaded(true)}
          />
        </Box>
      ) : (
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: '9px',
            bgcolor: 'var(--color-accent-dim)',
            color: 'var(--color-accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            fontFamily: 'var(--font-heading)',
            fontSize: '14px',
            fontWeight: 600,
          }}
        >
          {fallbackIcon}
        </Box>
      )}

      {/* Text */}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0 }}>
          <Typography
            noWrap
            sx={{
              fontFamily: 'var(--font-heading)',
              fontSize: '14px',
              fontWeight: 650,
              color: 'var(--text-primary)',
              lineHeight: 1.3,
            }}
          >
            {site.name}
          </Typography>
          {isPrivate && (
            <Tooltip title='私密站点（仅管理员可见）'>
              <LockOutlinedIcon
                sx={{ fontSize: 13, color: 'var(--text-tertiary)', flexShrink: 0 }}
              />
            </Tooltip>
          )}
          {site.notes && (
            <Tooltip title={`备注：${site.notes}`}>
              <NoteIcon sx={{ fontSize: 13, color: 'var(--text-tertiary)', flexShrink: 0 }} />
            </Tooltip>
          )}
        </Box>
        {site.description && (
          <Typography
            sx={{
              fontFamily: 'var(--font-body)',
              fontSize: '12px',
              color: 'var(--text-secondary)',
              lineHeight: 1.3,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {site.description}
          </Typography>
        )}
      </Box>
    </>
  );

  const cardContent = (
    <Box
      ref={setNodeRef}
      className='site-card'
      style={isEditMode ? style : undefined}
      {...(isEditMode ? { ...attributes, ...listeners } : {})}
      onContextMenu={handleContextMenu}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        p: 1.5,
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--color-border)',
        bgcolor: 'var(--color-card)',
        cursor: isEditMode ? 'grab' : 'pointer',
        minHeight: 68,
        boxShadow: 'var(--shadow-sm)',
        '&:hover': {
          borderColor: 'var(--color-border-strong)',
          ...(viewMode === 'edit'
            ? {
                bgcolor: 'var(--color-card-hover)',
                boxShadow: 'var(--shadow-md)',
              }
            : {}),
        },
        '&:hover .site-card-more-btn, &:focus-within .site-card-more-btn': {
          opacity: 1,
        },
        ...(isDragging && {
          opacity: 0.7,
          borderColor: 'var(--color-accent-muted)',
          boxShadow: 'var(--shadow-sm)',
        }),
      }}
    >
      {/* 主内容区：非拖拽排序态使用原生 <a>，支持中键/Cmd+点击/复制链接/键盘导航与 URL 预览 */}
      {!isEditMode && site.url ? (
        <Box
          component='a'
          href={site.url}
          target='_blank'
          rel='noopener noreferrer'
          title={site.url}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1.4,
            flex: 1,
            minWidth: 0,
            textDecoration: 'none',
            color: 'inherit',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          {linkInner}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.4, flex: 1, minWidth: 0 }}>
          {linkInner}
        </Box>
      )}

      {/* 右侧操作按钮组（与 <a> 平级，避免嵌套可交互元素） */}
      <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        {onToggleFavorite && site.id != null && (
          <IconButton
            size='small'
            title={isFavorite ? '取消收藏' : '收藏此站点'}
            aria-label={isFavorite ? '取消收藏' : '收藏此站点'}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onToggleFavorite(site.id as number);
            }}
            sx={{
              p: 0.5,
              color: isFavorite ? 'var(--color-warning)' : 'var(--text-tertiary)',
              '&:hover': {
                color: isFavorite ? 'var(--color-warning)' : 'var(--text-secondary)',
                bgcolor: 'transparent',
              },
            }}
          >
            {isFavorite ? <StarIcon fontSize='small' /> : <StarBorderIcon fontSize='small' />}
          </IconButton>
        )}

        {/* 编辑模式「更多操作」按钮：确保手机/触控端无需右键也能编辑、移动、删除站点 */}
        {viewMode === 'edit' && !isEditMode && (
          <IconButton
            size='small'
            className='site-card-more-btn'
            title='站点操作'
            aria-label={`操作站点 ${site.name}`}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={handleMoreClick}
            sx={{
              p: 0.5,
              color: 'var(--text-tertiary)',
              opacity: 0,
              transition: 'opacity 140ms ease, color 140ms ease',
              '@media (hover: none), (pointer: coarse)': {
                opacity: 0.72,
              },
              '&:hover, &:focus-visible': {
                opacity: 1,
                color: 'var(--text-primary)',
                bgcolor: 'var(--color-accent-dim)',
              },
            }}
          >
            <MoreVertIcon sx={{ fontSize: 18 }} />
          </IconButton>
        )}
      </Box>
    </Box>
  );

  return (
    <>
      {cardContent}

      {position && (
        <ContextMenuPopper position={position} onClose={close} actions={contextActions} />
      )}

      {/* 移动到分组对话框（仅打开时挂载，避免数百张卡片各自挂载空 Dialog） */}
      {showMoveDialog && (
        <Dialog
          open={showMoveDialog}
          onClose={() => setShowMoveDialog(false)}
          maxWidth='xs'
          fullWidth
        >
          <DialogTitle
            sx={{ fontFamily: 'var(--font-heading)', fontSize: '15px', fontWeight: 600 }}
          >
            将「{site.name}」移到哪个分组？
          </DialogTitle>
          <DialogContent sx={{ p: 1 }}>
            <List dense>
              {(groups || [])
                .filter((g) => g.id !== site.group_id)
                .map((group) => (
                  <ListItemButton
                    key={group.id}
                    onClick={() => {
                      if (onMoveGroup && site.id && group.id) {
                        onMoveGroup(site.id, group.id);
                      }
                      setShowMoveDialog(false);
                    }}
                    sx={{
                      borderRadius: 'var(--radius-md)',
                      mb: 0.25,
                      '&:hover': { bgcolor: 'var(--color-accent-dim)' },
                    }}
                  >
                    <ListItemText
                      primary={group.name}
                      primaryTypographyProps={{
                        fontFamily: 'var(--font-body)',
                        fontSize: '14px',
                      }}
                    />
                  </ListItemButton>
                ))}
            </List>
          </DialogContent>
        </Dialog>
      )}

      {showSettings && (
        <SiteSettingsModal
          site={site}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onClose={() => setShowSettings(false)}
          groups={groups}
          iconApi={iconApi}
        />
      )}

      {showDeleteConfirm && (
        <ConfirmDialog
          open={showDeleteConfirm}
          title='删除站点'
          description={`确定删除站点「${site.name}」？此操作不可恢复。`}
          confirmLabel='删除'
          destructive
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={() => {
            setShowDeleteConfirm(false);
            if (site.id) onDelete(site.id);
          }}
        />
      )}
    </>
  );
});

export default SiteCard;
