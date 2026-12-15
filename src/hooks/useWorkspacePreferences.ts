import { useState, useEffect, useCallback } from 'react';
import type { ThemePreference } from '../components/ThemeToggle';

export type SiteSortOrder = 'custom' | 'recent' | 'name' | 'newest';
export type LayoutMode = 'grid' | 'list' | 'icons';
export type NetworkMode = 'external' | 'internal';

export interface DevOptionsState {
  fps: boolean;
  log: boolean;
}

const DEV_OPTIONS_KEY = 'navihive_dev_options';

export function useWorkspacePreferences() {
  // 主题偏好（三态：跟随系统 / 浅色 / 深色）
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

  // 布局密度（标准网格 / 紧凑列表 / 极简图标墙）
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(() => {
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
    (_e: React.MouseEvent<HTMLElement>, next: LayoutMode | null) => {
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

  // 浏览态站点排序
  const [siteSortOrder, setSiteSortOrder] = useState<SiteSortOrder>(() => {
    try {
      const saved = localStorage.getItem('navihive_site_sort_order');
      if (saved === 'recent' || saved === 'name' || saved === 'newest' || saved === 'custom') {
        return saved;
      }
    } catch {
      // 忽略存储不可用
    }
    return 'custom';
  });

  const handleSiteSortChange = useCallback((next: SiteSortOrder) => {
    setSiteSortOrder(next);
    try {
      localStorage.setItem('navihive_site_sort_order', next);
    } catch {
      // 忽略存储不可用
    }
  }, []);

  // 内外网双链接模式
  const [networkMode, setNetworkMode] = useState<NetworkMode>(() => {
    try {
      return localStorage.getItem('navihive_network_mode') === 'internal' ? 'internal' : 'external';
    } catch {
      return 'external';
    }
  });

  const toggleNetworkMode = useCallback(() => {
    setNetworkMode((prev) => {
      const next: NetworkMode = prev === 'external' ? 'internal' : 'external';
      try {
        localStorage.setItem('navihive_network_mode', next);
      } catch {
        // 忽略存储不可用
      }
      return next;
    });
  }, []);

  // 桌面端侧栏固定开关（默认 false：采用左边缘自动滑出式侧栏）
  const [sidebarPinned, setSidebarPinned] = useState(() => {
    try {
      return localStorage.getItem('navihive_sidebar_pinned') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarPinned = useCallback(() => {
    setSidebarPinned((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('navihive_sidebar_pinned', String(next));
      } catch {
        // 忽略存储不可用
      }
      return next;
    });
  }, []);

  // 开发者本地诊断选项
  const [devOptions, setDevOptions] = useState<DevOptionsState>(() => {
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

  const handleDevOptionChange = useCallback((key: keyof DevOptionsState, value: boolean) => {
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

  return {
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
  };
}
