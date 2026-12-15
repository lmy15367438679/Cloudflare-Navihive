import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Dialog,
  Box,
  InputBase,
  IconButton,
  ToggleButtonGroup,
  ToggleButton,
  Menu,
  MenuItem,
  Avatar,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Chip,
  Divider,
  Tooltip,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import TravelExploreIcon from '@mui/icons-material/TravelExplore';
import HomeWorkIcon from '@mui/icons-material/HomeWork';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CheckIcon from '@mui/icons-material/Check';
import LanguageIcon from '@mui/icons-material/Language';
import FolderIcon from '@mui/icons-material/Folder';
import HistoryIcon from '@mui/icons-material/History';
import StarIcon from '@mui/icons-material/Star';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { searchInternal, type SearchResultItem } from '../utils/search';
import {
  SEARCH_ENGINES,
  getDefaultSearchEngine,
  getSearchEngineByKey,
  buildSearchUrl,
  isUrl,
  normalizeUrl,
  type SearchEngine,
} from '../config/searchEngines';
import type { Group, Site } from '../API/http';
import { recordRecentSite } from '../utils/recent';
import {
  buildIconCandidates,
  getAvatarHue,
  getDisplayDomain,
  getEffectiveSiteUrl,
  getEmojiIconText,
  getIconProxyUrl,
  isEmojiIcon,
} from '../utils/url';

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  sites: Site[];
  recentSiteIds?: number[];
  favoriteIds?: Set<number>;
  networkMode?: 'external' | 'internal';
  onInternalResultClick?: (result: SearchResultItem) => void;
  onSiteVisit?: (siteId: number) => void;
}

type SearchMode = 'internal' | 'external';

interface QuickEntry {
  kind: 'recent' | 'favorite';
  result: SearchResultItem;
}

function highlightText(text: string, query: string): React.ReactNode {
  if (!text || !query.trim()) return text;
  const tokens = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const lowerText = text.toLowerCase();
  for (const token of tokens) {
    const idx = lowerText.indexOf(token.toLowerCase());
    if (idx !== -1) {
      return (
        <>
          {text.slice(0, idx)}
          <Box
            component='mark'
            sx={{
              bgcolor: 'var(--color-accent-dim)',
              color: 'var(--color-accent)',
              fontWeight: 600,
              px: '2px',
              borderRadius: '3px',
            }}
          >
            {text.slice(idx, idx + token.length)}
          </Box>
          {text.slice(idx + token.length)}
        </>
      );
    }
  }
  return text;
}

