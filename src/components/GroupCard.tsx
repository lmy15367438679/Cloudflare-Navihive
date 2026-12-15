import React, { useState, useEffect, useCallback, memo } from 'react';
import { Site, Group } from '../API/http';
import SiteCard from './SiteCard';
import { GroupWithSites } from '../types';
import EditGroupDialog from './EditGroupDialog';
import ConfirmDialog from './ConfirmDialog';
import { useContextMenu } from './useContextMenu';
import { ContextMenuPopper } from './ContextMenu';
import { groupContextActions } from './ContextMenuActions';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
// 引入Material UI组件
import {
  Paper,
  Typography,
  Button,
  Box,
  IconButton,
  Tooltip,
  Snackbar,
  Alert,
  Collapse,
} from '@mui/material';
import SortIcon from '@mui/icons-material/Sort';
import SaveIcon from '@mui/icons-material/Save';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';

// 更新组件属性接口
interface GroupCardProps {
  group: GroupWithSites;
  sortMode: 'None' | 'SiteSort';
  currentSortingGroupId: number | null;
  viewMode?: 'readonly' | 'edit'; // 布局管理模式（编辑分组/拖拽排序）
  /** 管理员权限标记（浏览态下仍可单卡管理及查看私密标） */
  canManage?: boolean;
  /** 选中分组自动展开信号（id 命中时展开该分组） */
  expandSignal?: { id: number; n: number } | null;
  /** 全局一键全部折叠/展开信号 */
  collapseAllSignal?: { collapsed: boolean; n: number } | null;
  onUpdate: (updatedSite: Site) => void;
  onDelete: (siteId: number) => void;
  onSaveSiteOrder: (groupId: number, sites: Site[]) => void;
  onStartSiteSort: (groupId: number) => void;
  onAddSite?: (groupId: number) => void; // 新增添加卡片的可选回调函数
  onUpdateGroup?: (group: Group) => void; // 更新分组的回调函数
  onDeleteGroup?: (groupId: number) => void; // 删除分组的回调函数
  configs?: Record<string, string>; // 传入配置
  groups?: GroupWithSites[]; // 全部分组列表（用于快速移动）
  onMoveGroup?: (siteId: number, targetGroupId: number) => void; // 快速移动回调
  /** 仅在“全部分组”的编辑视图中允许通过标题手柄移动分组 */
  enableGroupDrag?: boolean;
  /** 分组顺序保存中，避免并发提交覆盖顺序 */
  isGroupOrderUpdating?: boolean;
  /** 收藏站点 ID 集合（浏览模式置顶排序用） */
  favoriteIds?: Set<number>;
  /** 切换收藏状态 */
  onToggleFavorite?: (siteId: number) => void;
  /** 复制站点链接或 Markdown 回调 */
  onCopyUrl?: (value: string, label?: string) => void;
  /** 访问站点回调（更新最近访问列表） */
  onSiteVisit?: (siteId: number) => void;
  /** 网络访问模式（外网 / 内网） */
  networkMode?: 'external' | 'internal';
}

