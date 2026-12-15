import {
  useState,
  useEffect,
  useRef,
  memo,
  useCallback,
  useMemo,
  lazy,
  Suspense,
  type CSSProperties,
} from 'react';
import { Site } from '../API/http';
import { GroupWithSites } from '../types';
import ConfirmDialog from './ConfirmDialog';

const SiteSettingsModal = lazy(() => import('./SiteSettingsModal'));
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
import {
  buildIconCandidates,
  getAvatarHue,
  getCompactDisplayDomain,
  getDisplayDomain,
  getEffectiveSiteUrl,
  getEmojiIconText,
  getIconProxyUrl,
  isEmojiIcon,
} from '../utils/url';
import { recordRecentSite } from '../utils/recent';

interface SiteCardProps {
  site: Site;
  onUpdate: (updatedSite: Site) => void;
  onDelete: (siteId: number) => void;
  isEditMode?: boolean;
  viewMode?: 'readonly' | 'edit';
  /** 是否具备管理员管理权限（即使在浏览态也可单卡右键/菜单编辑） */
  canManage?: boolean;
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
  /** 网络访问模式（外网 / 内网） */
  networkMode?: 'external' | 'internal';
  /** 外部注入的拖拽排序属性（仅在排序模式挂载 SortableSitesGrid 时传入） */
  dragRef?: (node: HTMLElement | null) => void;
  dragStyle?: CSSProperties;
  dragAttributes?: Record<string, unknown>;
  dragListeners?: Record<string, unknown>;
  isDragging?: boolean;
}

