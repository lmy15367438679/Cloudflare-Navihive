// src/hooks/useAuth.ts
import { useState, useCallback } from 'react';
import { NavigationClient } from '../API/client';
import { MockNavigationClient } from '../API/mock';
import type { GroupWithSites } from '../API/http';
import { clearSnapshot, readLastScope, readSnapshot, type CacheScope } from '../utils/cache';

type ViewMode = 'readonly' | 'edit';

export interface BootstrapPayload {
  groups: GroupWithSites[] | null;
  configs: Record<string, string> | null;
  scope: CacheScope;
}

interface UseAuthOptions {
  api: NavigationClient | MockNavigationClient;
  onLoginSuccess?: () => Promise<void>;
  onLogout?: () => Promise<void>;
  onBootstrapData?: (payload: BootstrapPayload) => void;
}

// 游客模式的会话标记：游客进入后写 localStorage，刷新后不再弹登录墙（纯前端状态，不生成 token）
const GUEST_MODE_KEY = 'navihive_guest_mode';

function readGuestMode(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(GUEST_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeGuestMode(active: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (active) localStorage.setItem(GUEST_MODE_KEY, '1');
    else localStorage.removeItem(GUEST_MODE_KEY);
  } catch {
    // localStorage 不可用（隐私模式等）时静默失败，游客会话仅保留在内存中
  }
}

export function useAuth({ api, onLoginSuccess, onLogout, onBootstrapData }: UseAuthOptions) {
  // SWR 首屏直出：若本地存在同会话快照，首帧跳过全屏转圈直接展示，后台用 /api/bootstrap 校验刷新
  const initialScope = readLastScope();
  const hasInitialSnapshot = Boolean(initialScope && readSnapshot(initialScope));

  const [isAuthChecking, setIsAuthChecking] = useState(!hasInitialSnapshot);
  const [isAuthRequired, setIsAuthRequired] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(
    hasInitialSnapshot && initialScope === 'admin'
  );
  const [guestAvailable, setGuestAvailable] = useState(false); // 是否允许游客访问公开内容
  const [isGuestMode, setIsGuestMode] = useState(
    hasInitialSnapshot && initialScope === 'guest' && readGuestMode()
  );
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(
    hasInitialSnapshot && initialScope === 'admin' ? 'edit' : 'readonly'
  );

  // 单次 RTT 初始化：优先调用 /api/bootstrap 合并鉴权、分组站点与配置
  const checkAuthStatus = useCallback(async () => {
    try {
      if (!hasInitialSnapshot) {
        setIsAuthChecking(true);
      }

      const boot = await api.bootstrap();
      const { enabled, guestAvailable: canGuest, authenticated } = boot.auth;

      if (!enabled) {
        // 未启用认证：所有人均为可编辑模式
        setIsAuthenticated(true);
        setIsAuthRequired(false);
        setGuestAvailable(false);
        setIsGuestMode(false);
        setViewMode('edit');
        writeGuestMode(false);
        onBootstrapData?.({ groups: boot.groups, configs: boot.configs, scope: 'admin' });
        return;
      }

      if (authenticated) {
        setIsAuthenticated(true);
        setIsAuthRequired(false);
        setGuestAvailable(false);
        setIsGuestMode(false);
        setViewMode('edit');
        writeGuestMode(false);
        onBootstrapData?.({ groups: boot.groups, configs: boot.configs, scope: 'admin' });
      } else {
        // 未认证（可能是游客或需要登录）：立即清理管理员缓存防止私密数据残留
        clearSnapshot('admin');
        setIsAuthenticated(false);
        setGuestAvailable(canGuest);

        const guestModeActive = readGuestMode();
        if (!canGuest) {
          writeGuestMode(false);
          clearSnapshot('guest');
        }
        const isRestoredGuest = guestModeActive && canGuest;
        const requiresLogin = !isRestoredGuest;

        setIsGuestMode(isRestoredGuest);
        setIsAuthRequired(requiresLogin);
        setViewMode('readonly');

        if (!requiresLogin) {
          onBootstrapData?.({ groups: boot.groups, configs: boot.configs, scope: 'guest' });
        }
      }
    } catch {
      // 网络异常或旧版后端无 /api/bootstrap 时的兜底路径
      try {
        const result = await api.checkAuthStatus();
        if (!result) {
          clearSnapshot('admin');
          setIsAuthenticated(false);
          const authConfig = await api.getAuthConfig();
          setGuestAvailable(authConfig.enabled && authConfig.guestAvailable);
          const guestModeActive = readGuestMode();
          const isRestoredGuest =
            guestModeActive && authConfig.enabled && authConfig.guestAvailable;
          const requiresLogin = authConfig.enabled && !isRestoredGuest;
          setIsGuestMode(isRestoredGuest);
          setIsAuthRequired(requiresLogin);
          setViewMode('readonly');
          if (!requiresLogin) {
            await onLoginSuccess?.();
          }
        } else {
          setIsAuthenticated(true);
          setIsAuthRequired(false);
          setGuestAvailable(false);
          setIsGuestMode(false);
          setViewMode('edit');
          writeGuestMode(false);
          await onLoginSuccess?.();
        }
      } catch {
        setIsAuthenticated(false);
        setIsAuthRequired(false);
        setGuestAvailable(false);
        setIsGuestMode(false);
        setViewMode('readonly');
      }
    } finally {
      setIsAuthChecking(false);
    }
  }, [api, hasInitialSnapshot, onBootstrapData, onLoginSuccess]);

  // 游客登录：在站点启用认证但开放公开内容时，以游客身份浏览公开分组/站点
  const handleGuestLogin = useCallback(async () => {
    try {
      setLoginLoading(true);
      setLoginError(null);

      const authConfig = await api.getAuthConfig();
      const canGuestAccess = authConfig.enabled && authConfig.guestAvailable;

      if (!canGuestAccess) {
        setLoginError('当前站点未开放游客访问');
        return false;
      }

      setIsAuthenticated(false);
      setIsAuthRequired(false);
      setGuestAvailable(true);
      setIsGuestMode(true);
      setViewMode('readonly');
      writeGuestMode(true);
      await onLoginSuccess?.();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : '游客访问失败';
      setLoginError(message);
      return false;
    } finally {
      setLoginLoading(false);
    }
  }, [api, onLoginSuccess]);

  const handleLogin = useCallback(
    async (username: string, password: string, rememberMe: boolean = false) => {
      try {
        setLoginLoading(true);
        setLoginError(null);

        const loginResponse = await api.login(username, password, rememberMe);

        if (loginResponse?.success) {
          setIsAuthenticated(true);
          setIsAuthRequired(false);
          setGuestAvailable(false);
          setIsGuestMode(false);
          setViewMode('edit');
          writeGuestMode(false);
          await onLoginSuccess?.();
        } else {
          const message = loginResponse?.message || '用户名或密码错误';
          setLoginError(message);
          setIsAuthenticated(false);
          setViewMode('readonly');
          return false;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误';
        setLoginError(message);
        setIsAuthenticated(false);
        setViewMode('readonly');
        return false;
      } finally {
        setLoginLoading(false);
      }
      return true;
    },
    [api, onLoginSuccess]
  );

  const handleLogout = useCallback(async () => {
    await api.logout();
    clearSnapshot('admin');
    writeGuestMode(false);
    setIsAuthenticated(false);
    setIsGuestMode(false);
    const authConfig = await api.getAuthConfig();
    setIsAuthRequired(authConfig.enabled);
    setGuestAvailable(authConfig.enabled && authConfig.guestAvailable);
    setViewMode('readonly');
    if (!authConfig.enabled) {
      await onLogout?.();
    }
  }, [api, onLogout]);

  return {
    isAuthChecking,
    isAuthRequired,
    setIsAuthRequired,
    isAuthenticated,
    guestAvailable,
    isGuestMode,
    loginError,
    loginLoading,
    viewMode,
    setViewMode,
    checkAuthStatus,
    handleLogin,
    handleGuestLogin,
    handleLogout,
  };
}