const GroupCard = memo(function GroupCard({
  group,
  sortMode,
  currentSortingGroupId,
  viewMode = 'edit', // 默认为编辑模式
  canManage: canManageProp,
  expandSignal,
  collapseAllSignal,
  onUpdate,
  onDelete,
  onSaveSiteOrder,
  onStartSiteSort,
  onAddSite,
  onUpdateGroup,
  onDeleteGroup,
  configs,
  groups,
  onMoveGroup,
  enableGroupDrag = false,
  isGroupOrderUpdating = false,
  favoriteIds,
  onToggleFavorite,
  onCopyUrl,
  onSiteVisit,
  networkMode = 'external',
}: GroupCardProps) {
  const groupSortableId = `group-${group.id}`;
  const {
    attributes: groupDragAttributes,
    listeners: groupDragListeners,
    setNodeRef: setGroupNodeRef,
    transform: groupTransform,
    transition: groupTransition,
    isDragging: isGroupDragging,
  } = useSortable({
    id: groupSortableId,
    disabled: !enableGroupDrag || isGroupOrderUpdating,
  });

  const canManage = canManageProp ?? viewMode === 'edit';
  const [isExternalSiteDropTarget, setIsExternalSiteDropTarget] = useState(false);
  // 添加本地状态来管理站点排序
  const [sites, setSites] = useState<Site[]>(group.sites);
  useEffect(() => {
    setSites(group.sites);
  }, [group.sites]);
  // 添加编辑弹窗与删除确认弹窗状态
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  // 添加提示消息状态
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  // 右键菜单
  const { position: ctxPosition, close: closeCtx, open: openCtx } = useContextMenu();

  // 添加折叠状态
  const [isCollapsed, setIsCollapsed] = useState(() => {
    const savedState = localStorage.getItem(`group-${group.id}-collapsed`);
    if (!savedState) return false;
    try {
      return JSON.parse(savedState) === true;
    } catch {
      return false;
    }
  });

  // 保存折叠状态到本地存储
  useEffect(() => {
    if (group.id) {
      localStorage.setItem(`group-${group.id}-collapsed`, JSON.stringify(isCollapsed));
    }
  }, [isCollapsed, group.id]);

  // 处理折叠切换
  const handleToggleCollapse = () => {
    setIsCollapsed(!isCollapsed);
  };

  // 选中分组时自动展开（即使此前被折叠）：侧栏/搜索结果点击后由 App 下发信号
  useEffect(() => {
    if (expandSignal?.id === group.id) {
      setIsCollapsed(false);
    }
  }, [expandSignal, group.id]);

  // 响应全局「全部折叠 / 全部展开」信号
  useEffect(() => {
    if (collapseAllSignal) {
      setIsCollapsed(collapseAllSignal.collapsed);
    }
  }, [collapseAllSignal]);

  // 配置传感器，支持鼠标、触摸和键盘操作
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5, // 5px 的移动才激活拖拽，防止误触
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 250, // 延迟250ms激活，防止误触
        tolerance: 5, // 容忍5px的移动
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // 站点拖拽结束处理函数
  const handleSiteDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over) return;

    if (active.id !== over.id) {
      // 查找拖拽的站点索引
      const oldIndex = sites.findIndex((site) => `site-${site.id}` === active.id);
      const newIndex = sites.findIndex((site) => `site-${site.id}` === over.id);

      if (oldIndex !== -1 && newIndex !== -1) {
        // 更新本地站点顺序
        const newSites = arrayMove(sites, oldIndex, newIndex);
        setSites(newSites);
      }
    }
  };

  // 右键菜单处理函数
  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (viewMode !== 'edit') return;
      e.stopPropagation();
      openCtx(e);
    },
    [viewMode, openCtx]
  );

  // 编辑分组处理函数
  const handleEditClick = () => {
    setEditDialogOpen(true);
  };

  // 更新分组处理函数
  const handleUpdateGroup = (updatedGroup: Group) => {
    if (onUpdateGroup) {
      onUpdateGroup(updatedGroup);
      setEditDialogOpen(false);
    }
  };

  // 删除分组处理函数
  const handleDeleteGroup = (groupId: number) => {
    if (onDeleteGroup) {
      onDeleteGroup(groupId);
      setEditDialogOpen(false);
    }
  };

  // 判断是否为当前正在编辑的分组
  const isCurrentEditingGroup = sortMode === 'SiteSort' && currentSortingGroupId === group.id;

  // 渲染站点卡片区域
  const renderSites = () => {
    // 使用本地状态中的站点数据
    const sitesToRender = isCurrentEditingGroup ? sites : group.sites;

    // 浏览模式：收藏站点置顶（稳定排序，保持其余站点原有顺序）
    let orderedSites = sitesToRender;
    if (viewMode !== 'edit' && favoriteIds && favoriteIds.size > 0) {
      orderedSites = [...sitesToRender].sort(
        (a, b) =>
          (favoriteIds.has(b.id as number) ? 1 : 0) - (favoriteIds.has(a.id as number) ? 1 : 0)
      );
    }

    // 如果当前不是正在编辑的分组且处于站点排序模式，不显示站点
    if (!isCurrentEditingGroup && sortMode === 'SiteSort') {
      return null;
    }

    // 如果是编辑模式，使用DndContext包装
    if (isCurrentEditingGroup) {
      return (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleSiteDragEnd}
        >
          <SortableContext
            items={sitesToRender.map((site) => `site-${site.id}`)}
            strategy={rectSortingStrategy}
          >
            <Box sx={{ width: '100%' }}>
              <Box
                className='group-sites-row'
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  margin: -1, // 抵消内部padding，确保边缘对齐
                }}
              >
                {sitesToRender.map((site, idx) => (
                  <Box
                    key={site.id || idx}
                    className='group-site-item'
                    sx={{
                      width: {
                        xs: '100%',
                        sm: '50%',
                        md: '33.33%',
                        lg: '25%',
                        xl: '20%',
                      },
                      padding: 1, // 与浏览态列宽保持一致，防止点击排序瞬间布局跳动
                      boxSizing: 'border-box',
                    }}
                  >
                    <SiteCard
                      site={site}
                      onUpdate={onUpdate}
                      onDelete={onDelete}
                      isEditMode={true}
                      viewMode={viewMode}
                      canManage={canManage}
                      index={idx}
                      iconApi={configs?.['site.iconApi']} // 传入iconApi配置
                      groups={groups}
                      onMoveGroup={onMoveGroup}
                      isFavorite={favoriteIds?.has(site.id as number) ?? false}
                      onToggleFavorite={onToggleFavorite}
                      onCopyUrl={onCopyUrl}
                      onSiteVisit={onSiteVisit}
                      lazyLoadImages={configs?.['site.lazyLoadImages'] === 'true'} // 懒加载开关（性能优化）
                      imageCache={configs?.['site.imageCache'] === 'true'} // 图标本地缓存开关（性能优化）
                      networkMode={networkMode}
                    />
                  </Box>
                ))}
              </Box>
            </Box>
          </SortableContext>
        </DndContext>
      );
    }

    // 普通模式下的渲染
    return (
      <Box
        className='group-sites-row'
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          margin: -1, // 抵消内部padding，确保边缘对齐
        }}
      >
        {orderedSites.map((site) => (
          <Box
            key={site.id}
            className='group-site-item'
            sx={{
              width: {
                xs: '100%',
                sm: '50%',
                md: '33.33%',
                lg: '25%',
                xl: '20%',
              },
              padding: 1, // 内部间距，更均匀的分布
              boxSizing: 'border-box', // 确保padding不影响宽度计算
            }}
          >
            <SiteCard
              site={site}
              onUpdate={onUpdate}
              onDelete={onDelete}
              isEditMode={false}
              viewMode={viewMode}
              canManage={canManage}
              iconApi={configs?.['site.iconApi']} // 传入iconApi配置
              groups={groups}
              onMoveGroup={onMoveGroup}
              isFavorite={favoriteIds?.has(site.id as number) ?? false}
              onToggleFavorite={onToggleFavorite}
              onCopyUrl={onCopyUrl}
              onSiteVisit={onSiteVisit}
              lazyLoadImages={configs?.['site.lazyLoadImages'] === 'true'} // 懒加载开关（性能优化）
              imageCache={configs?.['site.imageCache'] === 'true'} // 图标本地缓存开关（性能优化）
              networkMode={networkMode}
            />
          </Box>
        ))}
      </Box>
    );
  };

  // 保存站点排序
  const handleSaveSiteOrder = () => {
    if (!group.id) {
      console.error('分组 ID 不存在,无法保存排序');
      return;
    }
    onSaveSiteOrder(group.id, sites);
  };

  // 处理排序按钮点击
  const handleSortClick = () => {
    if (!group.id) {
      console.error('分组 ID 不存在,无法开始排序');
      return;
    }
    if (group.sites.length < 2) {
      setSnackbarMessage('至少需要2个站点才能进行排序');
      setSnackbarOpen(true);
      return;
    }
    // 确保分组展开
    if (isCollapsed) {
      setIsCollapsed(false);
    }
    onStartSiteSort(group.id);
  };

  // 关闭提示消息
  const handleCloseSnackbar = () => {
    setSnackbarOpen(false);
  };

  const canAcceptExternalDrop = Boolean(
    canManage && sortMode === 'None' && onMoveGroup && group.id
  );

  return (
    <Paper
      ref={setGroupNodeRef}
      elevation={0}
      onContextMenu={handleContextMenu}
      onDragOver={(e) => {
        if (!canAcceptExternalDrop) return;
        if (e.dataTransfer.types.includes('application/x-navihive-site-id')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (!isExternalSiteDropTarget) setIsExternalSiteDropTarget(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsExternalSiteDropTarget(false);
        }
      }}
      onDrop={(e) => {
        setIsExternalSiteDropTarget(false);
        if (!canAcceptExternalDrop || !onMoveGroup || !group.id) return;
        const raw = e.dataTransfer.getData('application/x-navihive-site-id');
        const siteId = Number.parseInt(raw, 10);
        if (!Number.isSafeInteger(siteId) || siteId <= 0) return;
        if (group.sites.some((s) => s.id === siteId)) return;
        e.preventDefault();
        onMoveGroup(siteId, group.id);
      }}
      className='group-card'
      data-group-dragging={isGroupDragging ? 'true' : undefined}
      style={{
        transform: CSS.Transform.toString(groupTransform),
        transition: groupTransition,
        zIndex: isGroupDragging ? 20 : undefined,
        position: 'relative',
      }}
      sx={{
        borderRadius: isExternalSiteDropTarget ? 'var(--radius-lg)' : 0,
        p: isExternalSiteDropTarget ? 1 : 0,
        border: isExternalSiteDropTarget ? '2px dashed var(--color-accent)' : 'none',
        bgcolor: isExternalSiteDropTarget ? 'var(--color-accent-dim)' : 'transparent',
        boxShadow: isGroupDragging ? 'var(--shadow-md)' : 'none',
        transition: isGroupDragging
          ? 'none'
          : 'border-color 160ms ease, background-color 160ms ease',
        '&:hover': { bgcolor: 'transparent' },
        '&[data-group-dragging="true"]': {
          borderColor: 'var(--color-accent-muted)',
          bgcolor: 'var(--color-elevated)',
          borderRadius: 'var(--radius-lg)',
          p: 1.5,
        },
      }}
    >
      <Box
        display='flex'
        flexDirection={{ xs: 'column', sm: 'row' }}
        justifyContent='space-between'
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        mb={isCollapsed ? 0 : 1.5}
        gap={1.25}
        className='group-card-header'
        sx={{
          minHeight: 44,
          borderBottom: isCollapsed ? 'none' : '1px solid var(--color-border)',
          pb: isCollapsed ? 0 : 1.25,
          '&:hover .group-drag-handle, &:focus-within .group-drag-handle': {
            opacity: 0.72,
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            minWidth: 0,
          }}
        >
          {enableGroupDrag && (
            <Tooltip title={isGroupOrderUpdating ? '正在保存分组顺序' : '拖动调整分组顺序'}>
              <span>
                <IconButton
                  className='group-drag-handle'
                  size='small'
                  disabled={isGroupOrderUpdating}
                  aria-label='拖动调整分组顺序'
                  aria-busy={isGroupOrderUpdating}
                  {...groupDragAttributes}
                  {...groupDragListeners}
                  sx={{
                    width: 44,
                    height: 44,
                    ml: -0.75,
                    color: 'var(--text-tertiary)',
                    cursor: isGroupDragging ? 'grabbing' : 'grab',
                    opacity: isGroupDragging ? 1 : 0.35,
                    transition: 'opacity 140ms ease, color 140ms ease',
                    touchAction: 'none',
                    '&:hover, &:focus-visible': {
                      opacity: 1,
                      color: 'var(--color-accent)',
                      bgcolor: 'var(--color-accent-dim)',
                    },
                    '@media (hover: none), (pointer: coarse)': {
                      opacity: 0.6,
                    },
                  }}
                >
                  <DragIndicatorIcon fontSize='small' />
                </IconButton>
              </span>
            </Tooltip>
          )}
          <IconButton
            size='small'
            className='collapse-icon'
            onClick={handleToggleCollapse}
            aria-expanded={!isCollapsed}
            sx={{
              width: 36,
              height: 36,
              transform: isCollapsed ? 'rotate(0deg)' : 'rotate(180deg)',
              color: 'var(--text-tertiary)',
              transition: 'transform 180ms ease, color 140ms ease',
              '&:hover': { color: 'var(--color-accent)', bgcolor: 'var(--color-accent-dim)' },
            }}
            aria-label={isCollapsed ? '展开分组' : '折叠分组'}
          >
            <ExpandMoreIcon />
          </IconButton>
          <Typography
            variant='h6'
            component='h2'
            role='button'
            tabIndex={0}
            aria-expanded={!isCollapsed}
            onClick={handleToggleCollapse}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleToggleCollapse();
              }
            }}
            sx={{
              fontFamily: 'var(--font-heading)',
              fontSize: { xs: '0.95rem', sm: '1rem' },
              lineHeight: 1.35,
              fontWeight: 700,
              letterSpacing: '-0.01em',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              minWidth: 0,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
            }}
          >
            {group.icon && (
              <Box component='span' sx={{ fontSize: '1.05em', lineHeight: 1 }} aria-hidden='true'>
                {group.icon}
              </Box>
            )}
            <span>{group.name}</span>
            {canManage && group.is_public === 0 && (
              <Tooltip title='私密分组（仅管理员可见）'>
                <LockOutlinedIcon
                  sx={{ fontSize: 13, opacity: 0.6, color: 'var(--text-tertiary)' }}
                />
              </Tooltip>
            )}
            <Typography
              component='span'
              variant='body2'
              className='tabular-nums'
              sx={{
                fontFamily: 'var(--font-body)',
                color: 'var(--text-tertiary)',
                fontSize: '12px',
              }}
            >
              {group.sites.length}
            </Typography>
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'row', sm: 'row' },
            gap: 1,
            width: { xs: '100%', sm: 'auto' },
            flexWrap: 'wrap',
            justifyContent: { xs: 'flex-start', sm: 'flex-end' },
          }}
        >
          {isCurrentEditingGroup ? (
            <Button
              variant='contained'
              color='primary'
              size='small'
              startIcon={<SaveIcon />}
              onClick={handleSaveSiteOrder}
              sx={{
                minWidth: 'auto',
                fontSize: { xs: '0.75rem', sm: '0.875rem' },
              }}
            >
              保存顺序
            </Button>
          ) : (
            sortMode === 'None' &&
            viewMode === 'edit' && ( // 编辑模式使用克制的轻量工具条，突出书签卡片本身
              <>
                {onAddSite && group.id && (
                  <Button
                    variant='text'
                    size='small'
                    onClick={() => onAddSite(group.id)}
                    startIcon={<AddIcon sx={{ fontSize: 16 }} />}
                    sx={{
                      minWidth: 'auto',
                      px: 1.25,
                      fontSize: { xs: '0.75rem', sm: '0.8125rem' },
                      color: 'var(--color-accent)',
                      bgcolor: 'var(--color-accent-dim)',
                      border: '1px solid var(--color-accent-muted)',
                      '&:hover': {
                        bgcolor: 'var(--color-accent)',
                        color: 'var(--text-on-accent)',
                        borderColor: 'var(--color-accent)',
                      },
                    }}
                  >
                    添加卡片
                  </Button>
                )}
                <Button
                  variant='text'
                  size='small'
                  startIcon={<SortIcon sx={{ fontSize: 16 }} />}
                  onClick={handleSortClick}
                  sx={{
                    minWidth: 'auto',
                    px: 1.25,
                    fontSize: { xs: '0.75rem', sm: '0.8125rem' },
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--color-border)',
                    '&:hover': {
                      color: 'var(--text-primary)',
                      bgcolor: 'var(--color-card-hover)',
                      borderColor: 'var(--color-border-strong)',
                    },
                  }}
                >
                  排序
                </Button>

                {onUpdateGroup && onDeleteGroup && (
                  <Tooltip title='编辑分组'>
                    <IconButton
                      onClick={handleEditClick}
                      size='small'
                      sx={{
                        alignSelf: 'center',
                        color: 'var(--text-tertiary)',
                        '&:hover': {
                          color: 'var(--color-accent)',
                          bgcolor: 'var(--color-accent-dim)',
                        },
                      }}
                      aria-label='编辑分组'
                    >
                      <EditIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </>
            )
          )}
        </Box>
      </Box>

      {/* 使用 Collapse 组件包装站点卡片区域 */}
      <Collapse in={!isCollapsed} timeout='auto'>
        {renderSites()}
      </Collapse>

      {/* 编辑分组弹窗（按需挂载） */}
      {editDialogOpen && onUpdateGroup && onDeleteGroup && (
        <EditGroupDialog
          open={editDialogOpen}
          group={group}
          onClose={() => setEditDialogOpen(false)}
          onSave={handleUpdateGroup}
          onDelete={handleDeleteGroup}
        />
      )}

      {/* 分组右键菜单（按需挂载） */}
      {viewMode === 'edit' && ctxPosition && (
        <ContextMenuPopper
          position={ctxPosition}
          onClose={closeCtx}
          actions={groupContextActions(() => setDeleteConfirmOpen(true))}
        />
      )}

      {deleteConfirmOpen && (
        <ConfirmDialog
          open={deleteConfirmOpen}
          title='删除分组'
          description={`确定删除分组「${group.name}」？\n此分组下的所有站点也将被永久删除。`}
          confirmLabel='删除'
          destructive
          onCancel={() => setDeleteConfirmOpen(false)}
          onConfirm={() => {
            setDeleteConfirmOpen(false);
            if (group.id) handleDeleteGroup(group.id);
          }}
        />
      )}

      {/* 提示消息（仅打开时挂载） */}
      {snackbarOpen && (
        <Snackbar open={snackbarOpen} autoHideDuration={6000} onClose={handleCloseSnackbar}>
          <Alert onClose={handleCloseSnackbar} severity='info' sx={{ width: '100%' }}>
            {snackbarMessage}
          </Alert>
        </Snackbar>
      )}
    </Paper>
  );
});

export default GroupCard;
