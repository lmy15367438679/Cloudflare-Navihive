import {
  NavigationAPI,
  type LoginRequest,
  type ExportData,
  type Group,
  type Site,
  type Env,
} from '../src/API/http';
import {
  SimpleRateLimiter,
  buildAuthCookie,
  extractAuthToken,
  fetchUrlSafely,
  getCorsHeaders,
  isBlockedHost,
  readCacheHeaders,
} from './security';
import {
  normalizeExternalUrl,
  parsePositiveIntId,
  validateConfig,
  validateExportData,
  validateGroup,
  validateLogin,
  validateRequestBody,
  validateSite,
  type ConfigInput,
  type GroupInput,
  type LoginInput,
  type SiteInput,
} from './validators';
import {
  checkLinksConcurrent,
  createErrorResponse,
  createJsonResponse,
  createResponse,
  detectImageContentType,
  fetchPageMetadata,
  log,
} from './utils';

// 登录端点速率限制器: 5次尝试/15分钟
const loginRateLimiter = new SimpleRateLimiter(5, 15);

/**
 * 只读路由白名单 - 这些路由在 AUTH_REQUIRED_FOR_READ=false 时无需认证
 */
const READ_ONLY_ROUTES = [
  { method: 'GET', path: '/api/groups' },
  { method: 'GET', path: '/api/sites' },
  { method: 'GET', path: '/api/configs' },
  { method: 'GET', path: '/api/groups-with-sites' },
] as const;

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface ExportedHandler {
  fetch(request: Request, env: Env, ctx?: ExecutionContext): Response | Promise<Response>;
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext) {
    const url = new URL(request.url);
    const isHttps = url.protocol === 'https:';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: getCorsHeaders(request) });
    }

    if (!url.pathname.startsWith('/api/')) {
      return createResponse('Not Found', request, { status: 404 });
    }

    const path = url.pathname.replace('/api/', '');
    const method = request.method;

    try {
      // ========== 无数据库前置路由（零 D1 查询） ==========

      if (path === 'ai' || path.startsWith('ai/')) {
        return createResponse('API路径不存在', request, { status: 404 });
      }

      // 图标代理路由：优先命中 CF 边缘缓存，含 10 分钟坏图标负缓存与 SVG 沙箱防 XSS
      if (path === 'icon' && method === 'GET') {
        return handleIconProxy(request, url, ctx);
      }

      // 登出路由
      if (path === 'logout' && method === 'POST') {
        return createJsonResponse({ success: true, message: '登出成功' }, request, {
          headers: { 'Set-Cookie': buildAuthCookie('', 0, isHttps) },
        });
      }

      const api = new NavigationAPI(env);

      // Fail-Closed：启用认证但未配置 AUTH_SECRET 时拒绝访问
      if (api.isAuthMisconfigured()) {
        return createJsonResponse(
          {
            success: false,
            message: '服务端认证配置不完整（缺少 AUTH_SECRET），请先完成密钥配置',
          },
          request,
          { status: 503 }
        );
      }

      // 认证启用状态检查
      if (path === 'auth/enabled' && method === 'GET') {
        const authEnabled = api.isAuthEnabled();
        const guestAvailable = authEnabled && env.AUTH_REQUIRED_FOR_READ !== 'true';
        return createJsonResponse({ enabled: authEnabled, guestAvailable }, request);
      }

      // 认证状态检查
      if (path === 'auth/status' && method === 'GET') {
        const token = extractAuthToken(request, false);
        if (token && api.isAuthEnabled()) {
          try {
            const result = await api.verifyToken(token);
            return createJsonResponse({ authenticated: result.valid }, request);
          } catch {
            return createJsonResponse({ authenticated: false }, request);
          }
        }
        return createJsonResponse({ authenticated: false }, request);
      }

      // 登录路由
      if (path === 'login' && method === 'POST') {
        return handleLogin(request, api, isHttps);
      }

      // 首屏聚合初始化端点：单次 RTT 返回鉴权状态 + 分组站点 + 配置
      if (path === 'bootstrap' && method === 'GET') {
        return handleBootstrap(request, env, api, url, method);
      }

      // 显式数据库初始化
      if (path === 'init' && method === 'GET') {
        const initResult = await api.initDB(true);
        const msg = initResult.alreadyInitialized
          ? '数据库已经初始化过，无需重复初始化'
          : '数据库初始化成功';
        return createResponse(msg, request, { status: 200 });
      }

      // 同 Isolate 内仅执行一次的幂等初始化
      try {
        await api.initDB();
      } catch (initError) {
        log({
          level: 'warn',
          message: '数据库自动初始化失败',
          path: url.pathname,
          method,
          details: initError instanceof Error ? initError.message : initError,
        });
      }

      // ========== 条件认证中间件 ==========
      let isAuthenticated = !api.isAuthEnabled();

      if (api.isAuthEnabled()) {
        const requestPath = `/api/${path}`;
        const isReadOnlyRoute = READ_ONLY_ROUTES.some(
          (route) => route.method === method && route.path === requestPath
        );
        const shouldRequireAuth = !isReadOnlyRoute || env.AUTH_REQUIRED_FOR_READ === 'true';
        const token = extractAuthToken(request, true);

        if (token) {
          try {
            const verifyResult = await api.verifyToken(token);
            if (verifyResult.valid) isAuthenticated = true;
          } catch (error) {
            log({
              level: 'warn',
              message: `Token 验证失败: ${method} ${requestPath}`,
              details: error,
            });
          }
        }

        if (shouldRequireAuth && !isAuthenticated) {
          return createResponse('请先登录', request, {
            status: 401,
            headers: { 'WWW-Authenticate': 'Bearer' },
          });
        }
      }

      // ========== 业务路由分发 ==========

      // 1. 网页元信息自动抓取（已认证，支持 1 天边缘缓存）
      if (path === 'meta' && method === 'GET') {
        return handleFetchMeta(request, url, ctx);
      }

      // 2. 分组与站点聚合查询
      if (path === 'groups-with-sites' && method === 'GET') {
        const groupsWithSites = await api.getGroupsWithSites(!isAuthenticated);
        return createJsonResponse(groupsWithSites, request, {
          headers: readCacheHeaders(isAuthenticated),
        });
      }

      // 3. 分组 CRUD
      if (path === 'groups' && method === 'GET') {
        let query = 'SELECT * FROM groups';
        if (!isAuthenticated) query += ' WHERE is_public IS NOT 0';
        query += ' ORDER BY order_num ASC';
        const result = await env.DB.prepare(query).all();
        return createJsonResponse(result.results || [], request, {
          headers: readCacheHeaders(isAuthenticated),
        });
      }

      if (path === 'groups' && method === 'POST') {
        const data = (await validateRequestBody(request)) as GroupInput;
        const validation = validateGroup(data);
        if (!validation.valid) {
          return createJsonResponse(
            { success: false, message: `验证失败: ${validation.errors?.join(', ')}` },
            request,
            { status: 400 }
          );
        }
        return createJsonResponse(
          await api.createGroup(validation.sanitizedData as Group),
          request
        );
      }

      if (path.startsWith('groups/')) {
        const id = parsePositiveIntId(path.split('/')[1]);
        if (!id) return createJsonResponse({ error: '无效的ID' }, request, { status: 400 });

        if (method === 'GET') {
          return createJsonResponse(await api.getGroup(id), request);
        }
        if (method === 'PUT') {
          const data = (await validateRequestBody(request)) as Partial<Group>;
          if (
            data.name !== undefined &&
            (typeof data.name !== 'string' || data.name.trim() === '')
          ) {
            return createJsonResponse(
              { success: false, message: '分组名称不能为空且必须是字符串' },
              request,
              { status: 400 }
            );
          }
          if (data.icon !== undefined) {
            if (typeof data.icon !== 'string') {
              return createJsonResponse(
                { success: false, message: '分组图标必须是字符串' },
                request,
                {
                  status: 400,
                }
              );
            }
            data.icon = data.icon.trim().slice(0, 16);
          }
          if (data.order_num !== undefined && typeof data.order_num !== 'number') {
            return createJsonResponse({ success: false, message: '排序号必须是数字' }, request, {
              status: 400,
            });
          }
          if (
            data.is_public !== undefined &&
            (typeof data.is_public !== 'number' || (data.is_public !== 0 && data.is_public !== 1))
          ) {
            return createJsonResponse(
              { success: false, message: 'is_public 必须是 0 (私密) 或 1 (公开)' },
              request,
              { status: 400 }
            );
          }
          return createJsonResponse(await api.updateGroup(id, data), request);
        }
        if (method === 'DELETE') {
          return createJsonResponse({ success: await api.deleteGroup(id) }, request);
        }
      }

      // 4. 站点特异性路由与 CRUD
      if (path === 'sites/batch-move' && method === 'PUT') {
        const data = (await validateRequestBody(request)) as {
          site_ids: number[];
          target_group_id: number;
        };
        if (!Array.isArray(data.site_ids) || data.site_ids.length === 0) {
          return createJsonResponse(
            { success: false, message: '请提供要移动的站点ID列表' },
            request,
            { status: 400 }
          );
        }
        if (!data.target_group_id) {
          return createJsonResponse({ success: false, message: '请提供目标分组ID' }, request, {
            status: 400,
          });
        }
        const moved = await api.batchMoveSites(data.site_ids, data.target_group_id);
        return createJsonResponse({ success: true, moved }, request);
      }

      if (path === 'sites/batch-delete' && method === 'POST') {
        const data = (await validateRequestBody(request)) as { site_ids?: unknown };
        const validIds = Array.isArray(data?.site_ids)
          ? data.site_ids.filter((id): id is number => Number.isSafeInteger(id) && Number(id) > 0)
          : [];
        if (validIds.length === 0) {
          return createJsonResponse(
            { success: false, message: '请提供有效的站点ID列表' },
            request,
            { status: 400 }
          );
        }
        const deleted = await api.batchDeleteSites(validIds);
        return createJsonResponse({ success: true, deleted }, request);
      }

      if (path === 'sites/batch-visibility' && method === 'PUT') {
        const data = (await validateRequestBody(request)) as {
          site_ids?: unknown;
          is_public?: unknown;
        };
        const validIds = Array.isArray(data?.site_ids)
          ? data.site_ids.filter((id): id is number => Number.isSafeInteger(id) && Number(id) > 0)
          : [];
        if (validIds.length === 0) {
          return createJsonResponse(
            { success: false, message: '请提供有效的站点ID列表' },
            request,
            { status: 400 }
          );
        }
        if (data.is_public !== 0 && data.is_public !== 1) {
          return createJsonResponse(
            { success: false, message: 'is_public 必须是 0 (私密) 或 1 (公开)' },
            request,
            { status: 400 }
          );
        }
        const updated = await api.batchUpdateSitesVisibility(validIds, data.is_public);
        return createJsonResponse({ success: true, updated }, request);
      }

      if (path.startsWith('sites/') && path.endsWith('/move') && method === 'PUT') {
        const siteId = parsePositiveIntId(path.split('/')[1]);
        if (!siteId) return createJsonResponse({ error: '无效的站点ID' }, request, { status: 400 });
        const data = (await validateRequestBody(request)) as { target_group_id: number };
        if (!data.target_group_id) {
          return createJsonResponse({ success: false, message: '请提供目标分组ID' }, request, {
            status: 400,
          });
        }
        const result = await api.updateSite(siteId, { group_id: data.target_group_id });
        return createJsonResponse({ success: !!result, site: result }, request);
      }

      if (path === 'sites' && method === 'GET') {
        let query = 'SELECT s.* FROM sites s INNER JOIN groups g ON s.group_id = g.id';
        const groupId = url.searchParams.get('groupId');
        const conditions: string[] = [];
        const params: (string | number)[] = [];

        if (groupId) {
          const parsedGid = parsePositiveIntId(groupId);
          if (parsedGid) {
            conditions.push('s.group_id = ?');
            params.push(parsedGid);
          }
        }
        if (!isAuthenticated) {
          conditions.push('g.is_public IS NOT 0');
          conditions.push('s.is_public IS NOT 0');
        }
        if (conditions.length > 0) query += ' WHERE ' + conditions.join(' AND ');
        query += ' ORDER BY s.group_id ASC, s.order_num ASC';

        const result = await env.DB.prepare(query)
          .bind(...params)
          .all();
        return createJsonResponse(result.results || [], request, {
          headers: readCacheHeaders(isAuthenticated),
        });
      }

      if (path === 'sites' && method === 'POST') {
        const data = (await validateRequestBody(request)) as SiteInput;
        const validation = validateSite(data);
        if (!validation.valid) {
          return createJsonResponse(
            { success: false, message: `验证失败: ${validation.errors?.join(', ')}` },
            request,
            { status: 400 }
          );
        }
        return createJsonResponse(await api.createSite(validation.sanitizedData as Site), request);
      }

      if (path.startsWith('sites/')) {
        const id = parsePositiveIntId(path.split('/')[1]);
        if (!id) return createJsonResponse({ error: '无效的ID' }, request, { status: 400 });

        if (method === 'GET') {
          return createJsonResponse(await api.getSite(id), request);
        }
        if (method === 'PUT') {
          const data = (await validateRequestBody(request)) as Partial<Site>;
          if (data.url !== undefined) {
            const normalized = normalizeExternalUrl(data.url, false);
            if (!normalized) {
              return createJsonResponse({ success: false, message: '无效的URL格式' }, request, {
                status: 400,
              });
            }
            data.url = normalized;
          }
          if (data.internal_url !== undefined) {
            if (typeof data.internal_url !== 'string') {
              return createJsonResponse(
                { success: false, message: '内网/备用URL必须是字符串' },
                request,
                { status: 400 }
              );
            }
            if (data.internal_url.trim() === '') {
              data.internal_url = '';
            } else {
              const normalizedInternal = normalizeExternalUrl(data.internal_url, false);
              if (!normalizedInternal) {
                return createJsonResponse(
                  { success: false, message: '无效的内网/备用URL格式' },
                  request,
                  { status: 400 }
                );
              }
              data.internal_url = normalizedInternal;
            }
          }
          if (data.icon !== undefined && data.icon !== '') {
            const trimmedIcon = data.icon.trim();
            if (trimmedIcon.startsWith('emoji:') && trimmedIcon.length <= 24) {
              data.icon = trimmedIcon;
            } else {
              const normalizedIcon = normalizeExternalUrl(data.icon, true);
              if (!normalizedIcon) {
                return createJsonResponse(
                  { success: false, message: '无效的图标URL格式' },
                  request,
                  {
                    status: 400,
                  }
                );
              }
              data.icon = normalizedIcon;
            }
          }
          if (
            data.is_public !== undefined &&
            (typeof data.is_public !== 'number' || (data.is_public !== 0 && data.is_public !== 1))
          ) {
            return createJsonResponse(
              { success: false, message: 'is_public 必须是 0 (私密) 或 1 (公开)' },
              request,
              { status: 400 }
            );
          }
          return createJsonResponse(await api.updateSite(id, data), request);
        }
        if (method === 'DELETE') {
          return createJsonResponse({ success: await api.deleteSite(id) }, request);
        }
      }

      // 5. 批量排序
      if ((path === 'group-orders' || path === 'site-orders') && method === 'PUT') {
        const data = (await validateRequestBody(request)) as Array<{
          id: number;
          order_num: number;
        }>;
        if (!Array.isArray(data)) {
          return createJsonResponse({ success: false, message: '排序数据必须是数组' }, request, {
            status: 400,
          });
        }
        for (const item of data) {
          if (
            !item.id ||
            typeof item.id !== 'number' ||
            item.order_num === undefined ||
            typeof item.order_num !== 'number'
          ) {
            return createJsonResponse(
              { success: false, message: '排序数据格式无效，每个项目必须包含id和order_num' },
              request,
              { status: 400 }
            );
          }
        }
        const ok =
          path === 'group-orders'
            ? await api.updateGroupOrder(data)
            : await api.updateSiteOrder(data);
        return createJsonResponse({ success: ok }, request);
      }

      // 6. 配置读写
      if (path === 'configs' && method === 'GET') {
        return createJsonResponse(await api.getConfigs(!isAuthenticated), request, {
          headers: readCacheHeaders(isAuthenticated),
        });
      }

      if (path === 'configs' && method === 'PUT') {
        const data = (await validateRequestBody(request)) as Record<string, unknown>;
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          return createJsonResponse({ success: false, message: '配置数据必须是对象' }, request, {
            status: 400,
          });
        }
        const entries: Array<[string, string]> = [];
        for (const [k, v] of Object.entries(data)) {
          if (!k || k === 'DB_INITIALIZED' || k === 'DB_SCHEMA_VERSION' || k.startsWith('ai.')) {
            continue;
          }
          if (typeof v !== 'string') {
            return createJsonResponse(
              { success: false, message: `配置项 ${k} 的值必须是字符串` },
              request,
              { status: 400 }
            );
          }
          entries.push([k, v]);
        }
        return createJsonResponse({ success: await api.batchSetConfigs(entries) }, request);
      }

      if (path.startsWith('configs/')) {
        const key = path.substring('configs/'.length);
        if (method === 'GET') {
          const value = await api.getConfig(key);
          return createJsonResponse({ key, value }, request, {
            headers: readCacheHeaders(isAuthenticated),
          });
        }
        if (method === 'PUT') {
          const data = (await validateRequestBody(request)) as ConfigInput;
          const validation = validateConfig(data);
          if (!validation.valid) {
            return createJsonResponse(
              { success: false, message: `验证失败: ${validation.errors?.join(', ')}` },
              request,
              { status: 400 }
            );
          }
          return createJsonResponse(
            { success: await api.setConfig(key, data.value as string) },
            request
          );
        }
        if (method === 'DELETE') {
          return createJsonResponse({ success: await api.deleteConfig(key) }, request);
        }
      }

      // 7. 导入导出
      if (path === 'export' && method === 'GET') {
        const data = await api.exportData();
        return createJsonResponse(data, request, {
          headers: {
            'Content-Disposition': 'attachment; filename=navhive-data.json',
            'Content-Type': 'application/json',
          },
        });
      }

      if (path === 'import' && method === 'POST') {
        const data = await validateRequestBody(request);
        const validation = validateExportData(data);
        if (!validation.valid) {
          return createJsonResponse(
            { success: false, message: '导入数据验证失败', errors: validation.errors },
            request,
            { status: 400 }
          );
        }
        return createJsonResponse(await api.importData(data as ExportData), request);
      }

      // 8. 批量链接检测
      if (path === 'check-links' && method === 'POST') {
        const data = (await validateRequestBody(request)) as { urls: string[] };
        if (!Array.isArray(data.urls) || data.urls.length === 0) {
          return createJsonResponse({ success: false, message: '请提供要检测的URL列表' }, request, {
            status: 400,
          });
        }
        const results = await checkLinksConcurrent(data.urls.slice(0, 20), 5);
        return createJsonResponse({ success: true, results }, request);
      }

      // 9. 书签脚本快速添加
      if (path === 'bookmarklet/add' && method === 'POST') {
        const data = (await validateRequestBody(request)) as {
          name: string;
          url: string;
          icon?: string;
          description?: string;
          group_id?: number;
        };
        if (!data.name || !data.url) {
          return createJsonResponse({ success: false, message: '站点名称和URL不能为空' }, request, {
            status: 400,
          });
        }
        const normalizedUrl = normalizeExternalUrl(data.url, false);
        if (!normalizedUrl) {
          return createJsonResponse({ success: false, message: '无效的URL格式' }, request, {
            status: 400,
          });
        }

        let groupId = data.group_id;
        if (!groupId) {
          const groups = await api.getGroups();
          const firstGroup = groups[0];
          if (firstGroup?.id) {
            groupId = firstGroup.id;
          } else {
            const defaultGroup = await api.createGroup({
              name: '书签导入',
              order_num: 0,
              is_public: 1,
            });
            groupId = defaultGroup.id!;
          }
        }

        const domain = new URL(normalizedUrl).hostname;
        const icon = data.icon || `https://www.faviconextractor.com/favicon/${domain}?larger=true`;

        const site = await api.createSite({
          group_id: groupId,
          name: data.name,
          url: normalizedUrl,
          icon,
          description: data.description || '',
          notes: '',
          order_num: 0,
          is_public: 1,
        });
        return createJsonResponse({ success: true, site }, request);
      }

      return createResponse('API路径不存在', request, { status: 404 });
    } catch (error) {
      return createErrorResponse(error, request, 'API 请求');
    }
  },
} satisfies ExportedHandler;

