import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';

import { NavigationClient } from './API/client';
import { MockNavigationClient } from './API/mock';
import { Site, Group } from './API/http';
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
  TextField,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Snackbar,
  InputAdornment,
  FormControlLabel,
  Switch,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import UnfoldLessIcon from '@mui/icons-material/UnfoldLess';
import UnfoldMoreIcon from '@mui/icons-material/UnfoldMore';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';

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
  // 外观增强：主题色板 / 隐藏顶部欢迎区
  'site.themePreset': 'terracotta',
  'site.hideHero': 'false',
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

  // ========== 本地收藏（置顶） ==========
  // 浏览模式的本地收藏：仅存本机 localStorage，不落库、不影响其他访客/管理员数据。
  // 收藏站点会在各自分组内置顶展示（见 GroupCard.renderSites 排序）。
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(() => {
    try {
      const raw = localStorage.getItem('favoriteSites');
      return raw ? new Set<number>(JSON.parse(raw)) : new Set<number>();
    } catch {
      return new Set<number>();
    }
  });

  const toggleFavorite = useCallback((siteId: number) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(siteId)) {
        next.delete(siteId);
      } else {
        next.add(siteId);
      }
      try {
        localStorage.setItem('favoriteSites', JSON.stringify([...next]));
      } catch {
        // 存储不可用时（无痕模式等）静默降级：仅本次会话生效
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

  // ========== 全局搜索 Command Palette（⌘K / Ctrl+K / /） ==========
  const [openSearch, setOpenSearch] = useState(false);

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

  const handleCopyUrl = useCallback(() => {
    setToastMessage('已复制站点链接');
    setToastOpen(true);
  }, []);

  const handleCloseSnackbar = () => setSnackbarOpen(false);

  // ========== 数据层（带 SWR 快照首帧直出） ==========
  const {
    groups,
    setGroups,
    hydrateGroups,
    loading,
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
    viewMode,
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

  // ========== 排序与视图 ==========
  const [sortMode, setSortMode] = useState<SortMode>(SortMode.None);
  const [currentSortingGroupId, setCurrentSortingGroupId] = useState<number | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [isFavoritesView, setIsFavoritesView] = useState(false);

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

  // ========== 新增分组/站点对话框 ==========
  const [openAddGroup, setOpenAddGroup] = useState(false);
  const [openAddSite, setOpenAddSite] = useState(false);
  const [submittingGroup, setSubmittingGroup] = useState(false);
  const [submittingSite, setSubmittingSite] = useState(false);
  const [newGroup, setNewGroup] = useState<Partial<Group>>({
    name: '',
    order_num: 0,
    is_public: 1,
  });
  const [newSite, setNewSite] = useState<Partial<Site>>({
    name: '',
    url: '',
    icon: '',
    description: '',
    notes: '',
    order_num: 0,
    group_id: 0,
    is_public: 1,
  });

  const handleOpenAddGroup = useCallback(() => {
    setNewGroup({ name: '', order_num: groups.length, is_public: 1 });
    setOpenAddGroup(true);
  }, [groups.length]);

  const handleCloseAddGroup = () => setOpenAddGroup(false);

  const handleGroupInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewGroup({ ...newGroup, [e.target.name]: e.target.value });
  };

  const handleCreateGroupClick = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submittingGroup) return;
    if (!newGroup.name?.trim()) {
      handleError('分组名称不能为空');
      return;
    }
    setSubmittingGroup(true);
    try {
      await handleCreateGroup({ ...newGroup, name: newGroup.name.trim() } as Group);
      handleCloseAddGroup();
      setNewGroup({ name: '', order_num: 0, is_public: 1 });
    } finally {
      setSubmittingGroup(false);
    }
  };

  const handleOpenAddSite = useCallback(
    (groupId: number) => {
      const group = groups.find((g) => g.id === groupId);
      const maxOrderNum = group?.sites.length
        ? Math.max(...group.sites.map((s) => s.order_num)) + 1
        : 0;
      setNewSite({
        name: '',
        url: '',
        icon: '',
        description: '',
        notes: '',
        group_id: groupId,
        order_num: maxOrderNum,
        is_public: 1,
      });
      setOpenAddSite(true);
    },
    [groups]
  );

  const handleCloseAddSite = () => setOpenAddSite(false);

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
        viewMode={viewMode}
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
          viewMode === 'edit' && activeGroupId === null && sortMode === SortMode.None
        }
        isGroupOrderUpdating={isGroupOrderUpdating}
        favoriteIds={favoriteIds}
        onToggleFavorite={toggleFavorite}
        onCopyUrl={handleCopyUrl}
        onSiteVisit={handleSiteVisit}
      />
    ),
    [
      expandSignal,
      collapseAllSignal,
      sortMode,
      currentSortingGroupId,
      viewMode,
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
    ]
  );

  const handleSiteInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewSite({ ...newSite, [e.target.name]: e.target.value });
  };

  const handleCreateSiteClick = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submittingSite) return;
    if (!newSite.name?.trim() || !newSite.url?.trim()) {
      handleError('站点名称和URL不能为空');
      return;
    }
    setSubmittingSite(true);
    try {
      await handleCreateSite({
        ...newSite,
        name: newSite.name.trim(),
        url: newSite.url.trim(),
      } as Site);
      handleCloseAddSite();
    } finally {
      setSubmittingSite(false);
    }
  };

  // ========== 导入导出 ==========
  const [openImport, setOpenImport] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importLoading, setImportLoading] = useState(false);

  const handleOpenImport = () => {
    setImportFile(null);
    setImportError(null);
    setOpenImport(true);
  };

  const handleCloseImport = () => setOpenImport(false);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFile = e.target.files[0];
      if (selectedFile) {
        setImportFile(selectedFile);
        setImportError(null);
      }
    }
  };

  const handleImportDataClick = async () => {
    if (!importFile) {
      handleError('请选择要导入的文件');
      return;
    }
    setImportLoading(true);
    setImportError(null);

    const result = await handleImportData(importFile);

    if (result.success && result.message) {
      setImportResultMessage(result.message);
      setImportResultOpen(true);
      await fetchConfigs();
      handleCloseImport();
    } else if (!result.success) {
      setImportError('导入失败');
    }
    setImportLoading(false);
  };

  // ========== 新增功能对话框状态 ==========
  const [openLinkChecker, setOpenLinkChecker] = useState(false);
  const [openBookmarklet, setOpenBookmarklet] = useState(false);
  const [openBatchMove, setOpenBatchMove] = useState(false);
  const [openEnhancedSettings, setOpenEnhancedSettings] = useState(false);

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

      <AppLayout
        backgroundImage={
          effectiveConfigs['site.backgroundImage'] &&
          isSecureUrl(effectiveConfigs['site.backgroundImage'])
            ? effectiveConfigs['site.backgroundImage']
            : undefined
        }
        backgroundOpacity={effectiveConfigs['site.backgroundOpacity']}
        backgroundBlur={effectiveConfigs['site.backgroundBlur'] === 'true'}
        particles={effectiveConfigs['site.particlesEnabled'] === 'true'}
        sidebar={
          <Sidebar
            groups={groups}
            activeGroupId={activeGroupId}
            isFavoritesView={isFavoritesView}
            favoriteCount={favoriteSites.length}
            isAuthenticated={isAuthenticated}
            viewMode={isAuthenticated ? 'authenticated' : 'readonly'}
            isGuestMode={isGuestMode}
            configs={effectiveConfigs}
            onGroupClick={handleSidebarGroupClick}
            onAddGroup={handleOpenAddGroup}
            onOpenSettings={() => setOpenEnhancedSettings(true)}
            onLogout={handleLogout}
            onOpenSearch={handleOpenSearch}
            onShowAll={handleShowAllGroups}
            onShowFavorites={handleShowFavorites}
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
              sx={{
                mb: { xs: 2.5, md: 3.5 },
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 2,
                flexWrap: 'wrap',
              }}
            >
              <Box sx={{ maxWidth: 680 }}>
                <Typography
                  component='p'
                  sx={{
                    color: 'var(--color-accent)',
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    mb: 0.75,
                  }}
                >
                  {isFavoritesView
                    ? 'Favorites'
                    : activeGroupId === null
                      ? 'Directory'
                      : 'Collection'}
                </Typography>
                <Typography
                  component='h1'
                  sx={{
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-heading)',
                    fontSize: { xs: '1.5rem', md: '2rem' },
                    fontWeight: 720,
                    lineHeight: 1.18,
                    letterSpacing: '-0.03em',
                  }}
                >
                  {isFavoritesView
                    ? '我的收藏'
                    : activeGroupId === null
                      ? effectiveConfigs['site.name'] || '你的数字工作台'
                      : currentViewLabel}
                </Typography>
                <Typography
                  sx={{
                    mt: 0.75,
                    color: 'var(--text-secondary)',
                    fontSize: { xs: '13px', md: '14px' },
                    lineHeight: 1.65,
                  }}
                >
                  {isFavoritesView
                    ? `共收藏 ${favoriteSites.length} 个常用站点（保存在当前浏览器本地）。`
                    : activeGroupId === null
                      ? `共 ${groups.length} 个分组、${allSites.length} 个网站，按 ⌘K 或 / 可随时快速直达。`
                      : '浏览这个分组中的全部站点，或从侧栏切换到其他目录。'}
                </Typography>
              </Box>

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
            </Box>
          ) : (
            !isFavoritesView &&
            activeGroupId === null &&
            groups.length > 1 && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 1.5 }}>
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
              </Box>
            )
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
                    viewMode={viewMode}
                    iconApi={effectiveConfigs['site.iconApi']}
                    groups={groups}
                    onMoveGroup={handleMoveGroup}
                    isFavorite={true}
                    onToggleFavorite={toggleFavorite}
                    onCopyUrl={handleCopyUrl}
                    onSiteVisit={handleSiteVisit}
                    lazyLoadImages={effectiveConfigs['site.lazyLoadImages'] === 'true'}
                    imageCache={effectiveConfigs['site.imageCache'] === 'true'}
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
              {viewMode === 'edit' && !activeGroupId && sortMode === SortMode.None ? (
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
                        >
                          {renderGroupCard(group)}
                        </Box>
                      ))}
                    </Stack>
                  </SortableContext>
                </DndContext>
              ) : // 浏览全部视图且非编辑模式：用虚拟化列表（只渲染视口附近的分组卡片），
              // 大幅降低几百个 GroupCard 同时挂载带来的初始绘制/滚动成本
              !activeGroupId && viewMode !== 'edit' ? (
                <VirtualizedGroupList
                  ref={virtualGroupListRef}
                  groups={groups}
                  renderGroup={renderGroupCard}
                />
              ) : (
                <Stack spacing={3}>
                  {(activeGroupId ? groups.filter((g) => g.id === activeGroupId) : groups).map(
                    (group) => (
                      <Box key={`group-${group.id}`} id={`group-${group.id}`}>
                        {renderGroupCard(group)}
                      </Box>
                    )
                  )}
                </Stack>
              )}
            </Box>
          )}

          {/* 新增分组对话框（按需挂载 + form 回车提交） */}
          {openAddGroup && (
            <Dialog open={openAddGroup} onClose={handleCloseAddGroup} maxWidth='sm' fullWidth>
              <DialogTitle>
                新增分组
                <IconButton
                  aria-label='关闭'
                  onClick={handleCloseAddGroup}
                  size='small'
                  sx={{ position: 'absolute', right: 12, top: 12 }}
                >
                  <CloseIcon fontSize='small' />
                </IconButton>
              </DialogTitle>
              <form onSubmit={handleCreateGroupClick}>
                <DialogContent>
                  <DialogContentText sx={{ mb: 2 }}>请输入新分组的信息</DialogContentText>
                  <TextField
                    autoFocus
                    required
                    margin='dense'
                    id='group-name'
                    name='name'
                    label='分组名称'
                    type='text'
                    fullWidth
                    variant='outlined'
                    value={newGroup.name}
                    onChange={handleGroupInputChange}
                    sx={{ mb: 2 }}
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={newGroup.is_public !== 0}
                        onChange={(e) =>
                          setNewGroup({ ...newGroup, is_public: e.target.checked ? 1 : 0 })
                        }
                        color='primary'
                      />
                    }
                    label={
                      <Box>
                        <Typography variant='body1'>
                          {newGroup.is_public !== 0 ? '公开分组' : '私密分组'}
                        </Typography>
                        <Typography variant='caption' color='text.secondary'>
                          {newGroup.is_public !== 0
                            ? '所有访客都可以看到此分组'
                            : '只有管理员登录后才能看到此分组'}
                        </Typography>
                      </Box>
                    }
                  />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 3 }}>
                  <Button
                    type='button'
                    onClick={handleCloseAddGroup}
                    variant='outlined'
                    disabled={submittingGroup}
                  >
                    取消
                  </Button>
                  <Button
                    type='submit'
                    variant='contained'
                    color='primary'
                    disabled={submittingGroup || !newGroup.name?.trim()}
                  >
                    {submittingGroup ? '创建中...' : '创建'}
                  </Button>
                </DialogActions>
              </form>
            </Dialog>
          )}

          {/* 新增站点对话框（按需挂载 + form 回车提交） */}
          {openAddSite && (
            <Dialog open={openAddSite} onClose={handleCloseAddSite} maxWidth='md' fullWidth>
              <DialogTitle>
                新增站点
                <IconButton
                  aria-label='关闭'
                  onClick={handleCloseAddSite}
                  size='small'
                  sx={{ position: 'absolute', right: 12, top: 12 }}
                >
                  <CloseIcon fontSize='small' />
                </IconButton>
              </DialogTitle>
              <form onSubmit={handleCreateSiteClick}>
                <DialogContent>
                  <DialogContentText sx={{ mb: 2 }}>请输入新站点的信息</DialogContentText>
                  <Stack spacing={2}>
                    <Box
                      sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}
                    >
                      <Box sx={{ flex: 1 }}>
                        <TextField
                          autoFocus
                          required
                          margin='dense'
                          id='site-name'
                          name='name'
                          label='站点名称'
                          type='text'
                          fullWidth
                          variant='outlined'
                          value={newSite.name}
                          onChange={handleSiteInputChange}
                        />
                      </Box>
                      <Box sx={{ flex: 1 }}>
                        <TextField
                          required
                          margin='dense'
                          id='site-url'
                          name='url'
                          label='站点URL'
                          type='url'
                          fullWidth
                          variant='outlined'
                          value={newSite.url}
                          onChange={handleSiteInputChange}
                        />
                      </Box>
                    </Box>
                    <TextField
                      margin='dense'
                      id='site-icon'
                      name='icon'
                      label='图标URL'
                      type='url'
                      fullWidth
                      variant='outlined'
                      value={newSite.icon}
                      onChange={handleSiteInputChange}
                      slotProps={{
                        input: {
                          endAdornment: (
                            <InputAdornment position='end'>
                              <IconButton
                                onClick={() => {
                                  if (!newSite.url) {
                                    handleError('请先输入站点URL');
                                    return;
                                  }
                                  const domain = extractDomain(newSite.url);
                                  if (domain) {
                                    const actualIconApi =
                                      configs['site.iconApi'] ||
                                      'https://www.faviconextractor.com/favicon/{domain}?larger=true';
                                    setNewSite({
                                      ...newSite,
                                      icon: actualIconApi.replace('{domain}', domain),
                                    });
                                  } else {
                                    handleError('无法从URL中获取域名');
                                  }
                                }}
                                edge='end'
                                title='自动获取图标'
                              >
                                <AutoFixHighIcon />
                              </IconButton>
                            </InputAdornment>
                          ),
                        },
                      }}
                    />
                    <TextField
                      margin='dense'
                      id='site-description'
                      name='description'
                      label='站点描述'
                      type='text'
                      fullWidth
                      variant='outlined'
                      value={newSite.description}
                      onChange={handleSiteInputChange}
                    />
                    <TextField
                      margin='dense'
                      id='site-notes'
                      name='notes'
                      label='备注'
                      type='text'
                      fullWidth
                      multiline
                      rows={2}
                      variant='outlined'
                      value={newSite.notes}
                      onChange={handleSiteInputChange}
                    />
                    <FormControlLabel
                      control={
                        <Switch
                          checked={newSite.is_public !== 0}
                          onChange={(e) =>
                            setNewSite({ ...newSite, is_public: e.target.checked ? 1 : 0 })
                          }
                          color='primary'
                        />
                      }
                      label={
                        <Box>
                          <Typography variant='body1'>
                            {newSite.is_public !== 0 ? '公开站点' : '私密站点'}
                          </Typography>
                          <Typography variant='caption' color='text.secondary'>
                            {newSite.is_public !== 0
                              ? '所有访客都可以看到此站点'
                              : '只有管理员登录后才能看到此站点'}
                          </Typography>
                        </Box>
                      }
                    />
                  </Stack>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 3 }}>
                  <Button
                    type='button'
                    onClick={handleCloseAddSite}
                    variant='outlined'
                    disabled={submittingSite}
                  >
                    取消
                  </Button>
                  <Button
                    type='submit'
                    variant='contained'
                    color='primary'
                    disabled={submittingSite || !newSite.name?.trim() || !newSite.url?.trim()}
                  >
                    {submittingSite ? '创建中...' : '创建'}
                  </Button>
                </DialogActions>
              </form>
            </Dialog>
          )}

          {/* 导入数据对话框 */}
          {openImport && (
            <Dialog open={openImport} onClose={handleCloseImport} maxWidth='sm' fullWidth>
              <DialogTitle>
                导入数据
                <IconButton
                  aria-label='关闭'
                  onClick={handleCloseImport}
                  size='small'
                  sx={{ position: 'absolute', right: 12, top: 12 }}
                >
                  <CloseIcon fontSize='small' />
                </IconButton>
              </DialogTitle>
              <DialogContent>
                <DialogContentText sx={{ mb: 2 }}>
                  选择之前导出的 JSON 文件来恢复导航站数据。导入会合并现有数据，不会覆盖已有内容。
                </DialogContentText>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Button variant='outlined' component='label'>
                    选择文件
                    <input type='file' hidden accept='.json' onChange={handleFileSelect} />
                  </Button>
                  {importFile && (
                    <Alert severity='info'>
                      已选择文件: {importFile.name} ({(importFile.size / 1024).toFixed(1)} KB)
                    </Alert>
                  )}
                  {importError && <Alert severity='error'>{importError}</Alert>}
                </Box>
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 3 }}>
                <Button onClick={handleCloseImport} variant='outlined'>
                  取消
                </Button>
                <Button
                  onClick={handleImportDataClick}
                  variant='contained'
                  color='primary'
                  disabled={!importFile || importLoading}
                >
                  {importLoading ? '导入中...' : '开始导入'}
                </Button>
              </DialogActions>
            </Dialog>
          )}

          {/* 全局居中搜索面板（⌘K / Ctrl+K / /） */}
          <SearchDialog
            open={openSearch}
            onClose={() => setOpenSearch(false)}
            groups={groups}
            sites={allSites}
            recentSiteIds={recentSiteIds}
            favoriteIds={favoriteIds}
            onInternalResultClick={handleSearchResultClick}
            onSiteVisit={handleSiteVisit}
          />

          {/* 低频管理对话框：按需懒加载 + 仅打开时挂载，零首屏/空闲负担 */}
          <Suspense fallback={null}>
            {openLinkChecker && (
              <LinkChecker
                open={openLinkChecker}
                onClose={() => setOpenLinkChecker(false)}
                sites={allSites}
                onCheckLinks={(urls, signal) => api.checkLinks(urls, signal)}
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
                  } catch (err) {
                    handleError('批量移动失败: ' + (err as Error).message);
                  }
                }}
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
