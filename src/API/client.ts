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
export class NavigationClient {
  private baseUrl: string;
  public isAuthenticated: boolean = false; // 新增：公开认证状态

  constructor(baseUrl = '/api') {
    this.baseUrl = baseUrl;
    // 不再使用 localStorage 存储 token，改用 HttpOnly Cookie
  }

  // 检查是否已登录（通过尝试请求来判断）
  isLoggedIn(): boolean {
    // Cookie 由浏览器自动管理，无法直接检查
    // 需要通过 API 调用来验证
    // 返回 isAuthenticated 状态，该状态在 checkAuthStatus 和 login/logout 中维护
    return this.isAuthenticated;
  }

  // 登录API
  async login(
    username: string,
    password: string,
    rememberMe: boolean = false
  ): Promise<LoginResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include', // 重要：包含 Cookie
        body: JSON.stringify({ username, password, rememberMe }),
      });

      const data: LoginResponse = await response.json();

      // 根据登录结果更新认证状态
      this.isAuthenticated = data.success === true;

      // Cookie 会自动由浏览器设置，无需手动处理
      return data;
    } catch (error) {
      console.error('登录失败:', error);
      return {
        success: false,
        message: '登录请求失败，请检查网络连接',
      };
    }
  }

  // 登出
  async logout(): Promise<void> {
    try {
      await fetch(`${this.baseUrl}/logout`, {
        method: 'POST',
        credentials: 'include',
      });

      // 登出成功，更新认证状态
      this.isAuthenticated = false;
    } catch (error) {
      console.error('登出失败:', error);
    }
  }

  private async request(endpoint: string, options: RequestInit = {}) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    // Cookie 会自动包含在请求中，无需手动设置

    const response = await fetch(`${this.baseUrl}/${endpoint}`, {
      headers,
      credentials: 'include', // 重要：自动包含 Cookie
      ...options,
    });

    if (response.status === 401) {
      // 认证失败
      this.isAuthenticated = false;

      // 对于 GET 请求（只读操作），允许返回空数据而不抛出异常
      if (!options.method || options.method === 'GET') {
        try {
          return await response.json();
        } catch {
          return endpoint.includes('config') ? {} : [];
        }
      }

      // 对于写操作（POST/PUT/DELETE），必须抛出异常
      throw new Error('认证已过期或无效，请重新登录');
    }

    if (!response.ok) {
      let message = `API错误: ${response.status}`;
      try {
        const errData = (await response.json()) as { message?: string; error?: string };
        if (errData?.message) message = errData.message;
        else if (errData?.error) message = errData.error;
      } catch {
        // 忽略非 JSON 错误体
      }
      throw new Error(message);
    }

    // 注意：不能在任意 response.ok 时把 this.isAuthenticated 置为 true，
    // 否则访客只读请求（200 OK）会误标为已认证。认证状态仅由 checkAuthStatus / login / logout 维护。
    return response.json();
  }

  // 首屏聚合初始化：单次 RTT 同时返回鉴权状态、分组站点与配置
  async bootstrap(): Promise<BootstrapResponse> {
    const response = await fetch(`${this.baseUrl}/bootstrap`, {
      method: 'GET',
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error(`初始化请求失败: ${response.status}`);
    }

    const data = (await response.json()) as BootstrapResponse;
    this.isAuthenticated = data.auth?.authenticated === true;
    return data;
  }

  // 检查身份验证状态
  async checkAuthStatus(): Promise<boolean> {
    try {
      // 调用专门的认证状态检查端点
      const response = await fetch(`${this.baseUrl}/auth/status`, {
        method: 'GET',
        credentials: 'include', // 包含 Cookie
      });

      if (!response.ok) {
        return false;
      }

      const data = await response.json();
      this.isAuthenticated = data.authenticated === true;
      return this.isAuthenticated;
    } catch (error) {
      console.error('认证状态检查失败:', error);
      return false;
    }
  }

  // 检查认证是否已启用
  async isAuthEnabled(): Promise<boolean> {
    return (await this.getAuthConfig()).enabled;
  }

  // 获取认证配置：认证是否启用 + 游客模式是否可用
  // guestAvailable 为 true 时，登录页展示「游客访问」入口，访客可浏览公开内容（is_public=1）
  async getAuthConfig(): Promise<{ enabled: boolean; guestAvailable: boolean }> {
    try {
      const response = await fetch(`${this.baseUrl}/auth/enabled`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!response.ok) return { enabled: false, guestAvailable: false };
      const data = await response.json();
      return {
        enabled: data.enabled === true,
        guestAvailable: data.guestAvailable === true,
      };
    } catch {
      return { enabled: false, guestAvailable: false };
    }
  }

  // 分组相关API
  async getGroups(): Promise<Group[]> {
    return this.request('groups');
  }

  // 获取所有分组及其站点 (使用 JOIN 优化,避免 N+1 查询)
  async getGroupsWithSites(): Promise<GroupWithSites[]> {
    return this.request('groups-with-sites');
  }

  async getGroup(id: number): Promise<Group> {
    return this.request(`groups/${id}`);
  }

  async createGroup(group: Group): Promise<Group> {
    return this.request('groups', {
      method: 'POST',
      body: JSON.stringify(group),
    });
  }

  async updateGroup(id: number, group: Partial<Group>): Promise<Group> {
    return this.request(`groups/${id}`, {
      method: 'PUT',
      body: JSON.stringify(group),
    });
  }

  async deleteGroup(id: number): Promise<boolean> {
    const response = await this.request(`groups/${id}`, {
      method: 'DELETE',
    });
    return response.success;
  }

  // 网站相关API
  async getSites(groupId?: number): Promise<Site[]> {
    const endpoint = groupId ? `sites?groupId=${groupId}` : 'sites';
    return this.request(endpoint);
  }

  async getSite(id: number): Promise<Site> {
    return this.request(`sites/${id}`);
  }

  async createSite(site: Site): Promise<Site> {
    return this.request('sites', {
      method: 'POST',
      body: JSON.stringify(site),
    });
  }

  async updateSite(id: number, site: Partial<Site>): Promise<Site> {
    return this.request(`sites/${id}`, {
      method: 'PUT',
      body: JSON.stringify(site),
    });
  }

  async deleteSite(id: number): Promise<boolean> {
    const response = await this.request(`sites/${id}`, {
      method: 'DELETE',
    });
    return response.success;
  }

  // 配置相关API
  async getConfigs(): Promise<Record<string, string>> {
    return this.request('configs');
  }

  async getConfig(key: string): Promise<string | null> {
    try {
      const response = await this.request(`configs/${key}`);
      return response.value;
    } catch {
      return null;
    }
  }

  async setConfig(key: string, value: string): Promise<boolean> {
    const response = await this.request(`configs/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    });
    return response.success;
  }

  async setConfigs(configs: Record<string, string>): Promise<boolean> {
    const response = await this.request('configs', {
      method: 'PUT',
      body: JSON.stringify(configs),
    });
    return response.success;
  }

  async deleteConfig(key: string): Promise<boolean> {
    const response = await this.request(`configs/${key}`, {
      method: 'DELETE',
    });
    return response.success;
  }

  // 批量更新排序
  async updateGroupOrder(groupOrders: { id: number; order_num: number }[]): Promise<boolean> {
    const response = await this.request('group-orders', {
      method: 'PUT',
      body: JSON.stringify(groupOrders),
    });
    return response.success;
  }

  async updateSiteOrder(siteOrders: { id: number; order_num: number }[]): Promise<boolean> {
    const response = await this.request('site-orders', {
      method: 'PUT',
      body: JSON.stringify(siteOrders),
    });
    return response.success;
  }

  // 数据导出
  async exportData(): Promise<ExportData> {
    return this.request('export');
  }

  // 数据导入
  async importData(data: ExportData): Promise<ImportResult> {
    const response = await this.request('import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return response;
  }

  // ========== 新增功能 API ==========

  // 链接检测（支持传入 AbortSignal，弹窗关闭时取消在途请求）
  async checkLinks(
    urls: string[],
    signal?: AbortSignal
  ): Promise<{ success: boolean; results: LinkCheckResult[] }> {
    return this.request('check-links', {
      method: 'POST',
      body: JSON.stringify({ urls }),
      signal,
    });
  }

  // 智能抓取网页标题、描述与图标（用于新增/编辑站点一键填充）
  async fetchSiteMeta(url: string): Promise<SiteMetadata> {
    const response = await this.request(`meta?url=${encodeURIComponent(url)}`);
    return {
      title: response.title || '',
      description: response.description || '',
      icon: response.icon || '',
    };
  }

  // 书签脚本添加站点
  async bookmarkletAdd(data: {
    name: string;
    url: string;
    icon?: string;
    description?: string;
    group_id?: number;
  }): Promise<{ success: boolean; site?: Site; message?: string }> {
    return this.request('bookmarklet/add', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // 移动单个站点到其他分组（跨组拖拽）
  async moveSiteToGroup(
    siteId: number,
    targetGroupId: number
  ): Promise<{ success: boolean; site?: Site }> {
    return this.request(`sites/${siteId}/move`, {
      method: 'PUT',
      body: JSON.stringify({ target_group_id: targetGroupId }),
    });
  }

  // 批量移动站点
  async batchMoveSites(
    siteIds: number[],
    targetGroupId: number
  ): Promise<{ success: boolean; moved: number }> {
    return this.request('sites/batch-move', {
      method: 'PUT',
      body: JSON.stringify({ site_ids: siteIds, target_group_id: targetGroupId }),
    });
  }

  // 批量删除站点
  async batchDeleteSites(siteIds: number[]): Promise<{ success: boolean; deleted: number }> {
    return this.request('sites/batch-delete', {
      method: 'POST',
      body: JSON.stringify({ site_ids: siteIds }),
    });
  }

  // 批量更新站点公开/私密状态
  async batchUpdateSitesVisibility(
    siteIds: number[],
    isPublic: 0 | 1
  ): Promise<{ success: boolean; updated: number }> {
    return this.request('sites/batch-visibility', {
      method: 'PUT',
      body: JSON.stringify({ site_ids: siteIds, is_public: isPublic }),
    });
  }
}