async function handleIconProxy(
  request: Request,
  url: URL,
  ctx?: ExecutionContext
): Promise<Response> {
  const target = url.searchParams.get('url');
  if (!target) return createResponse('缺少 url 参数', request, { status: 400 });

  let parsedTarget: URL;
  try {
    parsedTarget = new URL(target);
  } catch {
    return createResponse('无效的图标 URL', request, { status: 400 });
  }

  if (!['http:', 'https:'].includes(parsedTarget.protocol)) {
    return createResponse('不支持的协议', request, { status: 400 });
  }
  if (isBlockedHost(parsedTarget.hostname)) {
    return createResponse('禁止访问的地址', request, { status: 403 });
  }

  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(`https://${url.host}/api/icon?url=${encodeURIComponent(target)}`, {
    method: 'GET',
  });

  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const cacheNegative = (message: string, status: number): Response => {
    const negRes = new Response(message, {
      status,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=120, s-maxage=120',
        'Access-Control-Allow-Origin': '*',
      },
    });
    const putNeg = cache.put(cacheKey, negRes.clone());
    if (ctx) ctx.waitUntil(putNeg);
    return negRes;
  };

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const { response: upstream } = await fetchUrlSafely(
      target,
      controller.signal,
      'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
    );
    clearTimeout(timeoutId);

    if (!upstream.ok) return cacheNegative('图标获取失败', 404);

    const rawCt = ((upstream.headers.get('Content-Type') || '').split(';')[0] ?? '')
      .trim()
      .toLowerCase();
    if (rawCt === 'text/html' || rawCt === 'application/json') {
      return cacheNegative('非图片内容', 415);
    }

    const contentLen = upstream.headers.get('Content-Length');
    if (contentLen && parseInt(contentLen, 10) > 512 * 1024) {
      return cacheNegative('图标过大', 413);
    }

    const body = await upstream.arrayBuffer();
    if (body.byteLength === 0) return cacheNegative('空图标内容', 404);
    if (body.byteLength > 512 * 1024) return cacheNegative('图标过大', 413);

    const detectedType = detectImageContentType(rawCt, new Uint8Array(body));
    if (!detectedType) return cacheNegative('非图片内容', 415);

    const response = new Response(body, {
      status: 200,
      headers: {
        'Content-Type': detectedType,
        'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800',
        'Access-Control-Allow-Origin': '*',
        'Content-Security-Policy':
          "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
        'X-Content-Type-Options': 'nosniff',
      },
    });

    const putPromise = cache.put(cacheKey, response.clone());
    if (ctx) ctx.waitUntil(putPromise);
    else await putPromise;
    return response;
  } catch (iconError) {
    if (iconError instanceof Error && iconError.message === 'BLOCKED_HOST') {
      return createResponse('禁止访问的地址', request, { status: 403 });
    }
    return cacheNegative('图标获取失败', 404);
  }
}

