import { useState, useEffect, memo, useCallback, useMemo, type CSSProperties } from 'react';
import { Site } from '../API/http';
import { GroupWithSites } from '../types';
import SiteSettingsModal from './SiteSettingsModal';
import ConfirmDialog from './ConfirmDialog';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  List,
  ListItemButton,
  ListItemText,
} from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import NoteIcon from '@mui/icons-material/StickyNote2Outlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { useContextMenu } from './useContextMenu';
import { ContextMenuPopper } from './ContextMenu';
import { siteContextActions } from './ContextMenuActions';
import { extractDomain, getAvatarHue, getDisplayDomain, getIconProxyUrl } from '../utils/url';
import { recordRecentSite } from '../utils/recent';

const DEFAULT_ICON_API = 'https://www.faviconextractor.com/favicon/{domain}?larger=true';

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
  /** 复制链接或 Markdown 后的轻提示回调 */
  onCopyUrl?: (value: string, label?: string) => void;
  /** 点击站点记录最近访问 */
  onSiteVisit?: (siteId: number) => void;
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
  onCopyUrl,
  onSiteVisit,
  lazyLoadImages = false,
  imageCache = false,
}: SiteCardProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // 多级图标回退：0 = 站点配置的 icon；1 = 使用 iconApi 兜底；2 = 彩色首字母徽章
  const fallbackIconUrl = useMemo(() => {
    const domain = extractDomain(site.url);
    if (!domain) return '';
    const template = iconApi || DEFAULT_ICON_API;
    return template.replace('{domain}', domain);
  }, [site.url, iconApi]);

  const [iconStage, setIconStage] = useState<0 | 1 | 2>(() => {
    if (site.icon) return 0;
    return fallbackIconUrl ? 1 : 2;
  });
  const [imageLoaded, setImageLoaded] = useState(false);

  // 站点图标或 URL 变化时重置回退阶段
  useEffect(() => {
    setIconStage(site.icon ? 0 : fallbackIconUrl ? 1 : 2);
    setImageLoaded(false);
  }, [site.icon, fallbackIconUrl]);

  const activeRawIcon = iconStage === 0 ? site.icon : iconStage === 1 ? fallbackIconUrl : '';
  const iconHref = activeRawIcon ? getIconProxyUrl(activeRawIcon) : '';
  const [iconSrc, setIconSrc] = useState(iconHref);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    if (
      !iconHref ||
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
  }, [iconHref, imageCache]);

  const handleImageError = useCallback(() => {
    setImageLoaded(false);
    setIconStage((prev) => {
      if (prev === 0 && fallbackIconUrl && fallbackIconUrl !== site.icon) {
        return 1;
      }
      return 2;
    });
  }, [fallbackIconUrl, site.icon]);

  const { position, close, open } = useContextMenu();

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: `site-${site.id || index}`,
    disabled: !isEditMode,
  });

  const dragStyle: CSSProperties | undefined = isEditMode
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 9999 : 'auto',
        opacity: isDragging ? 0.7 : 1,
        position: 'relative',
      }
    : undefined;

  const fallbackLetter = (site.name || '?').charAt(0).toUpperCase();
  const displayDomain = useMemo(() => getDisplayDomain(site.url), [site.url]);
  const avatarHue = useMemo(
    () => getAvatarHue(displayDomain || site.name),
    [displayDomain, site.name]
  );
  const isPrivate = viewMode === 'edit' && site.is_public === 0;

  const handleCopyLink = useCallback(() => {
    if (!site.url) return;
    navigator.clipboard
      ?.writeText(site.url)
      .then(() => {
        onCopyUrl?.(site.url, '已复制站点链接');
      })
      .catch(() => {
        // 剪贴板不可用时静默忽略
      });
  }, [site.url, onCopyUrl]);

  const handleCopyMarkdown = useCallback(() => {
    if (!site.url) return;
    const md = `[${site.name}](${site.url})`;
    navigator.clipboard
      ?.writeText(md)
      .then(() => {
        onCopyUrl?.(md, '已复制 Markdown 链接');
      })
      .catch(() => {
        // 剪贴板不可用时静默忽略
      });
  }, [site.name, site.url, onCopyUrl]);

  const handleVisit = useCallback(() => {
    if (site.id != null) {
      recordRecentSite(site.id);
      onSiteVisit?.(site.id);
    }
  }, [site.id, onSiteVisit]);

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
      : undefined,
    handleCopyLink,
    handleCopyMarkdown
  );

  const cardClassName = [
    'site-card',
    viewMode === 'edit' ? 'site-card--editable' : '',
    isEditMode ? 'site-card--sorting' : '',
    isDragging ? 'site-card--dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const linkInner = (
    <>
      {iconStage < 2 && iconSrc ? (
        <div className='site-card-icon'>
          {!imageLoaded && <div className='site-card-icon-placeholder' />}
          <img
            className='site-card-icon-img'
            src={iconSrc}
            alt=''
            loading={lazyLoadImages ? 'lazy' : 'eager'}
            decoding='async'
            fetchPriority={lazyLoadImages ? 'low' : 'auto'}
            style={{ display: imageLoaded ? 'block' : 'none' }}
            onError={handleImageError}
            onLoad={() => setImageLoaded(true)}
          />
        </div>
      ) : (
        <div
          className='site-card-fallback'
          style={{ '--avatar-hue': String(avatarHue) } as CSSProperties}
        >
          {fallbackLetter}
        </div>
      )}

      <div className='site-card-body'>
        <div className='site-card-title-row'>
          <span className='site-card-title'>{site.name}</span>
          {isPrivate && (
            <span title='私密站点（仅管理员可见）' style={{ display: 'inline-flex' }}>
              <LockOutlinedIcon className='site-card-meta-icon' />
            </span>
          )}
          {site.notes && (
            <span title={`备注：${site.notes}`} style={{ display: 'inline-flex' }}>
              <NoteIcon className='site-card-meta-icon' />
            </span>
          )}
        </div>
        {site.description ? (
          <div className='site-card-desc'>{site.description}</div>
        ) : (
          displayDomain && (
            <div className='site-card-desc site-card-desc--domain'>{displayDomain}</div>
          )
        )}
      </div>
    </>
  );

  return (
    <>
      <div
        ref={setNodeRef}
        className={cardClassName}
        style={dragStyle}
        {...(isEditMode ? { ...attributes, ...listeners } : {})}
        onContextMenu={handleContextMenu}
      >
        {/* 主内容区：非拖拽排序态使用原生 <a>，支持中键/Cmd+点击/复制链接/键盘导航与 URL 预览 */}
        {!isEditMode && site.url ? (
          <a
            className='site-card-link'
            href={site.url}
            target='_blank'
            rel='noopener noreferrer'
            title={site.notes ? `${site.url}\n备注：${site.notes}` : site.url}
            onClick={handleVisit}
            onAuxClick={(e) => {
              if (e.button === 1) handleVisit();
            }}
          >
            {linkInner}
          </a>
        ) : (
          <div className='site-card-link'>{linkInner}</div>
        )}

        {/* 右侧操作按钮组（原生 button，零 Emotion 运行时开销） */}
        <div className='site-card-actions'>
          {!isEditMode && site.url && (
            <button
              type='button'
              className='site-card-action-btn site-card-action-btn--hover'
              title='复制链接'
              aria-label={`复制 ${site.name} 的链接`}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleCopyLink();
              }}
            >
              <ContentCopyIcon sx={{ fontSize: 15 }} />
            </button>
          )}

          {onToggleFavorite && site.id != null && (
            <button
              type='button'
              className={`site-card-action-btn ${isFavorite ? 'site-card-action-btn--fav-active' : ''}`}
              title={isFavorite ? '取消收藏' : '收藏此站点'}
              aria-label={isFavorite ? '取消收藏' : '收藏此站点'}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onToggleFavorite(site.id as number);
              }}
            >
              {isFavorite ? (
                <StarIcon sx={{ fontSize: 18 }} />
              ) : (
                <StarBorderIcon sx={{ fontSize: 18 }} />
              )}
            </button>
          )}

          {viewMode === 'edit' && !isEditMode && (
            <button
              type='button'
              className='site-card-action-btn site-card-action-btn--hover site-card-action-btn--touch-visible'
              title='站点操作'
              aria-label={`操作站点 ${site.name}`}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={handleMoreClick}
            >
              <MoreVertIcon sx={{ fontSize: 18 }} />
            </button>
          )}
        </div>
      </div>

      {position && (
        <ContextMenuPopper position={position} onClose={close} actions={contextActions} />
      )}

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
