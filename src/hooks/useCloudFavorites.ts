import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { NavigationClient } from '../API/client';
import type { MockNavigationClient } from '../API/mock';

const CLOUD_FAVORITES_KEY = 'user.favoriteSiteIds';

interface UseCloudFavoritesOptions {
  api: NavigationClient | MockNavigationClient;
  isAuthenticated: boolean;
  isAuthChecking: boolean;
  configs: Record<string, string>;
  setConfigs: Dispatch<SetStateAction<Record<string, string>>>;
}

export function useCloudFavorites({
  api,
  isAuthenticated,
  isAuthChecking,
  configs,
  setConfigs,
}: UseCloudFavoritesOptions) {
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

  // 管理员登录后云端双向同步收藏列表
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
  }, [api, isAuthenticated, isAuthChecking, configs, setConfigs]);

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
    [api, isAuthenticated, setConfigs]
  );

  return { favoriteIds, toggleFavorite };
}
