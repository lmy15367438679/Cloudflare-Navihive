/**
 * 一键链接检测与重复链接查重组件
 * 支持批量检测站点 URL 可访问性、快速编辑/删除/清理异常项，以及按归一化 URL 查重去重
 */
import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  LinearProgress,
  Chip,
  IconButton,
  Divider,
  Alert,
  Tabs,
  Tab,
  Tooltip,
} from '@mui/material';

import CloseIcon from '@mui/icons-material/Close';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import ErrorIcon from '@mui/icons-material/Error';
import TimerIcon from '@mui/icons-material/Timer';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import type { Group, Site, LinkCheckResult } from '../../API/http';
import { findDuplicateSites } from '../../utils/url';
import ConfirmDialog from '../ConfirmDialog';

interface LinkCheckerProps {
  open: boolean;
  onClose: () => void;
  sites: Site[];
  groups?: Group[];
  apiBaseUrl?: string;
  onCheckLinks?: (
    urls: string[],
    signal?: AbortSignal
  ) => Promise<{ success: boolean; results: LinkCheckResult[] }>;
  onEditSite?: (site: Site) => void;
  onDeleteSite?: (siteId: number) => Promise<void> | void;
  onBatchDeleteSites?: (siteIds: number[]) => Promise<void>;
}

type StatusFilter = 'all' | 'ok' | 'redirect' | 'error';

