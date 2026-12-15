import {
  useState,
  useCallback,
  useEffect,
  useRef,
  cloneElement,
  isValidElement,
  lazy,
  Suspense,
} from 'react';
import { Box, Drawer } from '@mui/material';
import type { ReactNode } from 'react';
import { OPEN_MOBILE_DRAWER_EVENT, requestSearchFocus } from '../../hooks/useSearchShortcut';

const ParticlesBackground = lazy(() => import('../Effects/ParticlesBackground'));

interface AppLayoutProps {
  sidebar: ReactNode;
  topBar: ReactNode;
  children: ReactNode;
  backgroundImage?: string;
  backgroundOpacity?: string;
  /** 背景图虚化（site.backgroundBlur） */
  backgroundBlur?: boolean;
  /** 粒子背景（site.particlesEnabled） */
  particles?: boolean;
  /** 桌面端是否固定侧边栏到左侧（false 时采用边缘自动滑出弹出式侧栏） */
  sidebarPinned?: boolean;
}

export default function AppLayout({
  sidebar,
  topBar,
  children,
  backgroundImage,
  backgroundOpacity = '0.15',
  backgroundBlur = false,
  particles = false,
  sidebarPinned = false,
}: AppLayoutProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [desktopPeekOpen, setDesktopPeekOpen] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; fromEdge: boolean } | null>(null);

  const handleMobileMenuOpen = useCallback(() => setMobileDrawerOpen(true), []);
  const handleMobileMenuClose = useCallback(() => setMobileDrawerOpen(false), []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openPeek = useCallback(() => {
    clearCloseTimer();
    setDesktopPeekOpen(true);
  }, [clearCloseTimer]);

  const scheduleClosePeek = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setDesktopPeekOpen(false);
    }, 240);
  }, [clearCloseTimer]);

  const closePeekImmediately = useCallback(() => {
    clearCloseTimer();
    setDesktopPeekOpen(false);
  }, [clearCloseTimer]);

  useEffect(() => {
    if (sidebarPinned) {
      clearCloseTimer();
      setDesktopPeekOpen(false);
    }
  }, [sidebarPinned, clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  // 快捷键（⌘K / Ctrl+K / /）在移动端同样要能唤出搜索
  useEffect(() => {
    const onOpenDrawer = () => {
      if (window.matchMedia('(min-width:900px)').matches) return;
      setMobileDrawerOpen(true);
      requestSearchFocus();
    };
    window.addEventListener(OPEN_MOBILE_DRAWER_EVENT, onOpenDrawer);
    return () => window.removeEventListener(OPEN_MOBILE_DRAWER_EVENT, onOpenDrawer);
  }, []);

  // 移动端边缘左/右滑手势开关抽屉（仅 < 900px 生效）
  useEffect(() => {
    const onTouchStart = (e: TouchEvent) => {
      if (window.matchMedia('(min-width:900px)').matches) return;
      const touch = e.touches[0];
      if (!touch) return;
      touchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        fromEdge: touch.clientX <= 24,
      };
    };

    const onTouchEnd = (e: TouchEvent) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || window.matchMedia('(min-width:900px)').matches) return;
      const touch = e.changedTouches[0];
      if (!touch) return;

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) <= Math.abs(dy) * 1.5) return;

      if (!mobileDrawerOpen && start.fromEdge && dx > 50) {
        setMobileDrawerOpen(true);
      } else if (mobileDrawerOpen && dx < -50) {
        setMobileDrawerOpen(false);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [mobileDrawerOpen]);

  const handleDesktopSidebarToggle = useCallback(() => {
    clearCloseTimer();
    setDesktopPeekOpen((prev) => !prev);
  }, [clearCloseTimer]);

  const topBarWithControls = isValidElement(topBar)
    ? cloneElement(
        topBar as React.ReactElement<{
          onMobileMenuOpen?: () => void;
          sidebarPinned?: boolean;
          onDesktopSidebarToggle?: () => void;
        }>,
        {
          onMobileMenuOpen: handleMobileMenuOpen,
          sidebarPinned,
          onDesktopSidebarToggle: handleDesktopSidebarToggle,
        }
      )
    : topBar;

  const sidebarForDesktop = isValidElement(sidebar)
    ? cloneElement(
        sidebar as React.ReactElement<{
          onSidebarCollapse?: () => void;
          pinned?: boolean;
          isMobileDrawer?: boolean;
        }>,
        {
          onSidebarCollapse: sidebarPinned ? undefined : closePeekImmediately,
          pinned: sidebarPinned,
          isMobileDrawer: false,
        }
      )
    : sidebar;

  const sidebarForDrawer = isValidElement(sidebar)
    ? cloneElement(
        sidebar as React.ReactElement<{
          onSidebarCollapse?: () => void;
          pinned?: boolean;
          isMobileDrawer?: boolean;
        }>,
        {
          onSidebarCollapse: handleMobileMenuClose,
          pinned: false,
          isMobileDrawer: true,
        }
      )
    : sidebar;

  const desktopSidebarMargin = sidebarPinned ? 'var(--sidebar-width)' : 0;
  const isDesktopSidebarVisible = sidebarPinned || desktopPeekOpen;

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: 'var(--color-canvas)',
        color: 'var(--text-primary)',
        position: 'relative',
      }}
    >
      {backgroundImage && (
        <Box
          sx={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundImage: `url(${backgroundImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
            zIndex: 0,
            willChange: 'transform',
            ...(backgroundBlur
              ? {
                  filter: 'blur(10px) scale(1.02)',
                }
              : {}),
            '&::before': {
              content: '""',
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: `rgba(0, 0, 0, ${1 - Number(backgroundOpacity)})`,
              backgroundImage:
                'linear-gradient(180deg, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.16) 45%, rgba(0, 0, 0, 0.38) 100%)',
              zIndex: 1,
            },
          }}
        />
      )}

      {particles && (
        <Suspense fallback={null}>
          <ParticlesBackground />
        </Suspense>
      )}

      <Box sx={{ ml: { xs: 0, md: desktopSidebarMargin }, transition: 'margin-left 200ms ease' }}>
        {topBarWithControls}
      </Box>

      {/* 桌面端左边缘自动弹出触发区（未固定且侧栏收起时启用，支持鼠标滑入与拖拽悬停） */}
      <Box
        aria-hidden='true'
        onMouseEnter={openPeek}
        onDragEnter={openPeek}
        onDragOver={openPeek}
        sx={{
          display: { xs: 'none', md: 'flex' },
          position: 'fixed',
          left: 0,
          top: 0,
          bottom: 0,
          width: 18,
          zIndex: 1205,
          alignItems: 'center',
          pointerEvents: isDesktopSidebarVisible ? 'none' : 'auto',
          opacity: isDesktopSidebarVisible ? 0 : 1,
          transition: 'opacity 160ms ease',
          '&:hover .edge-indicator': {
            width: 6,
            height: 72,
            bgcolor: 'var(--color-accent)',
            boxShadow: '0 0 12px var(--color-accent-muted)',
          },
        }}
      >
        <Box
          className='edge-indicator'
          sx={{
            width: 4,
            height: 48,
            borderRadius: '0 4px 4px 0',
            bgcolor: 'color-mix(in srgb, var(--color-accent) 48%, var(--color-border-strong))',
            transition: 'all 160ms ease',
          }}
        />
      </Box>

      {/* 桌面端侧边栏：固定或边缘滑出浮层（GPU transform 滑动，主内容不抖动） */}
      <Box
        onMouseEnter={() => {
          if (!sidebarPinned) openPeek();
        }}
        onMouseLeave={() => {
          if (!sidebarPinned) scheduleClosePeek();
        }}
        onDragOver={() => {
          if (!sidebarPinned) openPeek();
        }}
        onDrop={() => {
          if (!sidebarPinned) scheduleClosePeek();
        }}
        sx={{
          display: { xs: 'none', md: 'block' },
          position: 'fixed',
          inset: '0 auto 0 0',
          width: 'var(--sidebar-width)',
          zIndex: 1210,
          transform: isDesktopSidebarVisible ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: !sidebarPinned && desktopPeekOpen ? 'var(--shadow-lg)' : 'none',
        }}
      >
        {sidebarForDesktop}
      </Box>

      {/* 移动端抽屉 */}
      <Drawer
        anchor='left'
        open={mobileDrawerOpen}
        onClose={handleMobileMenuClose}
        sx={{ display: { xs: 'block', md: 'none' } }}
        PaperProps={{
          sx: {
            width: 280,
            bgcolor: 'var(--color-surface)',
            borderRight: '1px solid var(--color-border)',
          },
        }}
      >
        {sidebarForDrawer}
      </Drawer>

      <Box
        component='main'
        sx={{
          position: 'relative',
          zIndex: 2,
          ml: { xs: 0, md: desktopSidebarMargin },
          transition: 'margin-left 200ms ease',
          minHeight: 'calc(100vh - var(--topbar-height))',
        }}
      >
        {children}
      </Box>
    </Box>
  );
}
