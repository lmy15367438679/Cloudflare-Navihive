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
import SearchOffIcon from '@mui/icons-material/SearchOff';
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

interface SearchDialogProps {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  sites: Site[];
  onInternalResultClick?: (result: SearchResultItem) => void;
}

type SearchMode = 'internal' | 'external';

function highlightText(text: string, query: string): React.ReactNode {
  if (!text || !query.trim()) return text;
  const trimmed = query.trim();
  const idx = text.toLowerCase().indexOf(trimmed.toLowerCase());
  if (idx === -1) return text;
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
        {text.slice(idx, idx + trimmed.length)}
      </Box>
      {text.slice(idx + trimmed.length)}
    </>
  );
}

export default function SearchDialog({
  open,
  onClose,
  groups,
  sites,
  onInternalResultClick,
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

  // 打开时自动聚焦输入框；关闭时清空关键词
  useEffect(() => {
    if (open) {
      const raf = requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setQuery('');
      setSelectedIndex(0);
      setEngineAnchor(null);
    }
    return undefined;
  }, [open]);

  const results = useMemo<SearchResultItem[]>(() => {
    if (mode !== 'internal' || !query.trim()) return [];
    return searchInternal(query, groups, sites, 50);
  }, [mode, query, groups, sites]);

  // 结果变化时重置选中项到首条
  useEffect(() => {
    setSelectedIndex(results.length > 0 ? 0 : -1);
  }, [results]);

  // 键盘导航时确保选中项始终滚入可视区域
  useEffect(() => {
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const handleResultClick = useCallback(
    (result: SearchResultItem) => {
      onClose();
      if (result.type === 'site' && result.url) {
        window.open(result.url, '_blank', 'noopener,noreferrer');
      }
      onInternalResultClick?.(result);
    },
    [onClose, onInternalResultClick]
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
        if (results.length > 0) {
          setSelectedIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (results.length > 0) {
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const target =
          selectedIndex >= 0 && selectedIndex < results.length
            ? results[selectedIndex]
            : results[0];
        if (target) {
          handleResultClick(target);
        }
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
    inputRef.current?.focus();
  };

  if (!open) return null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth='sm'
      fullWidth
      sx={{
        '& .MuiDialog-container': {
          alignItems: 'flex-start',
          pt: { xs: 4, sm: 10 },
        },
      }}
      slotProps={{
        paper: {
          sx: {
            overflow: 'hidden',
            borderRadius: 'var(--radius-xl)',
          },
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
              ? '搜索站点名称、链接、描述或备注...'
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
              inputRef.current?.focus();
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

      {/* 结果列表区 */}
      <Box sx={{ maxHeight: '60vh', overflowY: 'auto' }}>
        {mode === 'external' ? (
          <Box sx={{ p: 3, textAlign: 'center', color: 'var(--text-secondary)' }}>
            <Typography variant='body2'>
              {query.trim()
                ? isUrl(query.trim())
                  ? `按 Enter 直接访问 ${normalizeUrl(query.trim())}`
                  : `按 Enter 使用 ${selectedEngine.name} 搜索「${query.trim()}」`
                : `输入关键词按 Enter 通过 ${selectedEngine.name} 搜索，或输入网址直接打开`}
            </Typography>
          </Box>
        ) : !query.trim() ? (
          <Box sx={{ px: 2.5, py: 3, color: 'var(--text-tertiary)', textAlign: 'center' }}>
            <Typography variant='body2'>
              支持按站点名、URL、描述、备注或分组名快速定位（共 {sites.length} 个站点、
              {groups.length} 个分组）
            </Typography>
          </Box>
        ) : results.length === 0 ? (
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              py: 5,
              px: 3,
              textAlign: 'center',
            }}
          >
            <SearchOffIcon sx={{ fontSize: 40, color: 'var(--text-tertiary)', mb: 1 }} />
            <Typography variant='body2' sx={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
              未找到「{query}」相关内容
            </Typography>
            <Typography variant='caption' sx={{ color: 'var(--text-tertiary)', mt: 0.5 }}>
              可切换到右侧地球图标使用 {selectedEngine.name} 站外搜索
            </Typography>
          </Box>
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
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    <Box
                      sx={{
                        width: 28,
                        height: 28,
                        borderRadius: '7px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        bgcolor: isSelected ? 'var(--color-accent)' : 'var(--color-card)',
                        color: isSelected ? 'var(--text-on-accent)' : 'var(--color-accent)',
                        border: '1px solid var(--color-border)',
                      }}
                    >
                      {result.type === 'site' ? (
                        <LanguageIcon sx={{ fontSize: 16 }} />
                      ) : (
                        <FolderIcon sx={{ fontSize: 16 }} />
                      )}
                    </Box>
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
        {mode === 'internal' && query.trim() && <span>共 {results.length} 条结果</span>}
      </Box>
    </Dialog>
  );
}
