/**
 * 批量管理站点控制台
 * 支持按关键词/分组/权限筛选，一键批量移动分组、批量切换公开/私密与批量删除
 */
import { useState, useEffect, useMemo } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Checkbox,
  Divider,
  IconButton,
  Alert,
  Avatar,
  TextField,
  InputAdornment,
  SelectChangeEvent,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import DriveFileMoveIcon from '@mui/icons-material/DriveFileMove';
import SearchIcon from '@mui/icons-material/Search';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import type { Site, Group } from '../../API/http';
import ConfirmDialog from '../ConfirmDialog';
import { getEmojiIconText, getIconProxyUrl, isEmojiIcon } from '../../utils/url';

interface BatchMoveDialogProps {
  open: boolean;
  onClose: () => void;
  sites: Site[];
  groups: Group[];
  onBatchMove: (siteIds: number[], targetGroupId: number) => Promise<void>;
  onBatchDelete?: (siteIds: number[]) => Promise<void>;
  onBatchVisibility?: (siteIds: number[], isPublic: 0 | 1) => Promise<void>;
}

export default function BatchMoveDialog({
  open,
  onClose,
  sites,
  groups,
  onBatchMove,
  onBatchDelete,
  onBatchVisibility,
}: BatchMoveDialogProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [targetGroupId, setTargetGroupId] = useState<number>(
    groups.length > 0 && groups[0]?.id ? groups[0].id : 0
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterGroupId, setFilterGroupId] = useState<string>('all');
  const [filterVisibility, setFilterVisibility] = useState<'all' | 'public' | 'private'>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (open && groups.length > 0) {
      setTargetGroupId((prev) => {
        if (prev && groups.some((g) => g.id === prev)) return prev;
        return groups[0]?.id ?? 0;
      });
    }
    if (!open) {
      setSearchQuery('');
      setFilterGroupId('all');
      setFilterVisibility('all');
      setConfirmDeleteOpen(false);
    }
  }, [open, groups]);

  const groupNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const group of groups) {
      if (group.id !== undefined) {
        map.set(group.id, group.name);
      }
    }
    return map;
  }, [groups]);

  const filteredSites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sites.filter((site) => {
      if (filterGroupId !== 'all' && String(site.group_id) !== filterGroupId) {
        return false;
      }
      if (filterVisibility === 'public' && site.is_public === 0) return false;
      if (filterVisibility === 'private' && site.is_public !== 0) return false;
      if (q) {
        const matchName = site.name.toLowerCase().includes(q);
        const matchUrl = site.url.toLowerCase().includes(q);
        if (!matchName && !matchUrl) return false;
      }
      return true;
    });
  }, [sites, filterGroupId, filterVisibility, searchQuery]);

  const filteredIds = useMemo(
    () => filteredSites.map((s) => s.id).filter((id): id is number => id != null),
    [filteredSites]
  );

  const selectedInFilterCount = useMemo(() => {
    const set = new Set(selectedIds);
    return filteredIds.filter((id) => set.has(id)).length;
  }, [filteredIds, selectedIds]);

  const allFilteredSelected =
    filteredIds.length > 0 && selectedInFilterCount === filteredIds.length;

  const handleToggleSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]
    );
  };

  const handleSelectAllFiltered = () => {
    const filteredSet = new Set(filteredIds);
    if (allFilteredSelected) {
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleMove = async () => {
    if (selectedIds.length === 0 || targetGroupId === 0) return;
    setBusyAction('move');
    try {
      await onBatchMove(selectedIds, targetGroupId);
      setSelectedIds([]);
      onClose();
    } catch (err) {
      console.error('批量移动失败:', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleVisibility = async (isPublic: 0 | 1) => {
    if (!onBatchVisibility || selectedIds.length === 0) return;
    setBusyAction(isPublic === 1 ? 'public' : 'private');
    try {
      await onBatchVisibility(selectedIds, isPublic);
      setSelectedIds([]);
    } catch (err) {
      console.error('批量修改可见性失败:', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmDelete = async () => {
    setConfirmDeleteOpen(false);
    if (!onBatchDelete || selectedIds.length === 0) return;
    setBusyAction('delete');
    try {
      await onBatchDelete(selectedIds);
      setSelectedIds([]);
    } catch (err) {
      console.error('批量删除失败:', err);
    } finally {
      setBusyAction(null);
    }
  };

  const handleClose = () => {
    setSelectedIds([]);
    setTargetGroupId(groups.length > 0 && groups[0]?.id ? groups[0].id : 0);
    onClose();
  };

  const isBusy = busyAction !== null;

  return (
    <>
      <Dialog open={open} onClose={handleClose} maxWidth='md' fullWidth>
        <DialogTitle>
          <Box display='flex' justifyContent='space-between' alignItems='center'>
            <Box display='flex' alignItems='center' gap={1}>
              <DriveFileMoveIcon color='primary' />
              <Typography variant='h6' fontWeight='600'>
                批量管理站点
              </Typography>
            </Box>
            <IconButton onClick={handleClose} size='small' aria-label='关闭'>
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <Divider />
        <DialogContent>
          {/* 筛选工具栏 */}
          <Box
            sx={{
              display: 'flex',
              gap: 1.25,
              mb: 2,
              flexDirection: { xs: 'column', sm: 'row' },
            }}
          >
            <TextField
              size='small'
              placeholder='搜索站点名称或 URL...'
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              sx={{ flex: 2 }}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchIcon sx={{ fontSize: 17, color: 'var(--text-tertiary)' }} />
                    </InputAdornment>
                  ),
                },
              }}
            />

            <FormControl size='small' sx={{ flex: 1, minWidth: 130 }}>
              <InputLabel>来源分组</InputLabel>
              <Select
                value={filterGroupId}
                label='来源分组'
                onChange={(e) => setFilterGroupId(e.target.value)}
              >
                <MenuItem value='all'>全部分组</MenuItem>
                {groups.map((group) => (
                  <MenuItem key={group.id} value={String(group.id)}>
                    {group.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size='small' sx={{ flex: 1, minWidth: 110 }}>
              <InputLabel>可见性</InputLabel>
              <Select
                value={filterVisibility}
                label='可见性'
                onChange={(e) =>
                  setFilterVisibility(e.target.value as 'all' | 'public' | 'private')
                }
              >
                <MenuItem value='all'>全部</MenuItem>
                <MenuItem value='public'>仅公开</MenuItem>
                <MenuItem value='private'>仅私密</MenuItem>
              </Select>
            </FormControl>
          </Box>

          {/* 统计与全选栏 */}
          <Box
            sx={{
              mb: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 1,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant='body2' color='text.secondary'>
                已选择 {selectedIds.length} 个（当前筛选共 {filteredSites.length} / {sites.length}{' '}
                个）
              </Typography>
              <Button
                size='small'
                onClick={handleSelectAllFiltered}
                disabled={filteredIds.length === 0}
                sx={{ minWidth: 'auto', fontSize: '0.75rem' }}
              >
                {allFilteredSelected ? '取消全选当前' : '全选当前列表'}
              </Button>
              {selectedIds.length > 0 && (
                <Button
                  size='small'
                  color='inherit'
                  onClick={() => setSelectedIds([])}
                  sx={{ minWidth: 'auto', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}
                >
                  清空已选
                </Button>
              )}
            </Box>
          </Box>

          {/* 站点列表 */}
          <List
            sx={{
              maxHeight: 320,
              overflow: 'auto',
              border: 1,
              borderColor: 'divider',
              borderRadius: 1,
            }}
          >
            {filteredSites.length === 0 ? (
              <Box sx={{ py: 4, textAlign: 'center', color: 'var(--text-tertiary)' }}>
                <Typography variant='body2'>没有符合筛选条件的站点</Typography>
              </Box>
            ) : (
              filteredSites.map((site) => {
                const checked = site.id ? selectedIds.includes(site.id) : false;
                const emoji = isEmojiIcon(site.icon) ? getEmojiIconText(site.icon) : '';
                const avatarSrc = !emoji && site.icon ? getIconProxyUrl(site.icon) : undefined;
                return (
                  <ListItemButton
                    key={site.id}
                    dense
                    component='div'
                    onClick={() => site.id && handleToggleSelect(site.id)}
                    selected={checked}
                    sx={{ cursor: 'pointer' }}
                  >
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      <Checkbox
                        edge='start'
                        checked={checked}
                        tabIndex={-1}
                        disableRipple
                        size='small'
                      />
                    </ListItemIcon>
                    <ListItemIcon sx={{ minWidth: 34 }}>
                      <Avatar
                        src={avatarSrc}
                        sx={{ width: 24, height: 24, fontSize: emoji ? '14px' : '0.75rem' }}
                      >
                        {emoji || site.name.charAt(0)}
                      </Avatar>
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                          <Typography variant='body2' noWrap>
                            {site.name}
                          </Typography>
                          {site.is_public === 0 && (
                            <LockOutlinedIcon
                              sx={{ fontSize: 13, color: 'var(--text-tertiary)', flexShrink: 0 }}
                            />
                          )}
                        </Box>
                      }
                      secondary={
                        <Typography variant='caption' color='text.secondary' noWrap display='block'>
                          {site.url}
                          <Typography
                            component='span'
                            variant='caption'
                            sx={{
                              ml: 1,
                              px: 0.5,
                              borderRadius: '4px',
                              bgcolor: 'action.selected',
                              color: 'text.secondary',
                            }}
                          >
                            {groupNameMap.get(site.group_id) || '未知分组'}
                          </Typography>
                        </Typography>
                      }
                    />
                  </ListItemButton>
                );
              })
            )}
          </List>

          {/* 批量移动目标分组 + 批量操作条 */}
          <Box
            sx={{
              mt: 2,
              p: 1.5,
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--color-border)',
              bgcolor: 'var(--color-surface)',
              display: 'flex',
              flexDirection: 'column',
              gap: 1.25,
            }}
          >
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                flexWrap: 'wrap',
              }}
            >
              <FormControl size='small' sx={{ minWidth: 180, flex: 1 }}>
                <InputLabel>目标分组</InputLabel>
                <Select
                  value={String(targetGroupId)}
                  label='目标分组'
                  onChange={(e: SelectChangeEvent) => setTargetGroupId(Number(e.target.value))}
                >
                  {groups.map((group) => (
                    <MenuItem key={group.id} value={group.id}>
                      {group.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Button
                onClick={handleMove}
                variant='contained'
                color='primary'
                disabled={selectedIds.length === 0 || targetGroupId === 0 || isBusy}
                startIcon={<DriveFileMoveIcon />}
              >
                {busyAction === 'move' ? '移动中...' : `移动到分组 (${selectedIds.length})`}
              </Button>
            </Box>

            {(onBatchVisibility || onBatchDelete) && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                {onBatchVisibility && (
                  <>
                    <Button
                      size='small'
                      variant='outlined'
                      disabled={selectedIds.length === 0 || isBusy}
                      startIcon={<VisibilityIcon sx={{ fontSize: 16 }} />}
                      onClick={() => void handleVisibility(1)}
                    >
                      {busyAction === 'public' ? '处理中...' : '设为公开'}
                    </Button>
                    <Button
                      size='small'
                      variant='outlined'
                      disabled={selectedIds.length === 0 || isBusy}
                      startIcon={<VisibilityOffIcon sx={{ fontSize: 16 }} />}
                      onClick={() => void handleVisibility(0)}
                    >
                      {busyAction === 'private' ? '处理中...' : '设为私密'}
                    </Button>
                  </>
                )}
                {onBatchDelete && (
                  <Button
                    size='small'
                    color='error'
                    variant='outlined'
                    disabled={selectedIds.length === 0 || isBusy}
                    startIcon={<DeleteOutlineIcon sx={{ fontSize: 16 }} />}
                    onClick={() => setConfirmDeleteOpen(true)}
                    sx={{ ml: 'auto' }}
                  >
                    {busyAction === 'delete' ? '删除中...' : `批量删除 (${selectedIds.length})`}
                  </Button>
                )}
              </Box>
            )}
          </Box>

          {selectedIds.length > 0 && targetGroupId > 0 && (
            <Alert severity='info' sx={{ mt: 1.5 }}>
              已选中 {selectedIds.length} 个站点；目标分组为「
              {groups.find((g) => g.id === targetGroupId)?.name || '目标分组'}」
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={handleClose} variant='outlined' disabled={isBusy}>
            关闭
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title='批量删除站点'
        description={`确定永久删除已选中的 ${selectedIds.length} 个站点吗？此操作不可恢复。`}
        confirmLabel='确认删除'
        destructive
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  );
}
