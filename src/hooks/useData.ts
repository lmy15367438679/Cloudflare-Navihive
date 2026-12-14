// src/hooks/useData.ts
import { useState, useCallback, useRef, useEffect } from 'react';
import { Site, Group, GroupWithSites, ExportData } from '../API/http';
import { NavigationClient } from '../API/client';
import { MockNavigationClient } from '../API/mock';

interface UseDataOptions {
  api: NavigationClient | MockNavigationClient;
  onError: (message: string) => void;
  /** SWR 本地快照初始数据（有值时首帧跳过骨架屏） */
  initialGroups?: GroupWithSites[] | null;
}

interface FetchDataOptions {
  /** 静默刷新：已有数据时不触发骨架屏，避免整页重绘闪烁 */
  silent?: boolean;
}

export interface PendingUndo {
  label: string;
  undo: () => void;
}

interface PendingDeleteJob {
  timer: ReturnType<typeof setTimeout>;
  commit: () => Promise<void>;
  restore: () => void;
}

const UNDO_DELAY_MS = 5000;

export function useData({ api, onError, initialGroups }: UseDataOptions) {
  const hasInitial = Array.isArray(initialGroups) && initialGroups.length > 0;
  const [groups, setGroups] = useState<GroupWithSites[]>(initialGroups ?? []);
  const [loading, setLoading] = useState(!hasInitial);
  const [error, setError] = useState<string | null>(null);
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);

  const hasDataRef = useRef(hasInitial);
  const groupsRef = useRef<GroupWithSites[]>(groups);
  groupsRef.current = groups;
  const pendingJobRef = useRef<PendingDeleteJob | null>(null);

  // 组件卸载时立刻提交待确认的删除任务，避免刷新页面丢失删除操作
  useEffect(() => {
    return () => {
      const job = pendingJobRef.current;
      if (job) {
        clearTimeout(job.timer);
        pendingJobRef.current = null;
        void job.commit();
      }
    };
  }, []);

  const flushPendingDelete = useCallback(async () => {
    const job = pendingJobRef.current;
    if (!job) return;
    clearTimeout(job.timer);
    pendingJobRef.current = null;
    setPendingUndo(null);
    await job.commit();
  }, []);

  const dismissUndo = useCallback(() => {
    void flushPendingDelete();
  }, [flushPendingDelete]);

  const hydrateGroups = useCallback((nextGroups: GroupWithSites[]) => {
    hasDataRef.current = true;
    setGroups(nextGroups);
    setLoading(false);
    setError(null);
  }, []);

  const fetchData = useCallback(
    async (options?: FetchDataOptions) => {
      const silent = options?.silent ?? false;
      try {
        setError(null);
        if (!silent || !hasDataRef.current) {
          setLoading(true);
        }
        const groupsWithSites = await api.getGroupsWithSites();
        hasDataRef.current = true;
        setGroups(groupsWithSites);
      } catch (err) {
        const message = err instanceof Error ? err.message : '未知错误';
        onError('加载数据失败: ' + message);
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [api, onError]
  );

  // 更新站点（乐观更新：立即反映到界面，失败自动回滚）
  const handleSiteUpdate = useCallback(
    async (updatedSite: Site) => {
      if (!updatedSite.id) return;
      const previous = groupsRef.current;
      setGroups((curr) =>
        curr.map((g) => {
          const withoutSite = g.sites.filter((s) => s.id !== updatedSite.id);
          if (g.id === updatedSite.group_id) {
            const existsInGroup = g.sites.some((s) => s.id === updatedSite.id);
            const nextSites = existsInGroup
              ? g.sites.map((s) => (s.id === updatedSite.id ? { ...s, ...updatedSite } : s))
              : [...withoutSite, updatedSite];
            return { ...g, sites: nextSites };
          }
          return withoutSite.length !== g.sites.length ? { ...g, sites: withoutSite } : g;
        })
      );

      try {
        await api.updateSite(updatedSite.id, updatedSite);
        await fetchData({ silent: true });
      } catch (err) {
        setGroups(previous);
        onError('更新站点失败: ' + (err as Error).message);
      }
    },
    [api, fetchData, onError]
  );

  // 删除站点（乐观删除 + 5 秒可撤销 Toast）
  const handleSiteDelete = useCallback(
    async (siteId: number) => {
      await flushPendingDelete();

      const previous = groupsRef.current;
      let deletedName = '站点';
      for (const g of previous) {
        const found = g.sites.find((s) => s.id === siteId);
        if (found) {
          deletedName = found.name;
          break;
        }
      }

      setGroups((curr) =>
        curr.map((g) => ({
          ...g,
          sites: g.sites.filter((s) => s.id !== siteId),
        }))
      );

      const commit = async () => {
        try {
          await api.deleteSite(siteId);
        } catch (err) {
          setGroups(previous);
          onError('删除站点失败: ' + (err as Error).message);
        }
      };

      const restore = () => {
        setGroups(previous);
      };

      const timer = setTimeout(() => {
        pendingJobRef.current = null;
        setPendingUndo(null);
        void commit();
      }, UNDO_DELAY_MS);

      pendingJobRef.current = { timer, commit, restore };
      setPendingUndo({
        label: `已删除站点「${deletedName}」`,
        undo: () => {
          const job = pendingJobRef.current;
          if (job) {
            clearTimeout(job.timer);
            pendingJobRef.current = null;
            job.restore();
          }
          setPendingUndo(null);
        },
      });
    },
    [api, flushPendingDelete, onError]
  );

  // 快速移动站点到其他分组（乐观移动）
  const handleMoveGroup = useCallback(
    async (siteId: number, targetGroupId: number) => {
      const previous = groupsRef.current;
      let movedSite: Site | null = null;
      for (const g of previous) {
        const found = g.sites.find((s) => s.id === siteId);
        if (found) {
          movedSite = { ...found, group_id: targetGroupId };
          break;
        }
      }

      if (movedSite) {
        const nextSite = movedSite;
        setGroups((curr) =>
          curr.map((g) => {
            const filtered = g.sites.filter((s) => s.id !== siteId);
            if (g.id === targetGroupId) {
              return { ...g, sites: [...filtered, nextSite] };
            }
            return filtered.length !== g.sites.length ? { ...g, sites: filtered } : g;
          })
        );
      }

      try {
        await api.moveSiteToGroup(siteId, targetGroupId);
        await fetchData({ silent: true });
      } catch (err) {
        setGroups(previous);
        onError('移动站点失败: ' + (err as Error).message);
      }
    },
    [api, fetchData, onError]
  );

  // 更新分组（乐观更新）
  const handleGroupUpdate = useCallback(
    async (updatedGroup: Group) => {
      if (!updatedGroup.id) return;
      const previous = groupsRef.current;
      setGroups((curr) =>
        curr.map((g) => (g.id === updatedGroup.id ? { ...g, ...updatedGroup } : g))
      );

      try {
        await api.updateGroup(updatedGroup.id, updatedGroup);
        await fetchData({ silent: true });
      } catch (err) {
        setGroups(previous);
        onError('更新分组失败: ' + (err as Error).message);
      }
    },
    [api, fetchData, onError]
  );

  // 删除分组（乐观删除 + 5 秒可撤销 Toast）
  const handleGroupDelete = useCallback(
    async (groupId: number) => {
      await flushPendingDelete();

      const previous = groupsRef.current;
      const target = previous.find((g) => g.id === groupId);
      const deletedName = target?.name || '分组';

      setGroups((curr) => curr.filter((g) => g.id !== groupId));

      const commit = async () => {
        try {
          await api.deleteGroup(groupId);
        } catch (err) {
          setGroups(previous);
          onError('删除分组失败: ' + (err as Error).message);
        }
      };

      const restore = () => {
        setGroups(previous);
      };

      const timer = setTimeout(() => {
        pendingJobRef.current = null;
        setPendingUndo(null);
        void commit();
      }, UNDO_DELAY_MS);

      pendingJobRef.current = { timer, commit, restore };
      setPendingUndo({
        label: `已删除分组「${deletedName}」`,
        undo: () => {
          const job = pendingJobRef.current;
          if (job) {
            clearTimeout(job.timer);
            pendingJobRef.current = null;
            job.restore();
          }
          setPendingUndo(null);
        },
      });
    },
    [api, flushPendingDelete, onError]
  );

  // 创建分组
  const handleCreateGroup = useCallback(
    async (group: Group) => {
      try {
        await api.createGroup(group);
        await fetchData({ silent: true });
      } catch (err) {
        onError('创建分组失败: ' + (err as Error).message);
      }
    },
    [api, fetchData, onError]
  );

  // 创建站点
  const handleCreateSite = useCallback(
    async (site: Site) => {
      try {
        await api.createSite(site);
        await fetchData({ silent: true });
      } catch (err) {
        onError('创建站点失败: ' + (err as Error).message);
      }
    },
    [api, fetchData, onError]
  );

  // 导出数据（保留分组 is_public，并用 Blob 下载避免大数据量触发 data: URI 长度限制）
  const handleExportData = useCallback(
    async (currentGroups: GroupWithSites[], configs: Record<string, string>) => {
      try {
        const allSites: Site[] = [];
        currentGroups.forEach((group) => {
          if (group.sites && group.sites.length > 0) {
            allSites.push(...group.sites);
          }
        });

        const exportData: ExportData = {
          groups: currentGroups.map((group) => ({
            id: group.id,
            name: group.name,
            order_num: group.order_num,
            is_public: group.is_public ?? 1,
          })),
          sites: allSites,
          configs,
          version: '1.0',
          exportDate: new Date().toISOString(),
        };

        const dataStr = JSON.stringify(exportData, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8' });
        const blobUrl = URL.createObjectURL(blob);
        const exportFileName = `导航站备份_${new Date().toISOString().slice(0, 10)}.json`;

        const linkElement = document.createElement('a');
        linkElement.href = blobUrl;
        linkElement.download = exportFileName;
        document.body.appendChild(linkElement);
        linkElement.click();
        document.body.removeChild(linkElement);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      } catch (err) {
        onError('导出数据失败: ' + (err instanceof Error ? err.message : '未知错误'));
      }
    },
    [onError]
  );

  // 导入数据
  const handleImportData = useCallback(
    async (importFile: File): Promise<{ success: boolean; message?: string }> => {
      try {
        const fileReader = new FileReader();

        return new Promise((resolve, reject) => {
          fileReader.onload = async (e) => {
            try {
              if (!e.target?.result) {
                throw new Error('读取文件失败');
              }

              const importData = JSON.parse(e.target.result as string);

              if (!importData.groups || !Array.isArray(importData.groups)) {
                throw new Error('导入文件格式错误：缺少分组数据');
              }
              if (!importData.sites || !Array.isArray(importData.sites)) {
                throw new Error('导入文件格式错误：缺少站点数据');
              }
              if (!importData.configs || typeof importData.configs !== 'object') {
                throw new Error('导入文件格式错误：缺少配置数据');
              }

              const result = await api.importData(importData);

              if (!result.success) {
                throw new Error(result.error || '导入失败');
              }

              const stats = result.stats;
              let summary = '导入成功！';
              if (stats) {
                summary = [
                  `导入成功！`,
                  `分组：发现${stats.groups.total}个，新建${stats.groups.created}个，合并${stats.groups.merged}个`,
                  `卡片：发现${stats.sites.total}个，新建${stats.sites.created}个，更新${stats.sites.updated}个，跳过${stats.sites.skipped}个`,
                ].join('\n');
              }

              await fetchData({ silent: true });
              resolve({ success: true, message: summary });
            } catch (err) {
              reject(err);
            }
          };

          fileReader.onerror = () => {
            reject(new Error('读取文件失败'));
          };

          fileReader.readAsText(importFile, 'UTF-8');
        });
      } catch (err) {
        onError('导入数据失败: ' + (err instanceof Error ? err.message : '未知错误'));
        return { success: false };
      }
    },
    [api, fetchData, onError]
  );

  return {
    groups,
    setGroups,
    hydrateGroups,
    loading,
    setLoading,
    error,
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
  };
}
