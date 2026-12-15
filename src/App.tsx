import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';

import { NavigationClient } from './API/client';
import { MockNavigationClient } from './API/mock';
import { Site } from './API/http';
import type { GroupDragProps, GroupWithSites } from './types';
import GroupCard from './components/GroupCard';
import SiteCard from './components/SiteCard';
import VirtualizedGroupList, {
  VirtualizedGroupListHandle,
} from './components/VirtualizedGroupList';
import LoadingSkeleton from './components/LoadingSkeleton';
import EmptyState from './components/EmptyState';
import WorkspaceHeader from './components/WorkspaceHeader';
import { sanitizeCSS, isSecureUrl, extractDomain } from './utils/url';
import { SearchResultItem } from './utils/search';
import { useAuth, type BootstrapPayload } from './hooks/useAuth';
import { useData } from './hooks/useData';
import { useWorkspacePreferences } from './hooks/useWorkspacePreferences';
import { useCloudFavorites } from './hooks/useCloudFavorites';
import { useSearchShortcut } from './hooks/useSearchShortcut';
import { readLastScope, readSnapshot, writeSnapshot } from './utils/cache';
import { getRecentSiteIds } from './utils/recent';
import AppLayout from './components/Layout/AppLayout';
import Sidebar from './components/Layout/Sidebar';
import TopBar from './components/Layout/TopBar';
import QuickAccessBar from './components/QuickAccessBar';
import './App.css';