async function handleLogin(
  request: Request,
  api: NavigationAPI,
  isHttps: boolean
): Promise<Response> {
  try {
    const clientIP =
      request.headers.get('CF-Connecting-IP') ||
      request.headers.get('X-Forwarded-For') ||
      'unknown';

    // L1 内存快速限流 + L2 D1 持久化限流（防止 Worker 冷启动/多节点绕过）
    const d1Limit = await api.checkLoginRateLimit(clientIP);
    if (!d1Limit.allowed || !loginRateLimiter.check(clientIP)) {
      const remaining = Math.min(loginRateLimiter.getRemaining(clientIP), d1Limit.remaining);
      log({
        level: 'warn',
        message: '登录速率限制触发',
        path: '/api/login',
        method: 'POST',
        details: { clientIP, remaining },
      });
      return createJsonResponse(
        { success: false, message: '登录尝试次数过多，请稍后再试 (15分钟内最多5次)' },
        request,
        { status: 429 }
      );
    }

    const loginData = (await validateRequestBody(request)) as LoginInput;
    const validation = validateLogin(loginData);
    if (!validation.valid) {
      return createJsonResponse(
        { success: false, message: `验证失败: ${validation.errors?.join(', ')}` },
        request,
        { status: 400 }
      );
    }

    const result = await api.login(loginData as LoginRequest);
    if (result.success && result.token) {
      loginRateLimiter.reset(clientIP);
      await api.resetLoginRateLimit(clientIP);
      const maxAge = loginData.rememberMe ? 30 * 24 * 60 * 60 : 24 * 60 * 60;
      return createJsonResponse({ success: true, message: result.message }, request, {
        headers: { 'Set-Cookie': buildAuthCookie(result.token, maxAge, isHttps) },
      });
    }
    await api.recordFailedLoginAttempt(clientIP);
    return createJsonResponse(result, request);
  } catch (error) {
    return createJsonResponse(
      { success: false, message: error instanceof Error ? error.message : '请求无效' },
      request,
      { status: 400 }
    );
  }
}

