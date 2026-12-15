import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';

import { NavigationClient } from './API/client';
import { MockNavigationClient } from './API/mock';
import { Site } from './API/http';
import { GroupWithSites } from './types';
import GroupCard from './components/GroupCard';
import SiteCard from './components/SiteCard';
import VirtualizedGroupList, {
  VirtualizedGroupListHandle,
} from './components/VirtualizedGroupList';
import LoginForm from './components/LoginForm';
import LoadingSkeleton from './components/LoadingSkeleton';
import EmptyState from './components/EmptyState';
import SearchDialog from './components/SearchDialog';
import AddGroupDialog from './components/AddGroupDialog';
import AddSiteDialog from './components/AddSiteDialog';
import ImportDataDialog from './components/ImportDataDialog';
import ShortcutsDialog from './components/ShortcutsDialog';
import SiteSettingsModal from './components/SiteSettingsModal';
import { sanitizeCSS, isSecureUrl, extractDomain } from './utils/url';
import { SearchResultItem } from './utils/search';
import { useAuth, type BootstrapPayload } from './hooks/useAuth';
import { useData } from './hooks/useData';
import { useSearchShortcut } from './hooks/useSearchShortcut';
import { readLastScope, readSnapshot, writeSnapshot } from './utils/cache';
import { getRecentSiteIds } from './utils/recent';
import type { ThemePreference } from './components/ThemeToggle';
import AppLayout from './components/Layout/AppLayout';
import Sidebar from './components/Layout/Sidebar';
import TopBar from './components/Layout/TopBar';
import QuickAccessBar from './components/QuickAccessBar';
import './App.css';

// 按需懒加载低频管理弹窗与诊断浮层，减小首屏 JS 体积
const LinkChecker = lazy(() => import('./components/NewFeatures/LinkChecker'));
const BookmarkletGuide = lazy(() => import('./components/NewFeatures/BookmarkletGuide'));
const BookmarkletAddPanel = lazy(() => import('./components/NewFeatures/BookmarkletAddPanel'));
const BatchMoveDialog = lazy(() => import('./components/NewFeatures/BatchMoveDialog'));
const EnhancedSettings = lazy(() => import('./components/NewFeatures/EnhancedSettings'));
const PerformanceMonitor = lazy(() => import('./components/PerformanceMonitor'));
const DebugLog = lazy(() => import('./components/NewFeatures/DebugLog'));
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
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
// Material UI 导入
import { createAppTheme } from './theme/theme';
import { getThemePreset } from './theme/tokens';
import {
  Container,
  Typography,
  Box,
  Button,
  CircularProgress,
  Alert,
  Stack,
  ThemeProvider,
  CssBaseline,
  IconButton,
  Snackbar,
  ToggleButtonGroup,
  ToggleButton,
  Tooltip,
} from '@mui/material';
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewListIcon from '@mui/icons-material/ViewList';
import AppsIcon from '@mui/icons-material/Apps';
import KeyboardIcon from '@mui/icons-material/Keyboard';
import SearchIcon from '@mui/icons-material/Search';

// 根据环境选择使用真实API还是模拟API
const isDevEnvironment = import.meta.env.DEV;
const useRealApi = import.meta.env.VITE_USE_REAL_API === 'true';

const api =
  isDevEnvironment && !useRealApi
    ? new MockNavigationClient()
    : new NavigationClient(isDevEnvironment ? 'http://localhost:8788/api' : '/api');

// 排序模式枚举
enum SortMode {
  None,
  SiteSort,
}

// 默认配置
const DEFAULT_CONFIGS = {
  'site.title': '导航站',
  'site.name': '导航站',
  'site.customCss': '',
  'site.backgroundImage': '',
  'site.backgroundOpacity': '0.15',
  'site.iconApi': 'https://www.faviconextractor.com/favicon/{domain}?larger=true',
  'site.searchBoxEnabled': 'true',
  'site.searchBoxGuestEnabled': 'true',
  // 内置毛玻璃拟态（半透明卡片 + 模糊 + 深色白字），默认开启；可在 个性化设置→动态效果 中关闭
  'site.glassEffect': 'false',
  // 背景特效：粒子 / 背景虚化（动态效果 → 背景特效）
  'site.particlesEnabled': 'false',
  'site.backgroundBlur': 'false',
  // 动效：卡片悬浮 / 平滑滚动 / 减少动画（动态效果）
  'site.cardAnimation': 'false',
  'site.smoothScroll': 'false',
  'site.reduceMotion': 'false',
  // 性能优化：紧凑模式 / 图标懒加载 / 图标本地缓存
  'site.compactMode': 'false',
  'site.lazyLoadImages': 'false',
  'site.imageCache': 'false',
  // 外观增强：主题色板 / 隐藏顶部欢迎区 / 首页快捷直达栏
  'site.themePreset': 'terracotta',
  'site.hideHero': 'false',
  'site.showQuickAccess': 'true',
};

function readInitialSwrSnapshot() {
  const scope = readLastScope();
  return scope ? readSnapshot(scope) : null;
}