// 按需懒加载：拖拽排序器、登录页、搜索面板及各类编辑/管理弹窗，彻底从首屏主包剥离
const SortableGroupList = lazy(() => import('./components/SortableGroupList'));
const LoginForm = lazy(() => import('./components/LoginForm'));
const SearchDialog = lazy(() => import('./components/SearchDialog'));
const AddGroupDialog = lazy(() => import('./components/AddGroupDialog'));
const AddSiteDialog = lazy(() => import('./components/AddSiteDialog'));
const ImportDataDialog = lazy(() => import('./components/ImportDataDialog'));
const ShortcutsDialog = lazy(() => import('./components/ShortcutsDialog'));
const SiteSettingsModal = lazy(() => import('./components/SiteSettingsModal'));
const LinkChecker = lazy(() => import('./components/NewFeatures/LinkChecker'));
const BookmarkletGuide = lazy(() => import('./components/NewFeatures/BookmarkletGuide'));
const BookmarkletAddPanel = lazy(() => import('./components/NewFeatures/BookmarkletAddPanel'));
const BatchMoveDialog = lazy(() => import('./components/NewFeatures/BatchMoveDialog'));
const EnhancedSettings = lazy(() => import('./components/NewFeatures/EnhancedSettings'));
const PerformanceMonitor = lazy(() => import('./components/PerformanceMonitor'));
const DebugLog = lazy(() => import('./components/NewFeatures/DebugLog'));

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
} from '@mui/material';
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
  'site.glassEffect': 'false',
  'site.particlesEnabled': 'false',
  'site.backgroundBlur': 'false',
  'site.cardAnimation': 'false',
  'site.smoothScroll': 'false',
  'site.reduceMotion': 'false',
  'site.compactMode': 'false',
  'site.lazyLoadImages': 'false',
  'site.imageCache': 'false',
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

  // ========== 本地偏好（主题 / 布局密度 / 排序 / 内外网模式 / 侧栏固定 / 诊断面板） ==========
  const {
    themePreference,
    darkMode,
    toggleTheme,
    layoutMode,
    handleLayoutChange,
    siteSortOrder,
    handleSiteSortChange,
    networkMode,
    toggleNetworkMode,
    sidebarPinned,
    toggleSidebarPinned,
    devOptions,
    handleDevOptionChange,
  } = useWorkspacePreferences();

  // ========== 最近访问记录 ==========
  const [recentSiteIds, setRecentSiteIds] = useState<number[]>(() => getRecentSiteIds());

  const handleSiteVisit = useCallback((siteId: number) => {
    setRecentSiteIds((prev) => [siteId, ...prev.filter((id) => id !== siteId)].slice(0, 8));
  }, []);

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

  // ========== 云端 + 本地收藏同步 ==========
  const { favoriteIds, toggleFavorite } = useCloudFavorites({
    api,
    isAuthenticated,
    isAuthChecking,
    configs,
    setConfigs,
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

  // 选中分组自动展开 & 全部折叠/展开信号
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

  // 回到顶部悬浮按钮显隐
  const [showBackToTop, setShowBackToTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const virtualGroupListRef = useRef<VirtualizedGroupListHandle>(null);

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

  const handleReorderGroups = useCallback(
    async (reorderedGroups: GroupWithSites[]) => {
      if (groupOrderUpdateLockRef.current) return;
      const previousGroups = groups;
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

  // 搜索框总开关 + 访客开关
  const showSearchBox =
    effectiveConfigs['site.searchBoxEnabled'] !== 'false' &&
    (isAuthenticated || effectiveConfigs['site.searchBoxGuestEnabled'] !== 'false');

  const handleOpenSearch = useCallback(() => {
    if (showSearchBox) {
      setOpenSearch(true);
    }
  }, [showSearchBox]);

  useSearchShortcut(handleOpenSearch);

  // 派生集合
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

  useEffect(() => {
    if (isFavoritesView && favoriteSites.length === 0) {
      setIsFavoritesView(false);
    }
  }, [isFavoritesView, favoriteSites.length]);

  const activeGroup = useMemo(
    () => (activeGroupId === null ? null : groups.find((g) => g.id === activeGroupId) || null),
    [activeGroupId, groups]
  );

  const currentViewLabel = useMemo(() => {
    if (isFavoritesView) return '我的收藏';
    if (activeGroupId === null) return '全部站点';
    return activeGroup?.name || '导航分组';
  }, [isFavoritesView, activeGroupId, activeGroup]);

  // 自动分组
  const handleAutoGroup = useCallback(async (): Promise<string> => {
    try {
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

  // ========== 对话框状态 ==========
  const [openAddGroup, setOpenAddGroup] = useState(false);
  const [openAddSite, setOpenAddSite] = useState(false);
  const [addSiteTargetGroupId, setAddSiteTargetGroupId] = useState<number | null>(null);
  const [openImport, setOpenImport] = useState(false);

  const handleOpenAddGroup = useCallback(() => setOpenAddGroup(true), []);
  const handleCloseAddGroup = useCallback(() => setOpenAddGroup(false), []);
  const handleOpenAddSite = useCallback((groupId: number) => {
    setAddSiteTargetGroupId(groupId);
    setOpenAddSite(true);
  }, []);
  const handleCloseAddSite = useCallback(() => setOpenAddSite(false), []);
  const handleOpenImport = useCallback(() => setOpenImport(true), []);
  const handleCloseImport = useCallback(() => setOpenImport(false), []);

  // 全局单键快捷键：t 切主题 / e 布局管理 / n 新增站点 / ? 快捷键面板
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

  const renderGroupCard = useCallback(
    (group: GroupWithSites, groupDragProps?: GroupDragProps) => (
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
        siteSortOrder={siteSortOrder}
        recentSiteIds={recentSiteIds}
        groupDragProps={groupDragProps}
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
      siteSortOrder,
      recentSiteIds,
    ]
  );

  const handleExportHtmlBookmarks = useCallback(async () => {
    const { exportBookmarksToHtml } = await import('./utils/bookmarkParser');
    const html = exportBookmarksToHtml(groups, effectiveConfigs['site.name'] || 'NaviHive');
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `导航站书签_${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    setToastMessage('已导出浏览器通用 HTML 书签');
    setToastOpen(true);
  }, [groups, effectiveConfigs]);

  const [openLinkChecker, setOpenLinkChecker] = useState(false);
  const [openBookmarklet, setOpenBookmarklet] = useState(false);
  const [openBatchMove, setOpenBatchMove] = useState(false);
  const [openEnhancedSettings, setOpenEnhancedSettings] = useState(false);
  const [editingSiteFromChecker, setEditingSiteFromChecker] = useState<Site | null>(null);

  const [bookmarkletData, setBookmarkletData] = useState<{
    title: string;
    url: string;
    icon: string;
    description: string;
  } | null>(null);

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

  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('navihive-updates');
      channel.onmessage = (event) => {
        if (event.data?.type === 'bookmark-added' || event.data?.type === 'data-changed') {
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

  const isFirstVisibleRef = useRef(true);
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (isFirstVisibleRef.current) {
          isFirstVisibleRef.current = false;
          return;
        }
        fetchData({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [fetchData]);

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
          <Suspense fallback={<CircularProgress size={40} />}>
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
          </Suspense>
        </Box>
      </ThemeProvider>
    );
  }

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
        sidebarPinned={sidebarPinned}
        sidebar={
          <Sidebar
            groups={groups}
            activeGroupId={activeGroupId}
            isFavoritesView={isFavoritesView}
            favoriteCount={favoriteSites.length}
            isAuthenticated={isAuthenticated}
            viewMode={isAuthenticated ? 'authenticated' : 'readonly'}
            isGuestMode={isGuestMode}
            pinned={sidebarPinned}
            onTogglePin={toggleSidebarPinned}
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
            onExportHtml={() => void handleExportHtmlBookmarks()}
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
          <WorkspaceHeader
            hideHero={hideHero}
            siteName={effectiveConfigs['site.name']}
            currentViewLabel={currentViewLabel}
            isFavoritesView={isFavoritesView}
            activeGroupId={activeGroupId}
            activeGroupSiteCount={activeGroup?.sites.length || 0}
            isAuthenticated={isAuthenticated}
            isEditMode={layoutViewMode === 'edit'}
            groupCount={groups.length}
            siteCount={allSites.length}
            favoriteCount={favoriteSites.length}
            showSearchBox={showSearchBox}
            layoutMode={layoutMode}
            siteSortOrder={siteSortOrder}
            allCollapsed={allCollapsed}
            onOpenSearch={handleOpenSearch}
            onLayoutChange={handleLayoutChange}
            onSiteSortChange={handleSiteSortChange}
            onToggleCollapseAll={handleToggleCollapseAll}
            onOpenShortcuts={() => setOpenShortcuts(true)}
          />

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
            <Box sx={{ '& > *': { mb: 3 }, minHeight: '100px' }}>
              {layoutViewMode === 'edit' && !activeGroupId && sortMode === SortMode.None ? (
                <Suspense fallback={null}>
                  <SortableGroupList
                    groups={groups}
                    isGroupOrderUpdating={isGroupOrderUpdating}
                    onReorderGroups={(reordered) => void handleReorderGroups(reordered)}
                    renderGroup={renderGroupCard}
                  />
                </Suspense>
              ) : !activeGroupId && layoutViewMode !== 'edit' ? (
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

          {/* 全部对话框按需懒加载 + 条件挂载，零首屏 JS 负担 */}
          <Suspense fallback={null}>
            {openAddGroup && (
              <AddGroupDialog
                open={openAddGroup}
                defaultOrderNum={groups.length}
                onClose={handleCloseAddGroup}
                onCreate={handleCreateGroup}
                onError={handleError}
              />
            )}

            {openAddSite && (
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
            )}

            {openImport && (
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
            )}

            {openShortcuts && (
              <ShortcutsDialog
                open={openShortcuts}
                isAuthenticated={isAuthenticated}
                onClose={() => setOpenShortcuts(false)}
              />
            )}

            {openSearch && (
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
            )}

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

      <Suspense fallback={null}>
        {(devOptions.fps || import.meta.env.VITE_SHOW_PERF === 'true') && <PerformanceMonitor />}
        {devOptions.log && <DebugLog />}
      </Suspense>
    </ThemeProvider>
  );
}

export default App;