const SiteCard = memo(function SiteCard({
  site,
  onUpdate,
  onDelete,
  isEditMode = false,
  viewMode = 'edit',
  canManage: canManageProp,
  iconApi,
  groups,
  onMoveGroup,
  isFavorite = false,
  onToggleFavorite,
  onCopyUrl,
  onSiteVisit,
  lazyLoadImages = false,
  imageCache = false,
  networkMode = 'external',
  dragRef,
  dragStyle: dragStyleProp,
  dragAttributes,
  dragListeners,
  isDragging = false,
}: SiteCardProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // 多级图标回退：Emoji 直出 -> 站点配置图标 -> 多源 Favicon 兜底 -> 彩色首字母徽章
  const emojiIcon = useMemo(
    () => (isEmojiIcon(site.icon) ? getEmojiIconText(site.icon) : ''),
    [site.icon]
  );
  const iconCandidates = useMemo(
    () => (emojiIcon ? [] : buildIconCandidates(site.icon, site.url, iconApi)),
    [emojiIcon, site.icon, site.url, iconApi]
  );

  const [candidateIndex, setCandidateIndex] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // 站点图标、URL 或图标 API 变化时重置候选下标与加载态
  useEffect(() => {
    setCandidateIndex(0);
    setImageLoaded(false);
  }, [site.icon, site.url, iconApi]);

  const activeRawIcon = iconCandidates[candidateIndex] || '';
  const iconHref = activeRawIcon ? getIconProxyUrl(activeRawIcon) : '';
  const [iconSrc, setIconSrc] = useState(iconHref);

  const advanceCandidate = useCallback(() => {
    setImageLoaded(false);
    setCandidateIndex((prev) => prev + 1);
  }, []);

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
        if (cancelled) return;
        if (!res || !res.ok) {
          advanceCandidate();
          return;
        }
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setIconSrc(objectUrl);
      } catch {
        if (!cancelled) advanceCandidate();
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [iconHref, imageCache, advanceCandidate]);

  // 切换图标源时检查浏览器缓存已完成情况，避免已缓存图标或失败图标遗漏回调
  useEffect(() => {
    setImageLoaded(false);
    const img = imgRef.current;
    if (!iconSrc || !img) return;
    if (img.complete) {
      if (img.naturalWidth > 0) {
        setImageLoaded(true);
      } else {
        advanceCandidate();
      }
    }
  }, [iconSrc, advanceCandidate]);

  const handleImageError = useCallback(() => {
    advanceCandidate();
  }, [advanceCandidate]);

  const { position, close, open } = useContextMenu();

  const dragStyle: CSSProperties | undefined = isEditMode ? dragStyleProp : undefined;

  const canManage = canManageProp ?? viewMode === 'edit';
  const effectiveUrl = useMemo(() => getEffectiveSiteUrl(site, networkMode), [site, networkMode]);
  const usingInternalUrl = networkMode === 'internal' && Boolean(site.internal_url?.trim());
  const fallbackLetter = (site.name || '?').charAt(0).toUpperCase();
  const displayDomain = useMemo(() => getDisplayDomain(site.url), [site.url]);
  const compactDomain = useMemo(() => getCompactDisplayDomain(effectiveUrl), [effectiveUrl]);
  const avatarHue = useMemo(
    () => getAvatarHue(displayDomain || site.name),
    [displayDomain, site.name]
  );
  const isPrivate = canManage && site.is_public === 0;

  const handleCopyLink = useCallback(() => {
    if (!effectiveUrl) return;
    navigator.clipboard
      ?.writeText(effectiveUrl)
      .then(() => {
        onCopyUrl?.(effectiveUrl, '已复制站点链接');
      })
      .catch(() => {
        // 剪贴板不可用时静默忽略
      });
  }, [effectiveUrl, onCopyUrl]);

  const handleCopyMarkdown = useCallback(() => {
    if (!effectiveUrl) return;
    const md = `[${site.name}](${effectiveUrl})`;
    navigator.clipboard
      ?.writeText(md)
      .then(() => {
        onCopyUrl?.(md, '已复制 Markdown 链接');
      })
      .catch(() => {
        // 剪贴板不可用时静默忽略
      });
  }, [site.name, effectiveUrl, onCopyUrl]);

  const handleVisit = useCallback(() => {
    if (site.id != null) {
      recordRecentSite(site.id);
      onSiteVisit?.(site.id);
    }
  }, [site.id, onSiteVisit]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (!canManage) return;
      e.stopPropagation();
      open(e);
    },
    [canManage, open]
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
    canManage ? 'site-card--editable' : '',
    isEditMode ? 'site-card--sorting' : '',
    isDragging ? 'site-card--dragging' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const linkInner = (
    <>
      {emojiIcon ? (
        <div className='site-card-icon site-card-icon--emoji' aria-hidden='true'>
          {emojiIcon}
        </div>
      ) : iconSrc ? (
        <div className='site-card-icon'>
          {!imageLoaded && <div className='site-card-icon-placeholder' />}
          <img
            ref={imgRef}
            className={`site-card-icon-img ${imageLoaded ? 'site-card-icon-img--loaded' : ''}`}
            src={iconSrc}
            alt=''
            loading={lazyLoadImages ? 'lazy' : 'eager'}
            decoding='async'
            fetchPriority={lazyLoadImages ? 'low' : 'auto'}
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
          {usingInternalUrl && (
            <span
              title={`内网直连：${effectiveUrl}`}
              style={{
                fontSize: '10px',
                lineHeight: 1.2,
                padding: '1px 4px',
                borderRadius: '4px',
                backgroundColor: 'var(--color-accent-dim)',
                color: 'var(--color-accent)',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              LAN
            </span>
          )}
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
          compactDomain && (
            <div className='site-card-desc site-card-desc--domain'>{compactDomain}</div>
          )
        )}
      </div>
    </>
  );

  return (
    <>
      <div
        ref={dragRef}
        className={cardClassName}
        style={dragStyle}
        {...(isEditMode ? { ...dragAttributes, ...dragListeners } : {})}
        draggable={canManage && !isEditMode && site.id != null}
        onDragStart={(e) => {
          if (!canManage || isEditMode || site.id == null) return;
          e.dataTransfer.setData('application/x-navihive-site-id', String(site.id));
          e.dataTransfer.effectAllowed = 'move';
        }}
        onContextMenu={handleContextMenu}
      >
        {/* 主内容区：非拖拽排序态使用原生 <a>，支持中键/Cmd+点击/复制链接/键盘导航与 URL 预览 */}
        {!isEditMode && effectiveUrl ? (
          <a
            className='site-card-link'
            href={effectiveUrl}
            target='_blank'
            rel='noopener noreferrer'
            title={site.notes ? `${effectiveUrl}\n备注：${site.notes}` : effectiveUrl}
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
          {!isEditMode && effectiveUrl && (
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
              className={`site-card-action-btn ${
                isFavorite ? 'site-card-action-btn--fav-active' : 'site-card-action-btn--hover'
              }`}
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

          {canManage && !isEditMode && (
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
        <Suspense fallback={null}>
          <SiteSettingsModal
            site={site}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onClose={() => setShowSettings(false)}
            groups={groups}
            iconApi={iconApi}
          />
        </Suspense>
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