function ResultBadge({
  type,
  name,
  url,
  icon,
  isSelected,
}: {
  type: 'site' | 'group';
  name: string;
  url?: string;
  icon?: string;
  isSelected: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (type === 'group') {
    return (
      <Box
        sx={{
          width: 30,
          height: 30,
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: isSelected ? 'var(--color-accent)' : 'var(--color-card)',
          color: isSelected ? 'var(--text-on-accent)' : 'var(--color-accent)',
          border: '1px solid var(--color-border)',
        }}
      >
        <FolderIcon sx={{ fontSize: 16 }} />
      </Box>
    );
  }

  if (isEmojiIcon(icon)) {
    return (
      <Box
        sx={{
          width: 30,
          height: 30,
          borderRadius: '8px',
          bgcolor: 'rgba(255, 255, 255, 0.06)',
          border: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '16px',
          lineHeight: 1,
        }}
      >
        {getEmojiIconText(icon!)}
      </Box>
    );
  }

  const rawCandidate = icon || (url ? buildIconCandidates(icon, url)[0] : '') || '';
  const iconHref = rawCandidate ? getIconProxyUrl(rawCandidate) : '';
  if (iconHref && !imgFailed) {
    return (
      <Box
        sx={{
          width: 30,
          height: 30,
          p: '4px',
          borderRadius: '8px',
          bgcolor: 'rgba(255, 255, 255, 0.06)',
          border: '1px solid var(--color-border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <img
          src={iconHref}
          alt=''
          loading='lazy'
          onError={() => setImgFailed(true)}
          style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 4 }}
        />
      </Box>
    );
  }

  const hue = getAvatarHue((url ? getDisplayDomain(url) : '') || name);
  return (
    <Box
      className='site-card-fallback'
      sx={{ width: 30, height: 30, borderRadius: '8px', fontSize: '13px' }}
      style={{ '--avatar-hue': String(hue) } as React.CSSProperties}
    >
      {name ? name.charAt(0).toUpperCase() : <LanguageIcon sx={{ fontSize: 15 }} />}
    </Box>
  );
}

export default function SearchDialog({
  open,
  onClose,
  groups,
  sites,
  recentSiteIds = [],
  favoriteIds,
  networkMode = 'external',
  onInternalResultClick,
  onSiteVisit,
}: SearchDialogProps) {
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('internal');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedEngine, setSelectedEngine] = useState<SearchEngine>(() => {
    try {
      const saved = localStorage.getItem('selectedSearchEngine');
      return (saved && getSearchEngineByKey(saved)) || getDefaultSearchEngine();
    } catch {
      return getDefaultSearchEngine();
    }
  });
  const [engineAnchor, setEngineAnchor] = useState<null | HTMLElement>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const activeItemRef = useRef<HTMLDivElement>(null);

  const focusInputSafely = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    // preventScroll 防止聚焦瞬间触发视口/弹窗容器微滚动造成视觉抖动
    input.focus({ preventScroll: true });
    input.select();
  }, []);

  useEffect(() => {
    if (!open) {
      setEngineAnchor(null);
    }
  }, [open]);

  const groupNameMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const g of groups) {
      if (g.id !== undefined) map.set(g.id, g.name);
    }
    return map;
  }, [groups]);

  const siteById = useMemo(() => {
    const map = new Map<number, Site>();
    for (const s of sites) {
      if (s.id !== undefined) map.set(s.id, s);
    }
    return map;
  }, [sites]);

  // 空输入快捷列表：优先展示「最近访问」，再补充「我的收藏」（去重）
  const quickEntries = useMemo<QuickEntry[]>(() => {
    if (mode !== 'internal' || query.trim()) return [];
    const entries: QuickEntry[] = [];
    const seen = new Set<number>();

    for (const id of recentSiteIds.slice(0, 6)) {
      const s = siteById.get(id);
      if (!s || s.id === undefined || seen.has(s.id)) continue;
      seen.add(s.id);
      entries.push({
        kind: 'recent',
        result: {
          type: 'site',
          id: s.id,
          groupId: s.group_id,
          groupName: groupNameMap.get(s.group_id) || '未知分组',
          name: s.name,
          url: getEffectiveSiteUrl(s, networkMode),
          icon: s.icon,
          description: s.description,
          notes: s.notes,
          matchedFields: [],
        },
      });
    }

    if (favoriteIds && favoriteIds.size > 0) {
      for (const id of favoriteIds) {
        if (entries.length >= 10) break;
        const s = siteById.get(id);
        if (!s || s.id === undefined || seen.has(s.id)) continue;
        seen.add(s.id);
        entries.push({
          kind: 'favorite',
          result: {
            type: 'site',
            id: s.id,
            groupId: s.group_id,
            groupName: groupNameMap.get(s.group_id) || '未知分组',
            name: s.name,
            url: getEffectiveSiteUrl(s, networkMode),
            icon: s.icon,
            description: s.description,
            notes: s.notes,
            matchedFields: [],
          },
        });
      }
    }

    return entries;
  }, [mode, query, siteById, recentSiteIds, favoriteIds, groupNameMap, networkMode]);

  const results = useMemo<SearchResultItem[]>(() => {
    if (mode !== 'internal' || !query.trim()) return [];
    return searchInternal(query, groups, sites, 50).map((item) => {
      if (item.type !== 'site') return item;
      const matched = siteById.get(item.id);
      return matched ? { ...item, url: getEffectiveSiteUrl(matched, networkMode) } : item;
    });
  }, [mode, query, groups, sites, siteById, networkMode]);

  const trimmedQuery = query.trim();
  const isFallbackExternal = mode === 'internal' && Boolean(trimmedQuery) && results.length === 0;
  const activeListLength = trimmedQuery
    ? isFallbackExternal
      ? 1
      : results.length
    : quickEntries.length;

  useEffect(() => {
    setSelectedIndex(activeListLength > 0 ? 0 : -1);
  }, [activeListLength, trimmedQuery, mode]);

  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const handleResultClick = useCallback(
    (result: SearchResultItem) => {
      onClose();
      if (result.type === 'site' && result.url) {
        recordRecentSite(result.id);
        onSiteVisit?.(result.id);
        window.open(result.url, '_blank', 'noopener,noreferrer');
      }
      onInternalResultClick?.(result);
    },
    [onClose, onInternalResultClick, onSiteVisit]
  );

  const handleExternalSearch = useCallback(() => {
    const trimmed = query.trim();
    if (!trimmed) return;
    const url = isUrl(trimmed) ? normalizeUrl(trimmed) : buildSearchUrl(selectedEngine, trimmed);
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  }, [query, selectedEngine, onClose]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mode === 'internal') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (activeListLength > 0) {
          setSelectedIndex((prev) => (prev < activeListLength - 1 ? prev + 1 : 0));
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (activeListLength > 0) {
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : activeListLength - 1));
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (isFallbackExternal) {
          handleExternalSearch();
          return;
        }
        if (!trimmedQuery) {
          const entry =
            selectedIndex >= 0 && selectedIndex < quickEntries.length
              ? quickEntries[selectedIndex]
              : quickEntries[0];
          if (entry) handleResultClick(entry.result);
          return;
        }
        const target =
          selectedIndex >= 0 && selectedIndex < results.length
            ? results[selectedIndex]
            : results[0];
        if (target) handleResultClick(target);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleExternalSearch();
    }
  };

  const handleEngineSelect = (engine: SearchEngine) => {
    setSelectedEngine(engine);
    setEngineAnchor(null);
    try {
      localStorage.setItem('selectedSearchEngine', engine.key);
    } catch {
      // 忽略存储不可用
    }
    focusInputSafely();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth='sm'
      fullWidth
      disableRestoreFocus
      transitionDuration={{ enter: 140, exit: 90 }}
      slotProps={{
        backdrop: {
          sx: {
            bgcolor: 'rgba(0, 0, 0, 0.44)',
            backdropFilter: 'blur(6px)',
          },
        },
        transition: {
          onEntered: focusInputSafely,
          onExited: () => {
            setQuery('');
            setSelectedIndex(0);
          },
        },
        paper: {
          sx: {
            overflow: 'hidden',
            borderRadius: 'var(--radius-xl)',
            border: '1px solid var(--color-border-strong)',
          },
        },
      }}
      sx={{
        '& .MuiDialog-container': {
          alignItems: 'flex-start',
          pt: { xs: 4, sm: 10 },
        },
      }}
    >
      {/* 顶部搜索输入栏 */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          px: 2,
          py: 1.5,
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <SearchIcon sx={{ color: 'var(--text-tertiary)', fontSize: 20, flexShrink: 0 }} />

        {mode === 'external' && (
          <>
            <Tooltip title={`搜索引擎：${selectedEngine.name}`}>
              <IconButton
                size='small'
                onClick={(e) => setEngineAnchor(e.currentTarget)}
                sx={{ p: 0.5, borderRadius: 'var(--radius-sm)' }}
              >
                {selectedEngine.icon ? (
                  <Avatar
                    src={selectedEngine.icon}
                    alt={selectedEngine.name}
                    sx={{ width: 20, height: 20 }}
                  />
                ) : (
                  <TravelExploreIcon fontSize='small' />
                )}
                <ExpandMoreIcon sx={{ fontSize: 16, color: 'var(--text-tertiary)' }} />
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={engineAnchor}
              open={Boolean(engineAnchor)}
              onClose={() => setEngineAnchor(null)}
            >
              {SEARCH_ENGINES.map((engine) => (
                <MenuItem
                  key={engine.key}
                  selected={engine.key === selectedEngine.key}
                  onClick={() => handleEngineSelect(engine)}
                >
                  <ListItemIcon>
                    {engine.icon ? (
                      <Avatar src={engine.icon} alt={engine.name} sx={{ width: 20, height: 20 }} />
                    ) : (
                      <TravelExploreIcon fontSize='small' />
                    )}
                  </ListItemIcon>
                  <ListItemText>{engine.name}</ListItemText>
                  {engine.key === selectedEngine.key && (
                    <CheckIcon fontSize='small' color='primary' sx={{ ml: 1 }} />
                  )}
                </MenuItem>
              ))}
            </Menu>
          </>
        )}

        <InputBase
          inputRef={inputRef}
          fullWidth
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            mode === 'internal'
              ? '搜索站点、分组（支持空格多关键词）...'
              : `使用 ${selectedEngine.name} 搜索，或直接输入网址...`
          }
          inputProps={{
            'aria-label': mode === 'internal' ? '站内搜索' : '站外搜索',
            autoComplete: 'off',
          }}
          sx={{
            fontSize: '15px',
            color: 'var(--text-primary)',
          }}
        />

        {query && (
          <IconButton size='small' onClick={() => setQuery('')} aria-label='清空输入'>
            <CloseIcon sx={{ fontSize: 18 }} />
          </IconButton>
        )}

        <ToggleButtonGroup
          value={mode}
          exclusive
          size='small'
          onChange={(_e, next: SearchMode | null) => {
            if (next) {
              setMode(next);
              focusInputSafely();
            }
          }}
          sx={{ flexShrink: 0 }}
        >
          <ToggleButton value='internal' aria-label='站内搜索' sx={{ px: 1, py: 0.5 }}>
            <Tooltip title='站内搜索'>
              <HomeWorkIcon sx={{ fontSize: 17 }} />
            </Tooltip>
          </ToggleButton>
          <ToggleButton value='external' aria-label='站外搜索' sx={{ px: 1, py: 0.5 }}>
            <Tooltip title='站外搜索引擎'>
              <TravelExploreIcon sx={{ fontSize: 17 }} />
            </Tooltip>
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>

      {/* 结果列表区：固定最小高度减少输入过程中的垂直跳动 */}
      <Box sx={{ minHeight: 180, maxHeight: '56vh', overflowY: 'auto' }}>
        {mode === 'external' ? (
          <Box
            sx={{
              p: 3,
              minHeight: 180,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              color: 'var(--text-secondary)',
            }}
          >
            <Typography variant='body2'>
              {trimmedQuery
                ? isUrl(trimmedQuery)
                  ? `按 Enter 直接访问 ${normalizeUrl(trimmedQuery)}`
                  : `按 Enter 使用 ${selectedEngine.name} 搜索「${trimmedQuery}」`
                : `输入关键词按 Enter 通过 ${selectedEngine.name} 搜索，或输入网址直接打开`}
            </Typography>
          </Box>
        ) : !trimmedQuery ? (
          quickEntries.length > 0 ? (
            <List dense sx={{ py: 0.75 }}>
              <Typography
                variant='caption'
                sx={{
                  px: 2,
                  py: 0.5,
                  display: 'block',
                  color: 'var(--text-tertiary)',
                  fontWeight: 600,
                }}
              >
                快速直达（最近访问 &amp; 收藏）
              </Typography>
              {quickEntries.map((entry, index) => {
                const isSelected = index === selectedIndex;
                return (
                  <ListItemButton
                    key={`quick-${entry.kind}-${entry.result.id}`}
                    ref={isSelected ? activeItemRef : undefined}
                    selected={isSelected}
                    onClick={() => handleResultClick(entry.result)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    sx={{
                      mx: 1,
                      my: 0.25,
                      borderRadius: 'var(--radius-md)',
                      '&.Mui-selected': {
                        bgcolor: 'var(--color-accent-dim)',
                        '&:hover': { bgcolor: 'var(--color-accent-dim)' },
                      },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 34 }}>
                      {entry.kind === 'recent' ? (
                        <HistoryIcon sx={{ fontSize: 17, color: 'var(--text-tertiary)' }} />
                      ) : (
                        <StarIcon sx={{ fontSize: 17, color: 'var(--color-warning)' }} />
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                          <Typography
                            variant='body2'
                            noWrap
                            sx={{ fontWeight: 600, color: 'var(--text-primary)' }}
                          >
                            {entry.result.name}
                          </Typography>
                          <Chip
                            label={entry.result.groupName}
                            size='small'
                            sx={{
                              height: 18,
                              fontSize: '11px',
                              bgcolor: 'var(--color-card)',
                              color: 'var(--text-secondary)',
                              flexShrink: 0,
                            }}
                          />
                        </Box>
                      }
                      secondary={
                        entry.result.url && (
                          <Typography
                            variant='caption'
                            noWrap
                            display='block'
                            sx={{ color: 'var(--text-tertiary)' }}
                          >
                            {entry.result.url}
                          </Typography>
                        )
                      }
                    />
                  </ListItemButton>
                );
              })}
            </List>
          ) : (
            <Box
              sx={{
                minHeight: 180,
                px: 2.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-tertiary)',
                textAlign: 'center',
              }}
            >
              <Typography variant='body2'>
                支持按站点名、URL、描述、备注或分组名多词搜索（共 {sites.length} 个站点、
                {groups.length} 个分组）
              </Typography>
            </Box>
          )
        ) : isFallbackExternal ? (
          <List dense sx={{ py: 1 }}>
            <Typography
              variant='caption'
              sx={{ px: 2, py: 0.5, display: 'block', color: 'var(--text-tertiary)' }}
            >
              站内未找到「{trimmedQuery}」，按 Enter 直接站外搜索：
            </Typography>
            <ListItemButton
              selected={selectedIndex === 0}
              onClick={handleExternalSearch}
              sx={{
                mx: 1,
                my: 0.5,
                borderRadius: 'var(--radius-md)',
                '&.Mui-selected': {
                  bgcolor: 'var(--color-accent-dim)',
                  '&:hover': { bgcolor: 'var(--color-accent-dim)' },
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <Box
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: '7px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: 'var(--color-accent)',
                    color: 'var(--text-on-accent)',
                  }}
                >
                  <TravelExploreIcon sx={{ fontSize: 16 }} />
                </Box>
              </ListItemIcon>
              <ListItemText
                primary={
                  <Typography
                    variant='body2'
                    sx={{ fontWeight: 600, color: 'var(--text-primary)' }}
                  >
                    {isUrl(trimmedQuery)
                      ? `直接访问 ${normalizeUrl(trimmedQuery)}`
                      : `使用 ${selectedEngine.name} 搜索「${trimmedQuery}」`}
                  </Typography>
                }
                secondary={
                  <Typography variant='caption' sx={{ color: 'var(--text-tertiary)' }}>
                    新标签页打开 · 也可切换右侧地球图标更换搜索引擎
                  </Typography>
                }
              />
              <OpenInNewIcon sx={{ fontSize: 16, color: 'var(--text-tertiary)' }} />
            </ListItemButton>
          </List>
        ) : (
          <List dense sx={{ py: 0.5 }}>
            {results.map((result, index) => {
              const isSelected = index === selectedIndex;
              return (
                <ListItemButton
                  key={`${result.type}-${result.id}`}
                  ref={isSelected ? activeItemRef : undefined}
                  selected={isSelected}
                  onClick={() => handleResultClick(result)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  sx={{
                    mx: 1,
                    my: 0.25,
                    borderRadius: 'var(--radius-md)',
                    '&.Mui-selected': {
                      bgcolor: 'var(--color-accent-dim)',
                      '&:hover': { bgcolor: 'var(--color-accent-dim)' },
                    },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 40 }}>
                    <ResultBadge
                      type={result.type}
                      name={result.name}
                      url={result.url}
                      icon={result.icon}
                      isSelected={isSelected}
                    />
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                        <Typography
                          variant='body2'
                          noWrap
                          sx={{ fontWeight: 600, color: 'var(--text-primary)' }}
                        >
                          {highlightText(result.name, query)}
                        </Typography>
                        <Chip
                          label={result.type === 'site' ? result.groupName || '站点' : '分组'}
                          size='small'
                          sx={{
                            height: 18,
                            fontSize: '11px',
                            bgcolor: 'var(--color-card)',
                            color: 'var(--text-secondary)',
                            flexShrink: 0,
                          }}
                        />
                      </Box>
                    }
                    secondary={
                      <Box sx={{ mt: 0.25 }}>
                        {result.url && (
                          <Typography
                            variant='caption'
                            noWrap
                            display='block'
                            sx={{ color: 'var(--text-tertiary)' }}
                          >
                            {highlightText(result.url, query)}
                          </Typography>
                        )}
                        {result.description && (
                          <Typography
                            variant='caption'
                            noWrap
                            display='block'
                            sx={{ color: 'var(--text-secondary)' }}
                          >
                            {highlightText(result.description, query)}
                          </Typography>
                        )}
                        {result.notes && (
                          <Typography
                            variant='caption'
                            noWrap
                            display='block'
                            sx={{ color: 'var(--text-tertiary)' }}
                          >
                            备注：{highlightText(result.notes, query)}
                          </Typography>
                        )}
                      </Box>
                    }
                  />
                  {isSelected && (
                    <Box
                      component='kbd'
                      sx={{
                        ml: 1,
                        px: 0.75,
                        py: 0.2,
                        fontSize: '11px',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        borderRadius: '5px',
                        bgcolor: 'var(--color-card)',
                        border: '1px solid var(--color-border-strong)',
                        color: 'var(--text-secondary)',
                        flexShrink: 0,
                      }}
                    >
                      ↵
                    </Box>
                  )}
                </ListItemButton>
              );
            })}
          </List>
        )}
      </Box>

      {/* 底部快捷键提示栏 */}
      <Divider sx={{ borderColor: 'var(--color-border)' }} />
      <Box
        sx={{
          px: 2,
          py: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          bgcolor: 'var(--color-surface)',
          color: 'var(--text-tertiary)',
          fontSize: '11px',
        }}
      >
        <span>↑↓ 选择 · Enter 打开 · Esc 关闭</span>
        {mode === 'internal' && trimmedQuery && <span>共 {results.length} 条结果</span>}
      </Box>
    </Dialog>
  );
}