async function handleBootstrap(
  request: Request,
  env: Env,
  api: NavigationAPI,
  url: URL,
  method: string
): Promise<Response> {
  const authEnabled = api.isAuthEnabled();
  const guestAvailable = authEnabled && env.AUTH_REQUIRED_FOR_READ !== 'true';
  let authenticated = false;

  if (authEnabled) {
    const token = extractAuthToken(request, true);
    if (token) {
      try {
        const verifyResult = await api.verifyToken(token);
        authenticated = verifyResult.valid;
      } catch {
        authenticated = false;
      }
    }
  }

  const canReadData = !authEnabled || authenticated || guestAvailable;
  if (!canReadData) {
    return createJsonResponse(
      {
        auth: { enabled: authEnabled, guestAvailable, authenticated },
        groups: null,
        configs: null,
      },
      request,
      { headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' } }
    );
  }

  try {
    await api.initDB();
  } catch (initError) {
    log({
      level: 'warn',
      message: '数据库自动初始化失败',
      path: url.pathname,
      method,
      details: initError instanceof Error ? initError.message : initError,
    });
  }

  const isAdminView = !authEnabled || authenticated;
  const [groups, configs] = await Promise.all([
    api.getGroupsWithSites(!isAdminView),
    api.getConfigs(!isAdminView),
  ]);

  return createJsonResponse(
    {
      auth: { enabled: authEnabled, guestAvailable, authenticated },
      groups,
      configs,
    },
    request,
    { headers: readCacheHeaders(isAdminView) }
  );
}

async function handleFetchMeta(
  request: Request,
  url: URL,
  ctx?: ExecutionContext
): Promise<Response> {
  const rawTarget = url.searchParams.get('url');
  if (!rawTarget) {
    return createJsonResponse({ success: false, message: '缺少 url 参数' }, request, {
      status: 400,
    });
  }
  const normalized = normalizeExternalUrl(rawTarget, false);
  if (!normalized) {
    return createJsonResponse({ success: false, message: '无效的 URL 格式' }, request, {
      status: 400,
    });
  }

  const parsed = new URL(normalized);
  if (isBlockedHost(parsed.hostname)) {
    return createJsonResponse({ success: false, message: '禁止访问本地或内网地址' }, request, {
      status: 403,
    });
  }

  const cache = (caches as unknown as { default: Cache }).default;
  const cacheKey = new Request(
    `https://${url.host}/api/meta?url=${encodeURIComponent(normalized)}`,
    { method: 'GET' }
  );
  const cached = await cache.match(cacheKey);
  if (cached) {
    const cachedData = await cached.json();
    return createJsonResponse(cachedData, request);
  }

  try {
    const meta = await fetchPageMetadata(normalized);
    const cacheable = Response.json(meta, {
      headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' },
    });
    const putPromise = cache.put(cacheKey, cacheable);
    if (ctx) ctx.waitUntil(putPromise);
    return createJsonResponse(meta, request);
  } catch (err) {
    if (err instanceof Error && err.message === 'BLOCKED_HOST') {
      return createJsonResponse({ success: false, message: '禁止访问本地或内网地址' }, request, {
        status: 403,
      });
    }
    const fallbackDomain = parsed.hostname;
    return createJsonResponse(
      {
        title: fallbackDomain.replace(/^www\./i, ''),
        description: '',
        icon: `https://www.faviconextractor.com/favicon/${fallbackDomain}?larger=true`,
      },
      request
    );
  }
}