export default function LinkChecker({
  open,
  onClose,
  sites,
  groups = [],
  apiBaseUrl = '/api',
  onCheckLinks,
  onEditSite,
  onDeleteSite,
  onBatchDeleteSites,
}: LinkCheckerProps) {
  const [tab, setTab] = useState(0);
  const [results, setResults] = useState<LinkCheckResult[]>([]);
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [confirmMode, setConfirmMode] = useState<'errors' | 'duplicates' | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const siteByUrl = useMemo(() => {
    const map = new Map<string, Site>();
    for (const s of sites) {
      map.set(s.url, s);
    }
    return map;
  }, [sites]);

  const groupNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const g of groups) {
      if (g.id !== undefined) map.set(g.id, g.name);
    }
    return map;
  }, [groups]);

  const duplicateGroups = useMemo(() => findDuplicateSites(sites), [sites]);

  const duplicateIdsToRemove = useMemo(() => {
    const ids: number[] = [];
    for (const group of duplicateGroups) {
      for (let i = 1; i < group.sites.length; i++) {
        const id = group.sites[i]?.id;
        if (id != null) ids.push(id);
      }
    }
    return ids;
  }, [duplicateGroups]);

  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      setChecking(false);
      setConfirmMode(null);
    }
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [open]);

  const handleCheckLinks = useCallback(async () => {
    if (sites.length === 0) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setChecking(true);
    setProgress(0);
    setResults([]);
    setStatusFilter('all');

    const urls = sites.map((s) => s.url);
    const batchSize = 20;
    const allResults: LinkCheckResult[] = [];

    for (let i = 0; i < urls.length; i += batchSize) {
      if (controller.signal.aborted) return;
      const batch = urls.slice(i, i + batchSize);
      try {
        const data = onCheckLinks
          ? await onCheckLinks(batch, controller.signal)
          : await (async () => {
              const response = await fetch(`${apiBaseUrl}/check-links`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                signal: controller.signal,
                body: JSON.stringify({ urls: batch }),
              });
              return (await response.json()) as { success: boolean; results: LinkCheckResult[] };
            })();
        if (controller.signal.aborted) return;
        if (data.success && data.results) {
          allResults.push(...data.results);
          setResults([...allResults]);
        }
      } catch (err) {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        for (const url of batch) {
          allResults.push({
            url,
            status: 'error',
            error: '检测服务不可用',
          });
        }
        setResults([...allResults]);
      }
      setProgress(Math.min(((i + batchSize) / urls.length) * 100, 100));
    }

    if (!controller.signal.aborted) {
      setResults(allResults);
      setProgress(100);
      setChecking(false);
    }
  }, [sites, apiBaseUrl, onCheckLinks]);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'ok':
        return <CheckCircleIcon sx={{ color: 'success.main' }} />;
      case 'redirect':
        return <WarningIcon sx={{ color: 'warning.main' }} />;
      case 'error':
      case 'timeout':
        return <ErrorIcon sx={{ color: 'error.main' }} />;
      default:
        return <WarningIcon />;
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'ok':
        return '正常';
      case 'redirect':
        return '重定向';
      case 'error':
        return '异常';
      case 'timeout':
        return '超时';
      default:
        return '未知';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ok':
        return 'success' as const;
      case 'redirect':
        return 'warning' as const;
      case 'error':
      case 'timeout':
        return 'error' as const;
      default:
        return 'default' as const;
    }
  };

  const stats = useMemo(
    () => ({
      total: results.length,
      ok: results.filter((r) => r.status === 'ok').length,
      redirect: results.filter((r) => r.status === 'redirect').length,
      error: results.filter((r) => r.status === 'error' || r.status === 'timeout').length,
    }),
    [results]
  );

  const filteredResults = useMemo(() => {
    if (statusFilter === 'all') return results;
    if (statusFilter === 'error') {
      return results.filter((r) => r.status === 'error' || r.status === 'timeout');
    }
    return results.filter((r) => r.status === statusFilter);
  }, [results, statusFilter]);

  const errorSiteIds = useMemo(() => {
    const ids: number[] = [];
    const seen = new Set<number>();
    for (const r of results) {
      if (r.status !== 'error' && r.status !== 'timeout') continue;
      const s = siteByUrl.get(r.url);
      if (s?.id != null && !seen.has(s.id)) {
        seen.add(s.id);
        ids.push(s.id);
      }
    }
    return ids;
  }, [results, siteByUrl]);

  const handleDeleteSingle = async (siteId: number, siteUrl: string) => {
    if (!onDeleteSite) return;
    await onDeleteSite(siteId);
    setResults((prev) => prev.filter((r) => r.url !== siteUrl));
  };

  const handleConfirmBatchDelete = async () => {
    if (!onBatchDeleteSites || !confirmMode) return;
    const ids = confirmMode === 'errors' ? errorSiteIds : duplicateIdsToRemove;
    setConfirmMode(null);
    if (ids.length === 0) return;

    setCleaning(true);
    try {
      await onBatchDeleteSites(ids);
      if (confirmMode === 'errors') {
        const deletedSet = new Set(ids);
        setResults((prev) =>
          prev.filter((r) => {
            const s = siteByUrl.get(r.url);
            return !s?.id || !deletedSet.has(s.id);
          })
        );
      }
    } finally {
      setCleaning(false);
    }
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth='md' fullWidth>
        <DialogTitle sx={{ pb: 1.25 }}>
          <Box display='flex' justifyContent='space-between' alignItems='center'>
            <Typography variant='h6' fontWeight='600'>
              链接巡检与查重
            </Typography>
            <IconButton onClick={onClose} size='small' aria-label='关闭'>
              <CloseIcon />
            </IconButton>
          </Box>
        </DialogTitle>
        <Divider />

        <Tabs
          value={tab}
          onChange={(_, v) => setTab(v)}
          variant='fullWidth'
          sx={{
            borderBottom: 1,
            borderColor: 'var(--color-border)',
            minHeight: 42,
            '& .MuiTab-root': {
              minHeight: 42,
              fontSize: '13.5px',
              fontWeight: 500,
              color: 'var(--text-secondary)',
              '&.Mui-selected': { color: 'var(--color-accent)', fontWeight: 600 },
            },
            '& .MuiTabs-indicator': { backgroundColor: 'var(--color-accent)' },
          }}
        >
          <Tab label='可用性检测' />
          <Tab
            label={
              duplicateGroups.length > 0
                ? `重复链接查重 (${duplicateGroups.length})`
                : '重复链接查重'
            }
          />
        </Tabs>

        <DialogContent>
          {tab === 0 && (
            <>
              <Box sx={{ mb: 2 }}>
                <Typography variant='body2' color='text.secondary' gutterBottom>
                  检测所有站点链接的可用性，共 {sites.length} 个站点
                </Typography>
                {!checking && results.length === 0 && (
                  <Alert severity='info' sx={{ mt: 1 }}>
                    点击“开始检测”批量检查所有站点链接是否可访问；支持对异常链接直接编辑或一键清理。
                  </Alert>
                )}
              </Box>

              {checking && (
                <Box sx={{ mb: 2 }}>
                  <LinearProgress variant='determinate' value={progress} />
                  <Typography
                    variant='caption'
                    color='text.secondary'
                    sx={{ mt: 0.5, display: 'block' }}
                  >
                    检测中... {Math.round(progress)}%
                  </Typography>
                </Box>
              )}

              {results.length > 0 && (
                <>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      mb: 1.5,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                      <Chip
                        icon={<TimerIcon />}
                        label={`全部 ${stats.total}`}
                        color={statusFilter === 'all' ? 'primary' : 'default'}
                        variant={statusFilter === 'all' ? 'filled' : 'outlined'}
                        size='small'
                        onClick={() => setStatusFilter('all')}
                      />
                      <Chip
                        icon={<CheckCircleIcon />}
                        label={`正常 ${stats.ok}`}
                        color='success'
                        variant={statusFilter === 'ok' ? 'filled' : 'outlined'}
                        size='small'
                        onClick={() => setStatusFilter((prev) => (prev === 'ok' ? 'all' : 'ok'))}
                      />
                      <Chip
                        icon={<WarningIcon />}
                        label={`重定向 ${stats.redirect}`}
                        color='warning'
                        variant={statusFilter === 'redirect' ? 'filled' : 'outlined'}
                        size='small'
                        onClick={() =>
                          setStatusFilter((prev) => (prev === 'redirect' ? 'all' : 'redirect'))
                        }
                      />
                      <Chip
                        icon={<ErrorIcon />}
                        label={`异常 ${stats.error}`}
                        color='error'
                        variant={statusFilter === 'error' ? 'filled' : 'outlined'}
                        size='small'
                        onClick={() =>
                          setStatusFilter((prev) => (prev === 'error' ? 'all' : 'error'))
                        }
                      />
                    </Box>

                    {errorSiteIds.length > 0 && onBatchDeleteSites && !checking && (
                      <Button
                        size='small'
                        color='error'
                        variant='outlined'
                        disabled={cleaning}
                        startIcon={<DeleteSweepIcon fontSize='small' />}
                        onClick={() => setConfirmMode('errors')}
                      >
                        清理异常站点 ({errorSiteIds.length})
                      </Button>
                    )}
                  </Box>

                  <List sx={{ maxHeight: 380, overflow: 'auto' }}>
                    {filteredResults.map((result, index) => {
                      const site = siteByUrl.get(result.url);
                      return (
                        <ListItem
                          key={`${result.url}-${index}`}
                          divider
                          secondaryAction={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                              <Tooltip title='在新标签页打开'>
                                <IconButton
                                  size='small'
                                  component='a'
                                  href={result.url}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                  aria-label='打开链接'
                                >
                                  <OpenInNewIcon sx={{ fontSize: 16 }} />
                                </IconButton>
                              </Tooltip>
                              {site && onEditSite && (
                                <Tooltip title='编辑站点'>
                                  <IconButton
                                    size='small'
                                    onClick={() => onEditSite(site)}
                                    aria-label={`编辑 ${site.name}`}
                                  >
                                    <EditOutlinedIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {site?.id != null && onDeleteSite && (
                                <Tooltip title='删除站点'>
                                  <IconButton
                                    size='small'
                                    color='error'
                                    onClick={() => void handleDeleteSingle(site.id!, result.url)}
                                    aria-label={`删除 ${site.name}`}
                                  >
                                    <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Box>
                          }
                          sx={{ pr: 14 }}
                        >
                          <ListItemIcon sx={{ minWidth: 36 }}>
                            {getStatusIcon(result.status)}
                          </ListItemIcon>
                          <ListItemText
                            primary={
                              <Box display='flex' alignItems='center' gap={1} minWidth={0}>
                                <Typography variant='body2' fontWeight='500' noWrap>
                                  {site?.name || '已移除站点'}
                                </Typography>
                                <Chip
                                  label={getStatusLabel(result.status)}
                                  color={getStatusColor(result.status)}
                                  size='small'
                                  sx={{ height: 20, fontSize: '0.7rem', flexShrink: 0 }}
                                />
                              </Box>
                            }
                            secondary={
                              <Box>
                                <Typography
                                  variant='caption'
                                  display='block'
                                  color='text.secondary'
                                  noWrap
                                >
                                  {result.url}
                                </Typography>
                                {result.statusCode && (
                                  <Typography variant='caption' color='text.secondary'>
                                    状态码: {result.statusCode}
                                    {result.duration && ` | 耗时: ${result.duration}ms`}
                                  </Typography>
                                )}
                                {result.error && (
                                  <Typography variant='caption' color='error' display='block'>
                                    错误: {result.error}
                                  </Typography>
                                )}
                              </Box>
                            }
                          />
                        </ListItem>
                      );
                    })}
                  </List>
                </>
              )}
            </>
          )}

          {tab === 1 && (
            <Box>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                  mb: 2,
                  flexWrap: 'wrap',
                }}
              >
                <Typography variant='body2' color='text.secondary'>
                  自动忽略 http/https 协议、www 前缀与末尾斜杠差异，扫描重复收录的站点。
                </Typography>
                {duplicateIdsToRemove.length > 0 && onBatchDeleteSites && (
                  <Button
                    size='small'
                    color='error'
                    variant='contained'
                    disabled={cleaning}
                    startIcon={<DeleteSweepIcon fontSize='small' />}
                    onClick={() => setConfirmMode('duplicates')}
                  >
                    一键去重（保留首项，删除 {duplicateIdsToRemove.length} 项）
                  </Button>
                )}
              </Box>

              {duplicateGroups.length === 0 ? (
                <Alert severity='success'>未发现重复链接，所有站点 URL 均唯一。</Alert>
              ) : (
                <List sx={{ maxHeight: 400, overflow: 'auto' }}>
                  {duplicateGroups.map((dup) => (
                    <Box
                      key={dup.key}
                      sx={{
                        mb: 1.5,
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                        overflow: 'hidden',
                      }}
                    >
                      <Box
                        sx={{
                          px: 1.5,
                          py: 0.75,
                          bgcolor: 'var(--color-surface)',
                          borderBottom: '1px solid var(--color-border)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                        }}
                      >
                        <Typography variant='caption' fontWeight={600} noWrap>
                          {dup.key}
                        </Typography>
                        <Chip label={`${dup.sites.length} 条重复`} size='small' color='warning' />
                      </Box>
                      {dup.sites.map((site, idx) => (
                        <ListItem
                          key={site.id ?? `${dup.key}-${idx}`}
                          divider={idx < dup.sites.length - 1}
                          dense
                          secondaryAction={
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                              {onEditSite && (
                                <Tooltip title='编辑站点'>
                                  <IconButton
                                    size='small'
                                    onClick={() => onEditSite(site)}
                                    aria-label={`编辑 ${site.name}`}
                                  >
                                    <EditOutlinedIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {site.id != null && onDeleteSite && (
                                <Tooltip title='删除此条'>
                                  <IconButton
                                    size='small'
                                    color='error'
                                    onClick={() => void onDeleteSite(site.id!)}
                                    aria-label={`删除 ${site.name}`}
                                  >
                                    <DeleteOutlineIcon sx={{ fontSize: 16 }} />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Box>
                          }
                          sx={{ pr: 10 }}
                        >
                          <ListItemText
                            primary={
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant='body2' fontWeight={500} noWrap>
                                  {site.name}
                                </Typography>
                                <Chip
                                  label={groupNameMap.get(site.group_id) || '未知分组'}
                                  size='small'
                                  sx={{ height: 18, fontSize: '11px' }}
                                />
                                {idx === 0 && (
                                  <Chip
                                    label='保留项'
                                    size='small'
                                    color='success'
                                    variant='outlined'
                                    sx={{ height: 18, fontSize: '11px' }}
                                  />
                                )}
                              </Box>
                            }
                            secondary={
                              <Typography variant='caption' color='text.secondary' noWrap>
                                {site.url}
                              </Typography>
                            }
                          />
                        </ListItem>
                      ))}
                    </Box>
                  ))}
                </List>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={onClose} variant='outlined'>
            关闭
          </Button>
          {tab === 0 && (
            <Button
              onClick={handleCheckLinks}
              variant='contained'
              color='primary'
              disabled={checking || sites.length === 0}
              startIcon={<PlayArrowIcon />}
            >
              {checking ? '检测中...' : '开始检测'}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmMode !== null}
        title={confirmMode === 'errors' ? '批量清理异常站点' : '一键去重'}
        description={
          confirmMode === 'errors'
            ? `确定永久删除检测失败的 ${errorSiteIds.length} 个站点吗？此操作不可恢复。`
            : `确定保留每组第一项，并永久删除其余 ${duplicateIdsToRemove.length} 个重复站点吗？此操作不可恢复。`
        }
        confirmLabel='确认删除'
        destructive
        onCancel={() => setConfirmMode(null)}
        onConfirm={() => void handleConfirmBatchDelete()}
      />
    </>
  );
}
