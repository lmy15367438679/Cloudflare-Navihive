import {
  Group,
  Site,
  LoginResponse,
  ExportData,
  ImportResult,
  GroupWithSites,
  LinkCheckResult,
  BootstrapResponse,
  SiteMetadata,
} from './http';
// 模拟数据
const mockGroups: Group[] = [
  {
    id: 1,
    name: '常用工具',
    icon: '🛠️',
    order_num: 1,
    is_public: 1, // 公开分组
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
  {
    id: 2,
    name: '开发资源',
    icon: '💻',
    order_num: 2,
    is_public: 1, // 公开分组
    created_at: '2024-01-01T20:00:00Z',
    updated_at: '2024-01-01T30:00:00Z',
  },
  {
    id: 3,
    name: '私密分组',
    icon: '🔒',
    order_num: 3,
    is_public: 0, // 私密分组（仅管理员可见）
    created_at: '2024-01-01T40:00:00Z',
    updated_at: '2024-01-01T50:00:00Z',
  },
];

const mockSites: Site[] = [
  {
    id: 1,
    group_id: 1,
    name: 'Google',
    url: 'https://www.google.com',
    icon: 'https://img.zhengmi.org/file/1742480539412_微信图片_20240707011628.jpg',
    description: '搜索引擎',
    notes: '',
    order_num: 1,
    is_public: 1, // 公开站点
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
  {
    id: 2,
    group_id: 1,
    name: 'GitHub',
    url: 'https://github.com',
    icon: 'https://img.zhengmi.org/file/1742480539412_微信图片_20240707011628.jpg',
    description: '代码托管平台',
    notes: '',
    order_num: 2,
    is_public: 1, // 公开站点
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
  {
    id: 3,
    group_id: 1,
    name: '私密书签',
    url: 'https://private.example.com',
    icon: 'https://img.zhengmi.org/file/1742480539412_微信图片_20240707011628.jpg',
    description: '私密站点（仅管理员可见）',
    notes: '',
    order_num: 3,
    is_public: 0, // 私密站点
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
  {
    id: 4,
    group_id: 2,
    name: 'Stack Overflow',
    url: 'https://stackoverflow.com',
    icon: 'github.png',
    description: '技术问答社区',
    notes: '',
    order_num: 1,
    is_public: 1, // 公开站点
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
  {
    id: 5,
    group_id: 3,
    name: '内部工具',
    url: 'https://internal.example.com',
    icon: 'github.png',
    description: '公司内部工具',
    notes: '',
    order_num: 1,
    is_public: 1, // 公开站点（但属于私密分组）
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
];

// 添加模拟配置数据
const mockConfigs: Record<string, string> = {
  'site.title': '我的导航站',
  'site.name': '个人导航',
  'site.customCss': '',
  'site.glassEffect': 'false',
  // 与前端 DEFAULT_CONFIGS 保持一致
  'site.particlesEnabled': 'false',
  'site.backgroundBlur': 'false',
  'site.cardAnimation': 'false',
  'site.smoothScroll': 'false',
  'site.reduceMotion': 'false',
  'site.compactMode': 'false',
  'site.lazyLoadImages': 'false',
  'site.imageCache': 'false',
};

// 模拟API实现
export class MockNavigationClient {
  private token: string | null = null;
  public isAuthenticated: boolean = false; // 公开认证状态

  constructor() {
    // 从本地存储加载令牌
    if (typeof localStorage !== 'undefined') {
      this.token = localStorage.getItem('auth_token');
      this.isAuthenticated = !!this.token;
    }
  }

  // 检查是否已登录
  isLoggedIn(): boolean {
    return !!this.token;
  }

  // 设置认证令牌
  setToken(token: string): void {
    this.token = token;
    this.isAuthenticated = true;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('auth_token', token);
    }
  }

  // 清除认证令牌
  clearToken(): void {
    this.token = null;
    this.isAuthenticated = false;
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('auth_token');
    }
  }

  // 登录API
  async login(
    username: string,
    _password: string, // Mock 环境不验证密码，参数保留以保持接口一致
    rememberMe: boolean = false
  ): Promise<LoginResponse> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    // 模拟登录验证逻辑 - 在Mock环境中任何账号密码都能登录

    const token = btoa(`${username}:${new Date().getTime()}:${rememberMe}`);

    this.setToken(token);

    return {
      success: true,
      token: token,
      message: `登录成功(模拟环境)${rememberMe ? '，已记住登录状态' : ''}`,
    };
  }

  // 登出
  logout(): void {
    this.clearToken();
  }

  // 首屏聚合初始化（与真实 /api/bootstrap 接口保持一致）
  async bootstrap(): Promise<BootstrapResponse> {
    const authenticated = await this.checkAuthStatus();
    const authConfig = await this.getAuthConfig();
    const canRead = !authConfig.enabled || authenticated || authConfig.guestAvailable;
    if (!canRead) {
      return {
        auth: {
          enabled: authConfig.enabled,
          guestAvailable: authConfig.guestAvailable,
          authenticated,
        },
        groups: null,
        configs: null,
      };
    }
    const [groups, configs] = await Promise.all([this.getGroupsWithSites(), this.getConfigs()]);
    return {
      auth: {
        enabled: authConfig.enabled,
        guestAvailable: authConfig.guestAvailable,
        authenticated,
      },
      groups,
      configs,
    };
  }

  // 检查身份验证状态
  async checkAuthStatus(): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 300));

    // 模拟真实环境中的行为：如果有token则认为已认证
    if (this.token) {
      return true;
    }

    // 开发环境中，也可以设置为总是返回true，便于开发
    // return true;

    // 没有token则需要登录
    return false;
  }

  // 检查认证是否已启用
  async isAuthEnabled(): Promise<boolean> {
    return (await this.getAuthConfig()).enabled;
  }

  // 获取认证配置（Mock 环境默认启用认证 + 开放游客模式）
  async getAuthConfig(): Promise<{ enabled: boolean; guestAvailable: boolean }> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { enabled: true, guestAvailable: true };
  }

  async getGroups(): Promise<Group[]> {
    // 模拟网络延迟
    await new Promise((resolve) => setTimeout(resolve, 200));

    // 根据认证状态过滤分组
    if (!this.isAuthenticated) {
      return mockGroups.filter((g) => g.is_public === 1).sort((a, b) => a.order_num - b.order_num);
    }
    return [...mockGroups].sort((a, b) => a.order_num - b.order_num);
  }

  // 获取所有分组及其站点 (使用 JOIN 优化,避免 N+1 查询)
  async getGroupsWithSites(): Promise<GroupWithSites[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));

    let groups = [...mockGroups];
    let sites = [...mockSites];

    // 根据认证状态过滤
    if (!this.isAuthenticated) {
      // 访客只能看到公开分组下的公开站点
      groups = groups.filter((g) => g.is_public === 1);
      const publicGroupIds = groups.map((g) => g.id!);
      sites = sites.filter(
        (site) => site.is_public === 1 && publicGroupIds.includes(site.group_id)
      );
    }

    // 与 D1 查询保持一致：分组和站点都按 order_num 返回，确保排序后刷新仍能复现。
    return groups
      .sort((a, b) => a.order_num - b.order_num)
      .map((group) => ({
        ...group,
        id: group.id!, // 确保 id 存在
        sites: sites
          .filter((site) => site.group_id === group.id)
          .sort((a, b) => a.order_num - b.order_num),
      }));
  }

  async getGroup(id: number): Promise<Group | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return mockGroups.find((g) => g.id === id) || null;
  }

  async createGroup(group: Group): Promise<Group> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const newGroup = {
      ...group,
      icon: group.icon || '',
      id: Math.max(0, ...mockGroups.map((g) => g.id || 0)) + 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mockGroups.push(newGroup);
    return newGroup;
  }

  async updateGroup(id: number, group: Partial<Group>): Promise<Group | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const index = mockGroups.findIndex((g) => g.id === id);
    if (index === -1) return null;

    const existing = mockGroups[index];
    if (!existing) return null;

    mockGroups[index] = {
      ...existing,
      ...group,
      updated_at: new Date().toISOString(),
    };
    const updated = mockGroups[index];
    return updated || null;
  }

  async deleteGroup(id: number): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const index = mockGroups.findIndex((g) => g.id === id);
    if (index === -1) return false;

    mockGroups.splice(index, 1);
    return true;
  }

  async getSites(groupId?: number): Promise<Site[]> {
    await new Promise((resolve) => setTimeout(resolve, 200));

    let sites = [...mockSites];

    // 根据认证状态过滤站点
    if (!this.isAuthenticated) {
      // 访客只能看到公开分组下的公开站点
      const publicGroupIds = mockGroups.filter((g) => g.is_public === 1).map((g) => g.id);

      sites = sites.filter(
        (site) => site.is_public === 1 && publicGroupIds.includes(site.group_id)
      );
    }

    // 按分组过滤
    if (groupId) {
      return sites.filter((site) => site.group_id === groupId);
    }

    return sites;
  }

  // 实现其他方法，与NavigationClient保持一致的接口...
  async getSite(id: number): Promise<Site | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return mockSites.find((s) => s.id === id) || null;
  }

  async createSite(site: Site): Promise<Site> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const newSite = {
      ...site,
      internal_url: site.internal_url || '',
      id: Math.max(0, ...mockSites.map((s) => s.id || 0)) + 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mockSites.push(newSite);
    return newSite;
  }

  async updateSite(id: number, site: Partial<Site>): Promise<Site | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const index = mockSites.findIndex((s) => s.id === id);
    if (index === -1) return null;

    const existing = mockSites[index];
    if (!existing) return null;

    mockSites[index] = {
      ...existing,
      ...site,
      updated_at: new Date().toISOString(),
    };
    const updated = mockSites[index];
    return updated || null;
  }

  async deleteSite(id: number): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const index = mockSites.findIndex((s) => s.id === id);
    if (index === -1) return false;

    mockSites.splice(index, 1);
    return true;
  }

  async updateGroupOrder(groupOrders: { id: number; order_num: number }[]): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    for (const order of groupOrders) {
      const index = mockGroups.findIndex((g) => g.id === order.id);
      if (index !== -1) {
        const group = mockGroups[index];
        if (group) {
          group.order_num = order.order_num;
        }
      }
    }
    return true;
  }

  async updateSiteOrder(siteOrders: { id: number; order_num: number }[]): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    for (const order of siteOrders) {
      const index = mockSites.findIndex((s) => s.id === order.id);
      if (index !== -1) {
        const site = mockSites[index];
        if (site) {
          site.order_num = order.order_num;
        }
      }
    }
    return true;
  }

  // 配置相关API
  async getConfigs(): Promise<Record<string, string>> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { ...mockConfigs };
  }

  async getConfig(key: string): Promise<string | null> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return mockConfigs[key] || null;
  }

  async setConfig(key: string, value: string): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    mockConfigs[key] = value;
    return true;
  }

  async setConfigs(configs: Record<string, string>): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 150));
    Object.entries(configs).forEach(([key, value]) => {
      mockConfigs[key] = value;
    });
    return true;
  }

  async deleteConfig(key: string): Promise<boolean> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    if (key in mockConfigs) {
      delete mockConfigs[key];
      return true;
    }
    return false;
  }

  // 数据导出
  async exportData(): Promise<ExportData> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    return {
      groups: [...mockGroups],
      sites: [...mockSites],
      configs: { ...mockConfigs },
      version: '1.0',
      exportDate: new Date().toISOString(),
    };
  }

  // ========== 新增功能 API ==========

  // 链接检测
  async checkLinks(
    urls: string[],
    signal?: AbortSignal
  ): Promise<{ success: boolean; results: LinkCheckResult[] }> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    // 模拟检测结果
    const results = urls.map((url) => ({
      url,
      status: Math.random() > 0.2 ? ('ok' as const) : ('error' as const),
      statusCode: Math.random() > 0.2 ? 200 : 404,
      duration: Math.floor(Math.random() * 500) + 100,
    }));
    return { success: true, results };
  }

  async fetchSiteMeta(url: string): Promise<SiteMetadata> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    try {
      const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
      const host = new URL(normalized).hostname;
      return {
        title: host.replace(/^www\./i, ''),
        description: `${host} 站点资源`,
        icon: `https://www.faviconextractor.com/favicon/${host}?larger=true`,
      };
    } catch {
      return { title: '', description: '', icon: '' };
    }
  }

  // 书签脚本添加站点
  async bookmarkletAdd(data: {
    name: string;
    url: string;
    icon?: string;
    description?: string;
    group_id?: number;
  }): Promise<{ success: boolean; site?: Site; message?: string }> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    const newSite: Site = {
      id: Math.max(0, ...mockSites.map((s) => s.id || 0)) + 1,
      group_id: data.group_id || 1,
      name: data.name,
      url: data.url,
      icon: data.icon || '',
      description: data.description || '',
      notes: '',
      order_num: mockSites.filter((s) => s.group_id === (data.group_id || 1)).length,
      is_public: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mockSites.push(newSite);
    return { success: true, site: newSite };
  }

  // 移动单个站点到其他分组（跨组拖拽）
  async moveSiteToGroup(
    siteId: number,
    targetGroupId: number
  ): Promise<{ success: boolean; site?: Site }> {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const site = mockSites.find((s) => s.id === siteId);
    if (site) {
      site.group_id = targetGroupId;
      return { success: true, site };
    }
    return { success: false };
  }

  // 批量移动站点
  async batchMoveSites(
    siteIds: number[],
    targetGroupId: number
  ): Promise<{ success: boolean; moved: number }> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    let moved = 0;
    for (const siteId of siteIds) {
      const site = mockSites.find((s) => s.id === siteId);
      if (site) {
        site.group_id = targetGroupId;
        moved++;
      }
    }
    return { success: true, moved };
  }

  // 批量删除站点
  async batchDeleteSites(siteIds: number[]): Promise<{ success: boolean; deleted: number }> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const idSet = new Set(siteIds);
    let deleted = 0;
    for (let i = mockSites.length - 1; i >= 0; i--) {
      const item = mockSites[i];
      if (item?.id != null && idSet.has(item.id)) {
        mockSites.splice(i, 1);
        deleted++;
      }
    }
    return { success: true, deleted };
  }

  // 批量更新站点公开/私密状态
  async batchUpdateSitesVisibility(
    siteIds: number[],
    isPublic: 0 | 1
  ): Promise<{ success: boolean; updated: number }> {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const idSet = new Set(siteIds);
    let updated = 0;
    for (const site of mockSites) {
      if (site.id != null && idSet.has(site.id)) {
        site.is_public = isPublic;
        updated++;
      }
    }
    return { success: true, updated };
  }

  // 数据导入
  async importData(data: ExportData): Promise<ImportResult> {
    await new Promise((resolve) => setTimeout(resolve, 500));

    try {
      // 统计信息
      const stats = {
        groups: {
          total: data.groups.length,
          created: 0,
          merged: 0,
        },
        sites: {
          total: data.sites.length,
          created: 0,
          updated: 0,
          skipped: 0,
        },
      };

      // 模拟合并处理
      // 为分组创建映射 - 旧ID到新ID
      const groupMap = new Map<number, number>();

      // 处理分组
      for (const importGroup of data.groups) {
        // 检查是否存在同名分组
        const existingGroupIndex = mockGroups.findIndex((g) => g.name === importGroup.name);

        if (existingGroupIndex >= 0) {
          // 已存在同名分组，添加到映射
          const existingGroup = mockGroups[existingGroupIndex];
          if (importGroup.id && existingGroup && existingGroup.id) {
            groupMap.set(importGroup.id, existingGroup.id);
          }
          stats.groups.merged++;
        } else {
          // 创建新分组
          const newId = Math.max(0, ...mockGroups.map((g) => g.id || 0)) + 1;
          const newGroup = {
            ...importGroup,
            icon: importGroup.icon || '',
            id: newId,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };

          mockGroups.push(newGroup);

          // 添加到映射
          if (importGroup.id) {
            groupMap.set(importGroup.id, newId);
          }
          stats.groups.created++;
        }
      }

      // 处理站点
      for (const importSite of data.sites) {
        // 获取新分组ID
        const newGroupId = groupMap.get(importSite.group_id);

        // 如果没有映射的分组ID，跳过该站点
        if (!newGroupId) {
          stats.sites.skipped++;
          continue;
        }

        // 检查是否有相同URL的站点在同一分组下
        const existingSiteIndex = mockSites.findIndex(
          (s) => s.group_id === newGroupId && s.url === importSite.url
        );

        if (existingSiteIndex >= 0) {
          // 更新现有站点
          const existingSite = mockSites[existingSiteIndex];
          if (existingSite) {
            mockSites[existingSiteIndex] = {
              ...existingSite,
              name: importSite.name,
              internal_url: importSite.internal_url || existingSite.internal_url || '',
              icon: importSite.icon,
              description: importSite.description,
              notes: importSite.notes,
              updated_at: new Date().toISOString(),
            };
            stats.sites.updated++;
          }
        } else {
          // 创建新站点
          const newId = Math.max(0, ...mockSites.map((s) => s.id || 0)) + 1;
          const newSite = {
            ...importSite,
            internal_url: importSite.internal_url || '',
            id: newId,
            group_id: newGroupId, // 使用新的分组ID
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };

          mockSites.push(newSite);
          stats.sites.created++;
        }
      }

      // 导入配置数据
      Object.entries(data.configs).forEach(([key, value]) => {
        if (key !== 'DB_INITIALIZED' && !key.startsWith('ai.')) {
          mockConfigs[key] = value;
        }
      });

      return {
        success: true,
        stats,
      };
    } catch (error) {
      console.error('模拟导入数据失败:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : '未知错误',
      };
    }
  }
}