function App() {
  const [initialSnapshot] = useState(() => readInitialSwrSnapshot());

  // ========== 主题（三态：跟随系统 / 浅色 / 深色） ==========
  const [themePreference, setThemePreference] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
    } catch {
      // 忽略存储不可用
    }
    return 'system';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const darkMode = themePreference === 'system' ? systemPrefersDark : themePreference === 'dark';

  const toggleTheme = useCallback(() => {
    setThemePreference((prev) => {
      const next: ThemePreference =
        prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system';
      try {
        localStorage.setItem('theme', next);
      } catch {
        // 忽略隐私模式存储限制
      }
      return next;
    });
  }, []);

  // ========== 最近访问记录（供 ⌘K 空态快速直达） ==========
  const [recentSiteIds, setRecentSiteIds] = useState<number[]>(() => getRecentSiteIds());

  const handleSiteVisit = useCallback((siteId: number) => {
    setRecentSiteIds((prev) => [siteId, ...prev.filter((id) => id !== siteId)].slice(0, 8));
  }, []);

  // ========== 本地 + 云端同步收藏（置顶） ==========
  // 未登录/访客仅存本机 localStorage；管理员登录后同步至 D1 configs['user.favoriteSiteIds']。
  const CLOUD_FAVORITES_KEY = 'user.favoriteSiteIds';
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(() => {
    try {
      const raw = localStorage.getItem('favoriteSites');
      return raw ? new Set<number>(JSON.parse(raw)) : new Set<number>();
    } catch {
      return new Set<number>();
    }
  });
  const favoriteIdsRef = useRef(favoriteIds);
  favoriteIdsRef.current = favoriteIds;
  const cloudFavUploadedOnceRef = useRef(false);

  // ========== 内外网双链接访问模式（默认公网，切换持久存 localStorage） ==========
  const [networkMode, setNetworkMode] = useState<'external' | 'internal'>(() => {
    try {
      return localStorage.getItem('navihive_network_mode') === 'internal' ? 'internal' : 'external';
    } catch {
      return 'external';
    }
  });
  const toggleNetworkMode = useCallback(() => {
    setNetworkMode((prev) => {
      const next = prev === 'external' ? 'internal' : 'external';
      try {
        localStorage.setItem('navihive_network_mode', next);
      } catch {
        // 忽略存储不可用
      }
      return next;
    });
  }, []);

  // ========== 开发者选项（本地诊断工具） ==========
  // 存 localStorage（仅当前浏览器生效），不落 D1 全局配置。
  // fps 默认值：开发环境开、生产关，可在 个性化设置 → 开发者 中随时切换。
  const DEV_OPTIONS_KEY = 'navihive_dev_options';
  const [devOptions, setDevOptions] = useState(() => {
    try {
      const raw = localStorage.getItem(DEV_OPTIONS_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      return {
        fps: typeof parsed.fps === 'boolean' ? parsed.fps : import.meta.env.DEV,
        log: parsed.log === true,
      };
    } catch {
      return { fps: import.meta.env.DEV, log: false };
    }
  });

  const handleDevOptionChange = useCallback((key: 'fps' | 'log', value: boolean) => {
    setDevOptions((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(DEV_OPTIONS_KEY, JSON.stringify(next));
      } catch {
        // 存储不可用时静默降级
      }
      return next;
    });
  }, []);

  // ========== 本地布局密度（标准网格 / 紧凑列表 / 极简图标墙） ==========
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list' | 'icons'>(() => {
    try {
      const saved = localStorage.getItem('navihive_layout_mode');
      if (saved === 'list' || saved === 'icons' || saved === 'grid') return saved;
    } catch {
      // 忽略存储不可用
    }
    return 'grid';
  });

  useEffect(() => {
    const html = document.documentElement;
    if (layoutMode === 'grid') {
      html.removeAttribute('data-layout');
    } else {
      html.setAttribute('data-layout', layoutMode);
    }
  }, [layoutMode]);

  const handleLayoutChange = useCallback(
    (_e: React.MouseEvent<HTMLElement>, next: 'grid' | 'list' | 'icons' | null) => {
      if (!next) return;
      setLayoutMode(next);
      try {
        localStorage.setItem('navihive_layout_mode', next);
      } catch {
        // 忽略存储不可用
      }
    },
    []
  );

  // ========== 全局搜索 Command Palette 与快捷键面板 ==========
  const [openSearch, setOpenSearch] = useState(false);
  const [openShortcuts, setOpenShortcuts] = useState(false);

  // ========== 错误提示与轻提示 ==========
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [importResultOpen, setImportResultOpen] = useState(false);
  const [importResultMessage, setImportResultMessage] = useState('');
  const [toastMessage, setToastMessage] = useState('');
  const [toastOpen, setToastOpen] = useState(false);

  const handleError = useCallback((errorMessage: string) => {
    setSnackbarMessage(errorMessage);
    setSnackbarOpen(true);
    console.error(errorMessage);
  }, []);

  const handleCopyUrl = useCallback((_value: string, label?: string) => {
    setToastMessage(label || '已复制站点链接');
    setToastOpen(true);
  }, []);

  const handleCloseSnackbar = () => setSnackbarOpen(false);

  // ========== 数据层（带 SWR 快照首帧直出 + 乐观更新与撤销） ==========
  const {
    groups,
    setGroups,
    hydrateGroups,
    loading,
    pendingUndo,
    dismissUndo,
    fetchData,
    handleSiteUpdate,
    handleSiteDelete,
    handleMoveGroup,
    handleGroupUpdate,
    handleGroupDelete,
    handleCreateGroup,
    handleCreateSite,
    handleExportData,
    handleImportData,
    handleImportPayload,
  } = useData({
    api,
    onError: handleError,
    initialGroups: initialSnapshot?.groups ?? null,
  });

  // ========== 配置（支持设置弹窗实时预览） ==========
  const [configs, setConfigs] = useState<Record<string, string>>(() =>
    initialSnapshot?.configs ? { ...DEFAULT_CONFIGS, ...initialSnapshot.configs } : DEFAULT_CONFIGS
  );
  const [previewConfigs, setPreviewConfigs] = useState<Record<string, string> | null>(null);
  const effectiveConfigs = previewConfigs ?? configs;
  const activeThemePreset = effectiveConfigs['site.themePreset'] || 'terracotta';
  const theme = useMemo(
    () => createAppTheme(darkMode, activeThemePreset),
    [darkMode, activeThemePreset]
  );

  const fetchConfigs = useCallback(async () => {
    try {
      const configsData = await api.getConfigs();
      setConfigs({ ...DEFAULT_CONFIGS, ...configsData });
    } catch {
      // 使用默认配置
    }
  }, []);

  const handleBootstrapData = useCallback(
    ({ groups: bootGroups, configs: bootConfigs, scope }: BootstrapPayload) => {
      if (bootGroups) {
        hydrateGroups(bootGroups);
      }
      const mergedConfigs = bootConfigs ? { ...DEFAULT_CONFIGS, ...bootConfigs } : null;
      if (mergedConfigs) {
        setConfigs(mergedConfigs);
      }
      if (bootGroups && mergedConfigs) {
        writeSnapshot(scope, bootGroups, mergedConfigs);
      }
    },
    [hydrateGroups]
  );

  // ========== 认证层 ==========
  const {
    isAuthChecking,
    isAuthRequired,
    isAuthenticated,
    guestAvailable,
    isGuestMode,
    loginError,
    loginLoading,
    checkAuthStatus,
    handleLogin,
    handleGuestLogin,
    handleLogout,
  } = useAuth({
    api,
    onBootstrapData: handleBootstrapData,
    onLoginSuccess: async () => {
      await Promise.all([fetchData({ silent: true }), fetchConfigs()]);
    },
    onLogout: async () => {
      await Promise.all([fetchData({ silent: true }), fetchConfigs()]);
    },
  });

  // 数据或配置更新时同步刷新本地 SWR 快照（仅在已进入内容页后写入）
  useEffect(() => {
    if (isAuthChecking || (isAuthRequired && !isAuthenticated)) return;
    if (groups.length === 0 && loading) return;
    const scope = isAuthenticated ? 'admin' : 'guest';
    writeSnapshot(scope, groups, configs);
  }, [groups, configs, isAuthChecking, isAuthRequired, isAuthenticated, loading]);

  // 管理员收藏云端双向同步：云端 configs['user.favoriteSiteIds'] 优先；首次无云端数据时上传本地收藏
  useEffect(() => {
    if (!isAuthenticated || isAuthChecking) return;
    const rawCloud = configs[CLOUD_FAVORITES_KEY];
    if (typeof rawCloud === 'string') {
      try {
        const parsed = JSON.parse(rawCloud);
        if (Array.isArray(parsed)) {
          const validIds = parsed.filter(
            (id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0
          );
          const nextSet = new Set<number>(validIds);
          const nextKey = [...nextSet].sort((a, b) => a - b).join(',');
          const currKey = [...favoriteIdsRef.current].sort((a, b) => a - b).join(',');
          if (nextKey !== currKey) {
            favoriteIdsRef.current = nextSet;
            setFavoriteIds(nextSet);
            try {
              localStorage.setItem('favoriteSites', JSON.stringify([...nextSet]));
            } catch {
              // 忽略存储不可用
            }
          }
          cloudFavUploadedOnceRef.current = true;
        }
      } catch {
        // 云端收藏 JSON 异常时忽略
      }
      return;
    }

    if (!cloudFavUploadedOnceRef.current && favoriteIdsRef.current.size > 0) {
      cloudFavUploadedOnceRef.current = true;
      const serialized = JSON.stringify([...favoriteIdsRef.current]);
      setConfigs((prev) => ({ ...prev, [CLOUD_FAVORITES_KEY]: serialized }));
      void api.setConfig(CLOUD_FAVORITES_KEY, serialized).catch(() => {});
    }
  }, [isAuthenticated, isAuthChecking, configs]);

  const toggleFavorite = useCallback(
    (siteId: number) => {
      const next = new Set(favoriteIdsRef.current);
      if (next.has(siteId)) {
        next.delete(siteId);
      } else {
        next.add(siteId);
      }
      favoriteIdsRef.current = next;
      setFavoriteIds(next);
      const serialized = JSON.stringify([...next]);
      try {
        localStorage.setItem('favoriteSites', serialized);
      } catch {
        // 存储不可用时静默降级
      }
      if (isAuthenticated) {
        setConfigs((prev) => ({ ...prev, [CLOUD_FAVORITES_KEY]: serialized }));
        void api.setConfig(CLOUD_FAVORITES_KEY, serialized).catch(() => {});
      }
    },
    [isAuthenticated]
  );

  // ========== 排序与视图 ==========
  const [sortMode, setSortMode] = useState<SortMode>(SortMode.None);
  const [currentSortingGroupId, setCurrentSortingGroupId] = useState<number | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [isFavoritesView, setIsFavoritesView] = useState(false);

  // 桌面端侧栏折叠态（默认展开，持久存 localStorage）
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('navihive_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('navihive_sidebar_collapsed', String(next));
      } catch {
        // 忽略存储不可用
      }
      return next;
    });
  }, []);

  // 全局「浏览 / 布局管理」模式开关：默认保持纯净浏览视图，开启后才展示分组拖拽与管理按钮
  const [isEditWorkspace, setIsEditWorkspace] = useState(false);
  const toggleEditWorkspace = useCallback(() => {
    setIsEditWorkspace((prev) => {
      const next = !prev;
      if (!next) {
        setSortMode(SortMode.None);
        setCurrentSortingGroupId(null);
      }
      return next;
    });
  }, []);

  // 选中分组的“自动展开”信号与全局一键全部折叠/展开信号
  const [expandSignal, setExpandSignal] = useState<{ id: number; n: number } | null>(null);
  const [allCollapsed, setAllCollapsed] = useState(false);
  const [collapseAllSignal, setCollapseAllSignal] = useState<{
    collapsed: boolean;
    n: number;
  } | null>(null);

  const handleToggleCollapseAll = useCallback(() => {
    setAllCollapsed((prev) => {
      const next = !prev;
      setCollapseAllSignal({ collapsed: next, n: Date.now() });
      return next;
    });
  }, []);

  // 回到顶部悬浮按钮显隐（被动滚动监听，零主线程阻塞）
  const [showBackToTop, setShowBackToTop] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 420);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // 虚拟化分组列表的滚动句柄：全部视图下侧栏/搜索跳转需按 index 滚动
  //（目标分组元素可能尚未挂载，getElementById + scrollIntoView 会失效）
  const virtualGroupListRef = useRef<VirtualizedGroupListHandle>(null);

  // 滚到某个分组：虚拟化列表挂载时用 scrollToIndex，否则回退到元素级 scrollIntoView。
  const scrollToGroup = useCallback((groupId: number) => {
    if (virtualGroupListRef.current) {
      virtualGroupListRef.current.scrollToGroup(groupId);
      return;
    }
    const el = document.getElementById(`group-${groupId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSidebarGroupClick = useCallback(
    (groupId: number) => {
      setIsFavoritesView(false);
      setActiveGroupId(groupId);
      setExpandSignal({ id: groupId, n: Date.now() });
      scrollToGroup(groupId);
    },
    [scrollToGroup]
  );

  const handleShowAllGroups = useCallback(() => {
    setIsFavoritesView(false);
    setActiveGroupId(null);
    setExpandSignal(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleShowFavorites = useCallback(() => {
    setIsFavoritesView(true);
    setActiveGroupId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSearchResultClick = useCallback(
    (result: SearchResultItem) => {
      setIsFavoritesView(false);
      if (result.type === 'group') {
        setActiveGroupId(result.id);
        setExpandSignal({ id: result.id, n: Date.now() });
        scrollToGroup(result.id);
      } else if (result.type === 'site' && result.groupId) {
        setActiveGroupId(result.groupId);
        setExpandSignal({ id: result.groupId, n: Date.now() });
        scrollToGroup(result.groupId);
      }
    },
    [scrollToGroup]
  );

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 1, delay: 0 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 100, tolerance: 3 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const [isGroupOrderUpdating, setIsGroupOrderUpdating] = useState(false);
  const groupOrderUpdateLockRef = useRef(false);

  const handleSaveSiteOrder = useCallback(
    async (_groupId: number, sites: Site[]) => {
      try {
        const siteOrders = sites.map((site, index) => ({
          id: site.id as number,
          order_num: index,
        }));
        const result = await api.updateSiteOrder(siteOrders);
        if (result) {
          await fetchData({ silent: true });
        } else {
          throw new Error('站点排序更新失败');
        }
        setSortMode(SortMode.None);
        setCurrentSortingGroupId(null);
      } catch (error) {
        handleError('更新站点排序失败: ' + (error as Error).message);
      }
    },
    [handleError, fetchData]
  );

  const startSiteSort = useCallback((groupId: number) => {
    setSortMode(SortMode.SiteSort);
    setCurrentSortingGroupId(groupId);
  }, []);

  const cancelSort = () => {
    setSortMode(SortMode.None);
    setCurrentSortingGroupId(null);
  };

  const handleGroupDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id || groupOrderUpdateLockRef.current) return;

      const oldIndex = groups.findIndex((group) => `group-${group.id}` === active.id);
      const newIndex = groups.findIndex((group) => `group-${group.id}` === over.id);
      if (oldIndex < 0 || newIndex < 0) return;

      const previousGroups = groups;
      const reorderedGroups = arrayMove(groups, oldIndex, newIndex).map((group, index) => ({
        ...group,
        order_num: index,
      }));
      groupOrderUpdateLockRef.current = true;
      setIsGroupOrderUpdating(true);
      setGroups(reorderedGroups);

      try {
        const result = await api.updateGroupOrder(
          reorderedGroups.map((group, index) => ({ id: group.id as number, order_num: index }))
        );
        if (!result) throw new Error('分组排序更新失败');
      } catch (error) {
        setGroups(previousGroups);
        await fetchData({ silent: true });
        handleError('更新分组排序失败: ' + (error as Error).message);
      } finally {
        groupOrderUpdateLockRef.current = false;
        setIsGroupOrderUpdating(false);
      }
    },
    [fetchData, groups, handleError, setGroups]
  );

  // 搜索框总开关 + 访客开关（侧栏入口、TopBar 按钮、⌘K 快捷键统一复用）
  const showSearchBox =
    effectiveConfigs['site.searchBoxEnabled'] !== 'false' &&
    (isAuthenticated || effectiveConfigs['site.searchBoxGuestEnabled'] !== 'false');

  const handleOpenSearch = useCallback(() => {
    if (showSearchBox) {
      setOpenSearch(true);
    }
  }, [showSearchBox]);

  useSearchShortcut(handleOpenSearch);

  // 派生集合（useMemo 避免每次渲染重复 flatMap）
  const allSites = useMemo(() => groups.flatMap((g) => g.sites || []), [groups]);

  const hasAnyInternalUrl = useMemo(
    () => allSites.some((s) => Boolean(s.internal_url?.trim())),
    [allSites]
  );

  const handleDropSiteToGroup = useCallback(
    (siteId: number, targetGroupId: number) => {
      const sourceGroup = groups.find((g) => g.sites.some((s) => s.id === siteId));
      if (sourceGroup?.id === targetGroupId) return;
      const targetGroup = groups.find((g) => g.id === targetGroupId);
      void handleMoveGroup(siteId, targetGroupId);
      if (targetGroup) {
        setToastMessage(`已移动到「${targetGroup.name}」`);
        setToastOpen(true);
      }
    },
    [groups, handleMoveGroup]
  );

  const handleBatchDeleteSites = useCallback(
    async (siteIds: number[]) => {
      try {
        const res = await api.batchDeleteSites(siteIds);
        await fetchData({ silent: true });
        setToastMessage(`已删除 ${res.deleted ?? siteIds.length} 个站点`);
        setToastOpen(true);
      } catch (err) {
        handleError('批量删除失败: ' + (err as Error).message);
      }
    },
    [fetchData, handleError]
  );

  const handleBatchVisibilitySites = useCallback(
    async (siteIds: number[], isPublic: 0 | 1) => {
      try {
        const res = await api.batchUpdateSitesVisibility(siteIds, isPublic);
        await fetchData({ silent: true });
        setToastMessage(
          `已将 ${res.updated ?? siteIds.length} 个站点设为${isPublic === 1 ? '公开' : '私密'}`
        );
        setToastOpen(true);
      } catch (err) {
        handleError('批量更新可见性失败: ' + (err as Error).message);
      }
    },
    [fetchData, handleError]
  );

  const favoriteSites = useMemo(
    () => allSites.filter((s) => s.id !== undefined && favoriteIds.has(s.id)),
    [allSites, favoriteIds]
  );

  // 如果清空了全部收藏且当前处于收藏视图，自动切回全部站点
  useEffect(() => {
    if (isFavoritesView && favoriteSites.length === 0) {
      setIsFavoritesView(false);
    }
  }, [isFavoritesView, favoriteSites.length]);

  const currentViewLabel = useMemo(() => {
    if (isFavoritesView) return '我的收藏';
    if (activeGroupId === null) return '全部站点';
    return groups.find((g) => g.id === activeGroupId)?.name || '导航分组';
  }, [isFavoritesView, activeGroupId, groups]);

  // ========== 自动分组：按 URL 域名归入同名分组（使用 batchMoveSites 批量提交） ==========
  const handleAutoGroup = useCallback(async (): Promise<string> => {
    try {
      // 1. 汇总每个域名下的站点（记录当前 group_id 以便跳过已在目标组的站点）
      const domainToSites = new Map<string, Array<{ id: number; groupId: number }>>();
      for (const g of groups) {
        for (const s of g.sites ?? []) {
          if (!s.url || s.id === undefined) continue;
          const domain = extractDomain(s.url)
            ?.replace(/^www\./, '')
            .toLowerCase();
          if (!domain) continue;
          const list = domainToSites.get(domain);
          const item = { id: s.id, groupId: s.group_id };
          if (list) list.push(item);
          else domainToSites.set(domain, [item]);
        }
      }

      const groupNameToId = new Map(groups.map((g) => [g.name.toLowerCase(), g.id]));
      let created = 0;
      let moved = 0;

      // 2. 逐域名批量移动：复用同名分组，没有则新建，并用单次 batchMoveSites 替代逐条请求
      for (const [domain, items] of domainToSites) {
        let targetGroupId = groupNameToId.get(domain) ?? null;
        if (targetGroupId == null) {
          const newGroup = await api.createGroup({
            name: domain,
            order_num: groups.length + created,
            is_public: 1,
          });
          if (!newGroup.id) throw new Error('创建分组返回缺少 id');
          targetGroupId = newGroup.id;
          groupNameToId.set(domain, targetGroupId);
          created++;
        }

        const idsToMove = items.filter((item) => item.groupId !== targetGroupId).map((i) => i.id);
        if (idsToMove.length > 0) {
          await api.batchMoveSites(idsToMove, targetGroupId);
          moved += idsToMove.length;
        }
      }

      await fetchData({ silent: true });
      return `已按域名自动整理 ${moved} 个站点，新建 ${created} 个分组`;
    } catch (error) {
      throw new Error((error as Error).message || '自动分组失败');
    }
  }, [groups, fetchData]);

  // ========== 新增分组/站点/导入对话框（独立组件隔离表单输入重渲染） ==========
  const [openAddGroup, setOpenAddGroup] = useState(false);
  const [openAddSite, setOpenAddSite] = useState(false);
  const [addSiteTargetGroupId, setAddSiteTargetGroupId] = useState<number | null>(null);
  const [openImport, setOpenImport] = useState(false);

  const handleOpenAddGroup = useCallback(() => {
    setOpenAddGroup(true);
  }, []);

  const handleCloseAddGroup = useCallback(() => setOpenAddGroup(false), []);

  const handleOpenAddSite = useCallback((groupId: number) => {
    setAddSiteTargetGroupId(groupId);
    setOpenAddSite(true);
  }, []);

  const handleCloseAddSite = useCallback(() => setOpenAddSite(false), []);
  const handleOpenImport = useCallback(() => setOpenImport(true), []);
  const handleCloseImport = useCallback(() => setOpenImport(false), []);

  // 全局单键快捷键：t 切主题 / n 新增站点（管理员） / ? 打开快捷键速查表
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setOpenShortcuts((prev) => !prev);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        toggleTheme();
      } else if (e.key.toLowerCase() === 'e' && isAuthenticated) {
        e.preventDefault();
        toggleEditWorkspace();
      } else if (e.key.toLowerCase() === 'n' && isAuthenticated && groups.length > 0) {
        e.preventDefault();
        setAddSiteTargetGroupId(activeGroupId ?? groups[0]?.id ?? null);
        setOpenAddSite(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleTheme, toggleEditWorkspace, isAuthenticated, groups, activeGroupId]);

  const layoutViewMode: 'readonly' | 'edit' =
    isAuthenticated && isEditWorkspace ? 'edit' : 'readonly';

  // 渲染单个分组卡片：普通模式全量渲染与虚拟化列表（renderGroup）共用同一实现，
  // 保证两种路径下 GroupCard 收到的 props 完全一致。
  // 注意：必须定义在所有被依赖的 callback 之后（configs/handleSaveSiteOrder 等在下方声明）。
  const renderGroupCard = useCallback(
    (group: GroupWithSites) => (
      <GroupCard
        group={group}
        expandSignal={expandSignal}
        collapseAllSignal={collapseAllSignal}
        sortMode={sortMode === SortMode.None ? 'None' : 'SiteSort'}
        currentSortingGroupId={currentSortingGroupId}
        viewMode={layoutViewMode}
        canManage={isAuthenticated}
        onUpdate={handleSiteUpdate}
        onDelete={handleSiteDelete}
        onSaveSiteOrder={handleSaveSiteOrder}
        onStartSiteSort={startSiteSort}
        onAddSite={handleOpenAddSite}
        onUpdateGroup={handleGroupUpdate}
        onDeleteGroup={handleGroupDelete}
        configs={effectiveConfigs}
        groups={groups}
        onMoveGroup={handleMoveGroup}
        enableGroupDrag={
          layoutViewMode === 'edit' && activeGroupId === null && sortMode === SortMode.None
        }
        isGroupOrderUpdating={isGroupOrderUpdating}
        favoriteIds={favoriteIds}
        onToggleFavorite={toggleFavorite}
        onCopyUrl={handleCopyUrl}
        onSiteVisit={handleSiteVisit}
        networkMode={networkMode}
      />
    ),
    [
      expandSignal,
      collapseAllSignal,
      sortMode,
      currentSortingGroupId,
      layoutViewMode,
      isAuthenticated,
      handleSiteUpdate,
      handleSiteDelete,
      handleSaveSiteOrder,
      startSiteSort,
      handleOpenAddSite,
      handleGroupUpdate,
      handleGroupDelete,
      effectiveConfigs,
      groups,
      handleMoveGroup,
      activeGroupId,
      isGroupOrderUpdating,
      favoriteIds,
      toggleFavorite,
      handleCopyUrl,
      handleSiteVisit,
      networkMode,
    ]
  );

  // ========== 新增功能对话框状态 ==========
  const [openLinkChecker, setOpenLinkChecker] = useState(false);
  const [openBookmarklet, setOpenBookmarklet] = useState(false);
  const [openBatchMove, setOpenBatchMove] = useState(false);
  const [openEnhancedSettings, setOpenEnhancedSettings] = useState(false);
  const [editingSiteFromChecker, setEditingSiteFromChecker] = useState<Site | null>(null);

  // ========== 书签脚本弹窗模式 ==========
  const [bookmarkletData, setBookmarkletData] = useState<{
    title: string;
    url: string;
    icon: string;
    description: string;
  } | null>(null);

  // ========== useEffect ==========
  // checkAuthStatus 每次渲染都会变化（useAuth 内部依赖内联回调），用 ref 保持「仅挂载时执行一次」的语义
  const checkAuthStatusRef = useRef(checkAuthStatus);
  checkAuthStatusRef.current = checkAuthStatus;

  useEffect(() => {
    checkAuthStatusRef.current();

    const params = new URLSearchParams(window.location.search);
    if (params.get('add_bookmark') === 'true') {
      setBookmarkletData({
        title: params.get('title') || '',
        url: params.get('url') || '',
        icon: params.get('icon') || '',
        description: params.get('description') || '',
      });
    }

    setSortMode(SortMode.None);
    setCurrentSortingGroupId(null);
  }, []);

  const siteTitle = effectiveConfigs['site.title'] || '导航站';
  const customCss = effectiveConfigs['site.customCss'] || '';
  const cardAnimation = effectiveConfigs['site.cardAnimation'];
  const smoothScroll = effectiveConfigs['site.smoothScroll'];
  const reduceMotion = effectiveConfigs['site.reduceMotion'];
  const compactMode = effectiveConfigs['site.compactMode'];
  const glassEffect = effectiveConfigs['site.glassEffect'];
  const themePreset = effectiveConfigs['site.themePreset'] || 'terracotta';
  const hideHero = effectiveConfigs['site.hideHero'] === 'true';
  const activeBackgroundImage =
    effectiveConfigs['site.backgroundImage'] &&
    isSecureUrl(effectiveConfigs['site.backgroundImage'])
      ? effectiveConfigs['site.backgroundImage']
      : undefined;

  useEffect(() => {
    document.title = siteTitle;
  }, [siteTitle]);

  useEffect(() => {
    let styleElement = document.getElementById('custom-style');
    if (!styleElement) {
      styleElement = document.createElement('style');
      styleElement.id = 'custom-style';
      document.head.appendChild(styleElement);
    }
    styleElement.textContent = sanitizeCSS(customCss);
    return () => {
      const el = document.getElementById('custom-style');
      if (el) el.remove();
    };
  }, [customCss]);

  // 把开关型配置和主题色板同步到 <html> 的 data-* 属性：纯 CSS 变量生效，零 React 重渲染
  useEffect(() => {
    const html = document.documentElement;
    const syncAttr = (name: string, value: string | undefined) => {
      if (value === 'true') html.setAttribute(`data-${name}`, 'true');
      else html.removeAttribute(`data-${name}`);
    };
    syncAttr('card-animation', cardAnimation);
    syncAttr('smooth-scroll', smoothScroll);
    syncAttr('reduce-motion', reduceMotion);
    syncAttr('compact-mode', compactMode);
    if (themePreset && themePreset !== 'terracotta') {
      html.setAttribute('data-theme', themePreset);
    } else {
      html.removeAttribute('data-theme');
    }
  }, [cardAnimation, smoothScroll, reduceMotion, compactMode, themePreset]);

  useEffect(() => {
    const html = document.documentElement;
    if (darkMode) {
      html.classList.add('dark');
      html.classList.remove('light');
    } else {
      html.classList.remove('dark');
      html.classList.add('light');
    }
    const preset = getThemePreset(themePreset);
    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.content = darkMode ? preset.dark.canvas : preset.light.canvas;
    }
  }, [darkMode, themePreset]);

  useEffect(() => {
    document.documentElement.classList.toggle('glass', glassEffect === 'true');
  }, [glassEffect]);

  useEffect(() => {
    const html = document.documentElement;
    if (activeBackgroundImage) {
      html.setAttribute('data-has-wallpaper', 'true');
    } else {
      html.removeAttribute('data-has-wallpaper');
    }
  }, [activeBackgroundImage]);

  // BroadcastChannel 跨标签页自动刷新
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('navihive-updates');
      channel.onmessage = (event) => {
        if (event.data?.type === 'bookmark-added' || event.data?.type === 'data-changed') {
          // 静默刷新：不触发骨架屏，避免整页闪烁
          fetchData({ silent: true });
        }
      };
    } catch {
      // BroadcastChannel 不受支持
    }
    return () => {
      channel?.close();
    };
  }, [fetchData]);

  // 页面可见性变化自动刷新
  const isFirstVisibleRef = useRef(true);
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (isFirstVisibleRef.current) {
          isFirstVisibleRef.current = false;
          return;
        }
        // 静默刷新：切回标签页时后台更新，避免骨架屏闪烁
        fetchData({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [fetchData]);

  // ========== 渲染 ==========

  // 认证检查中
  if (isAuthChecking) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box
          sx={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'var(--color-canvas)',
          }}
        >
          <CircularProgress size={60} thickness={4} />
        </Box>
      </ThemeProvider>
    );
  }

  // 需要登录
  if (isAuthRequired && !isAuthenticated) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Box
          sx={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'var(--color-canvas)',
          }}
        >
          <LoginForm
            onLogin={handleLogin}
            onGuestLogin={handleGuestLogin}
            guestAvailable={guestAvailable}
            loading={loginLoading}
            error={loginError}
            darkMode={darkMode}
            themePreference={themePreference}
            onToggleTheme={toggleTheme}
          />
        </Box>
      </ThemeProvider>
    );
  }

  // 书签脚本弹窗模式
  if (bookmarkletData) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Suspense
          fallback={
            <Box
              sx={{
                minHeight: '100vh',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'var(--color-canvas)',
              }}
            >
              <CircularProgress size={40} />
            </Box>
          }
        >
          <BookmarkletAddPanel
            initialData={bookmarkletData}
            groups={groups}
            configs={configs}
            onSave={async (siteData) => {
              await api.createSite({ ...siteData, notes: '' });
            }}
            onClose={() => window.close()}
            handleError={handleError}
          />
        </Suspense>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />

      {/* 错误提示 Snackbar */}
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={handleCloseSnackbar}
          severity='error'
          variant='filled'
          sx={{ width: '100%' }}
        >
          {snackbarMessage}
        </Alert>
      </Snackbar>

      {/* 导入结果提示 Snackbar */}
      <Snackbar
        open={importResultOpen}
        autoHideDuration={6000}
        onClose={() => setImportResultOpen(false)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setImportResultOpen(false)}
          severity='success'
          variant='filled'
          sx={{
            width: '100%',
            whiteSpace: 'pre-line',
            bgcolor: 'var(--color-success)',
            color: '#fff',
            '& .MuiAlert-icon': { color: '#fff' },
          }}
        >
          {importResultMessage}
        </Alert>
      </Snackbar>

      {/* 轻提示 Snackbar（复制链接等） */}
      <Snackbar
        open={toastOpen}
        autoHideDuration={2000}
        onClose={() => setToastOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity='success'
          variant='filled'
          sx={{
            bgcolor: 'var(--color-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--color-border-strong)',
            '& .MuiAlert-icon': { color: 'var(--color-success)' },
          }}
        >
          {toastMessage}
        </Alert>
      </Snackbar>

      {/* 乐观删除 5 秒可撤销 Snackbar */}
      <Snackbar
        open={Boolean(pendingUndo)}
        onClose={(_e, reason) => {
          if (reason !== 'clickaway') dismissUndo();
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          severity='info'
          variant='filled'
          sx={{
            bgcolor: 'var(--color-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--color-border-strong)',
            alignItems: 'center',
            '& .MuiAlert-icon': { color: 'var(--color-accent)' },
          }}
          action={
            pendingUndo && (
              <Button
                size='small'
                onClick={pendingUndo.undo}
                sx={{ color: 'var(--color-accent)', fontWeight: 700 }}
              >
                撤销
              </Button>
            )
          }
        >
          {pendingUndo?.label}
        </Alert>
      </Snackbar>

      <AppLayout
        backgroundImage={activeBackgroundImage}
        backgroundOpacity={effectiveConfigs['site.backgroundOpacity']}
        backgroundBlur={effectiveConfigs['site.backgroundBlur'] === 'true'}
        particles={effectiveConfigs['site.particlesEnabled'] === 'true'}
        sidebarCollapsed={sidebarCollapsed}
        sidebar={
          <Sidebar
            groups={groups}
            activeGroupId={activeGroupId}
            isFavoritesView={isFavoritesView}
            favoriteCount={favoriteSites.length}
            isAuthenticated={isAuthenticated}
            viewMode={isAuthenticated ? 'authenticated' : 'readonly'}
            isGuestMode={isGuestMode}
            collapsed={sidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapsed}
            configs={effectiveConfigs}
            onGroupClick={handleSidebarGroupClick}
            onAddGroup={handleOpenAddGroup}
            onOpenSettings={() => setOpenEnhancedSettings(true)}
            onLogout={handleLogout}
            onOpenSearch={handleOpenSearch}
            onShowAll={handleShowAllGroups}
            onShowFavorites={handleShowFavorites}
            canDropSite={isAuthenticated && sortMode === SortMode.None}
            onDropSiteToGroup={handleDropSiteToGroup}
          />
        }
        topBar={
          <TopBar
            title={effectiveConfigs['site.name'] ?? ''}
            viewLabel={currentViewLabel}
            darkMode={darkMode}
            themePreference={themePreference}
            isAuthenticated={isAuthenticated}
            isGuestMode={isGuestMode}
            showSearchButton={showSearchBox}
            onOpenSearch={handleOpenSearch}
            onToggleTheme={toggleTheme}
            onOpenExport={() => handleExportData(groups, configs)}
            onOpenImport={handleOpenImport}
            onOpenLinkChecker={() => setOpenLinkChecker(true)}
            onOpenBookmarklet={() => setOpenBookmarklet(true)}
            onOpenBatchMove={() => setOpenBatchMove(true)}
            onOpenEnhancedSettings={() => setOpenEnhancedSettings(true)}
            onLogout={handleLogout}
            onShowAll={handleShowAllGroups}
            isGroupView={activeGroupId !== null || isFavoritesView}
            isEditWorkspace={isEditWorkspace}
            onToggleEditWorkspace={toggleEditWorkspace}
            networkMode={networkMode}
            hasAnyInternalUrl={hasAnyInternalUrl}
            onToggleNetworkMode={toggleNetworkMode}
          />
        }
      >
        <Container
          maxWidth='xl'
          sx={{
            py: { xs: 2.5, md: 3.5 },
            px: { xs: 2, sm: 3, md: 5 },
            position: 'relative',
            zIndex: 2,
          }}
        >
          {!hideHero ? (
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
                      ? effectiveConfigs['site.name'] || '你的数字工作台'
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
                    ? `共收藏 ${favoriteSites.length} 个常用站点（${
                        isAuthenticated ? '已云端同步' : '当前浏览器本地'
                      }）`
                    : activeGroupId === null
                      ? `${groups.length} 个分组 · ${allSites.length} 个网站`
                      : `当前分组共 ${
                          groups.find((g) => g.id === activeGroupId)?.sites.length || 0
                        } 个站点`}
                </Typography>
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                {showSearchBox && (
                  <Button
                    size='small'
                    variant='outlined'
                    onClick={handleOpenSearch}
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
                    <span>搜索 {allSites.length} 个站点…</span>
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
                  onChange={handleLayoutChange}
                  aria-label='切换视图布局'
                  sx={{
                    '& .MuiToggleButton-root': {
                      px: 1,
                      py: 0.5,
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

                {!isFavoritesView && activeGroupId === null && groups.length > 1 && (
                  <Button
                    size='small'
                    variant='outlined'
                    onClick={handleToggleCollapseAll}
                    startIcon={
                      allCollapsed ? (
                        <UnfoldMoreIcon fontSize='small' />
                      ) : (
                        <UnfoldLessIcon fontSize='small' />
                      )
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

                <Tooltip title='键盘快捷键 (?)'>
                  <IconButton
                    size='small'
                    aria-label='键盘快捷键'
                    onClick={() => setOpenShortcuts(true)}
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
              </Box>
            </Box>
          ) : (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 1,
                mb: 1.5,
              }}
            >
              <ToggleButtonGroup
                value={layoutMode}
                exclusive
                size='small'
                onChange={handleLayoutChange}
                aria-label='切换视图布局'
                sx={{
                  '& .MuiToggleButton-root': {
                    px: 1,
                    py: 0.4,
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

              {!isFavoritesView && activeGroupId === null && groups.length > 1 && (
                <Button
                  size='small'
                  variant='text'
                  onClick={handleToggleCollapseAll}
                  startIcon={
                    allCollapsed ? (
                      <UnfoldMoreIcon fontSize='small' />
                    ) : (
                      <UnfoldLessIcon fontSize='small' />
                    )
                  }
                  sx={{ color: 'var(--text-secondary)' }}
                >
                  {allCollapsed ? '全部展开' : '全部折叠'}
                </Button>
              )}
            </Box>
          )}

          {!loading &&
            groups.length > 0 &&
            !isFavoritesView &&
            activeGroupId === null &&
            effectiveConfigs['site.showQuickAccess'] !== 'false' && (
              <QuickAccessBar
                sites={allSites}
                favoriteIds={favoriteIds}
                recentSiteIds={recentSiteIds}
                iconApi={effectiveConfigs['site.iconApi']}
                networkMode={networkMode}
                onSiteVisit={handleSiteVisit}
              />
            )}

          {/* 排序模式工具栏 */}
          {sortMode !== SortMode.None && (
            <Box sx={{ display: 'flex', gap: 1, mb: 3, alignItems: 'center' }}>
              <Typography
                sx={{
                  fontFamily: 'var(--font-heading)',
                  fontSize: '14px',
                  color: 'var(--text-secondary)',
                  flex: 1,
                }}
              >
                拖拽站点以重新排序
              </Typography>
              <Button
                variant='outlined'
                size='small'
                onClick={cancelSort}
                sx={{ borderColor: 'var(--color-border)', color: 'var(--text-secondary)' }}
              >
                取消
              </Button>
            </Box>
          )}

          {loading && <LoadingSkeleton />}

          {!loading && groups.length === 0 && (
            <EmptyState
              title='还没有任何内容'
              description={
                isAuthenticated
                  ? '创建第一个分组，开始整理你的常用网站目录'
                  : '管理员登录后即可添加导航内容'
              }
              actionLabel={isAuthenticated ? '新增分组' : undefined}
              onAction={isAuthenticated ? handleOpenAddGroup : undefined}
            />
          )}

          {!loading && groups.length > 0 && isFavoritesView && (
            <Box
              className='group-sites-row'
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                margin: -1,
              }}
            >
              {favoriteSites.map((site) => (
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
                    padding: 1,
                    boxSizing: 'border-box',
                  }}
                >
                  <SiteCard
                    site={site}
                    onUpdate={handleSiteUpdate}
                    onDelete={handleSiteDelete}
                    isEditMode={false}
                    viewMode={layoutViewMode}
                    canManage={isAuthenticated}
                    iconApi={effectiveConfigs['site.iconApi']}
                    groups={groups}
                    onMoveGroup={handleMoveGroup}
                    isFavorite={true}
                    onToggleFavorite={toggleFavorite}
                    onCopyUrl={handleCopyUrl}
                    onSiteVisit={handleSiteVisit}
                    lazyLoadImages={effectiveConfigs['site.lazyLoadImages'] === 'true'}
                    imageCache={effectiveConfigs['site.imageCache'] === 'true'}
                    networkMode={networkMode}
                  />
                </Box>
              ))}
            </Box>
          )}

          {!loading && groups.length > 0 && !isFavoritesView && (
            <Box
              sx={{
                '& > *': { mb: 3 },
                minHeight: '100px',
              }}
            >
              {layoutViewMode === 'edit' && !activeGroupId && sortMode === SortMode.None ? (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleGroupDragEnd}
                >
                  <SortableContext
                    items={groups.map((group) => `group-${group.id}`)}
                    strategy={verticalListSortingStrategy}
                  >
                    <Stack spacing={2.5}>
                      {groups.map((group) => (
                        <Box
                          key={`group-${group.id}`}
                          id={`group-${group.id}`}
                          className='group-card-lazy'
                          sx={{ scrollMarginTop: '76px' }}
                        >
                          {renderGroupCard(group)}
                        </Box>
                      ))}
                    </Stack>
                  </SortableContext>
                </DndContext>
              ) : // 浏览全部视图且非编辑模式：用虚拟化列表（只渲染视口附近的分组卡片），
              // 大幅降低几百个 GroupCard 同时挂载带来的初始绘制/滚动成本
              !activeGroupId && layoutViewMode !== 'edit' ? (
                <VirtualizedGroupList
                  ref={virtualGroupListRef}
                  groups={groups}
                  renderGroup={renderGroupCard}
                />
              ) : (
                <Stack spacing={3}>
                  {(activeGroupId ? groups.filter((g) => g.id === activeGroupId) : groups).map(
                    (group) => (
                      <Box
                        key={`group-${group.id}`}
                        id={`group-${group.id}`}
                        sx={{ scrollMarginTop: '76px' }}
                      >
                        {renderGroupCard(group)}
                      </Box>
                    )
                  )}
                </Stack>
              )}
            </Box>
          )}

          {/* 独立拆分的新增分组 / 新增站点（含智能抓取元信息）/ 导入数据 / 快捷键对话框 */}
          <AddGroupDialog
            open={openAddGroup}
            defaultOrderNum={groups.length}
            onClose={handleCloseAddGroup}
            onCreate={handleCreateGroup}
            onError={handleError}
          />

          <AddSiteDialog
            open={openAddSite}
            initialGroupId={addSiteTargetGroupId}
            groups={groups}
            iconApi={effectiveConfigs['site.iconApi']}
            onClose={handleCloseAddSite}
            onCreate={handleCreateSite}
            onFetchMeta={(url) => api.fetchSiteMeta(url)}
            onError={handleError}
          />

          <ImportDataDialog
            open={openImport}
            onClose={handleCloseImport}
            onImport={handleImportData}
            onImportPayload={handleImportPayload}
            onSuccess={async (message) => {
              setImportResultMessage(message);
              setImportResultOpen(true);
              await fetchConfigs();
            }}
            onError={handleError}
          />

          <ShortcutsDialog
            open={openShortcuts}
            isAuthenticated={isAuthenticated}
            onClose={() => setOpenShortcuts(false)}
          />

          {/* 全局居中搜索面板（⌘K / Ctrl+K / /） */}
          <SearchDialog
            open={openSearch}
            onClose={() => setOpenSearch(false)}
            groups={groups}
            sites={allSites}
            recentSiteIds={recentSiteIds}
            favoriteIds={favoriteIds}
            networkMode={networkMode}
            onInternalResultClick={handleSearchResultClick}
            onSiteVisit={handleSiteVisit}
          />

          {editingSiteFromChecker && (
            <SiteSettingsModal
              site={editingSiteFromChecker}
              groups={groups}
              iconApi={effectiveConfigs['site.iconApi']}
              onUpdate={(updated) => {
                void handleSiteUpdate(updated);
                setEditingSiteFromChecker(null);
              }}
              onDelete={(id) => {
                void handleSiteDelete(id);
                setEditingSiteFromChecker(null);
              }}
              onClose={() => setEditingSiteFromChecker(null)}
            />
          )}

          {/* 低频管理对话框：按需懒加载 + 仅打开时挂载，零首屏/空闲负担 */}
          <Suspense fallback={null}>
            {openLinkChecker && (
              <LinkChecker
                open={openLinkChecker}
                onClose={() => setOpenLinkChecker(false)}
                sites={allSites}
                groups={groups}
                onCheckLinks={(urls, signal) => api.checkLinks(urls, signal)}
                onEditSite={(site) => setEditingSiteFromChecker(site)}
                onDeleteSite={handleSiteDelete}
                onBatchDeleteSites={handleBatchDeleteSites}
              />
            )}

            {openBookmarklet && (
              <BookmarkletGuide open={openBookmarklet} onClose={() => setOpenBookmarklet(false)} />
            )}

            {openBatchMove && (
              <BatchMoveDialog
                open={openBatchMove}
                onClose={() => setOpenBatchMove(false)}
                sites={allSites}
                groups={groups}
                onBatchMove={async (siteIds: number[], targetGroupId: number) => {
                  try {
                    await api.batchMoveSites(siteIds, targetGroupId);
                    await fetchData({ silent: true });
                    setToastMessage(`已移动 ${siteIds.length} 个站点`);
                    setToastOpen(true);
                  } catch (err) {
                    handleError('批量移动失败: ' + (err as Error).message);
                  }
                }}
                onBatchDelete={handleBatchDeleteSites}
                onBatchVisibility={handleBatchVisibilitySites}
              />
            )}

            {openEnhancedSettings && (
              <EnhancedSettings
                open={openEnhancedSettings}
                onClose={() => {
                  setPreviewConfigs(null);
                  setOpenEnhancedSettings(false);
                }}
                configs={configs}
                onPreviewConfigs={setPreviewConfigs}
                onSaveConfig={async (key, value) => {
                  await api.setConfig(key, value);
                  setConfigs((prev) => ({ ...prev, [key]: value }));
                }}
                onSaveConfigs={async (changed) => {
                  const ok = await api.setConfigs(changed);
                  if (!ok) throw new Error('配置写入失败');
                  setConfigs((prev) => ({ ...prev, ...changed }));
                }}
                onAutoGroup={handleAutoGroup}
                devOptions={devOptions}
                onDevOptionsChange={handleDevOptionChange}
              />
            )}
          </Suspense>
        </Container>
      </AppLayout>

      {/* 长页面回到顶部悬浮按钮（滚动超出一屏才出现） */}
      {showBackToTop && (
        <IconButton
          aria-label='回到顶部'
          title='回到顶部'
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          sx={{
            position: 'fixed',
            right: { xs: 16, md: 24 },
            bottom: { xs: 20, md: 28 },
            zIndex: 1050,
            width: 40,
            height: 40,
            bgcolor: 'var(--color-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--color-border-strong)',
            boxShadow: 'var(--shadow-md)',
            '&:hover': {
              bgcolor: 'var(--color-accent)',
              color: 'var(--text-on-accent)',
              borderColor: 'var(--color-accent)',
            },
          }}
        >
          <KeyboardArrowUpIcon fontSize='small' />
        </IconButton>
      )}
      {/* 性能监控与调试日志浮层：懒加载，关闭时完全不进入首屏包 */}
      <Suspense fallback={null}>
        {(devOptions.fps || import.meta.env.VITE_SHOW_PERF === 'true') && <PerformanceMonitor />}
        {devOptions.log && <DebugLog />}
      </Suspense>
    </ThemeProvider>
  );
}

export default App;
