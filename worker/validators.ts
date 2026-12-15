/**
 * Worker 请求体解析与输入校验模块
 */
import type { Group, Site } from '../src/API/http';

export const MAX_BODY_SIZE = 1024 * 1024; // 1MB

export interface LoginInput {
  username?: string;
  password?: string;
  rememberMe?: boolean;
}

export interface GroupInput {
  name?: string;
  icon?: string;
  order_num?: number;
  is_public?: number;
}

export interface SiteInput {
  group_id?: number;
  name?: string;
  url?: string;
  internal_url?: string;
  icon?: string;
  description?: string;
  notes?: string;
  order_num?: number;
  is_public?: number;
}

export interface ConfigInput {
  value?: string;
}

export async function validateRequestBody(request: Request): Promise<unknown> {
  const contentLength = request.headers.get('Content-Length');
  if (contentLength && parseInt(contentLength, 10) > MAX_BODY_SIZE) {
    throw new Error('请求体过大，最大允许 1MB');
  }

  const bodyText = await request.text();
  if (bodyText.length > MAX_BODY_SIZE) {
    throw new Error('请求体过大，最大允许 1MB');
  }

  try {
    return JSON.parse(bodyText);
  } catch {
    throw new Error('无效的 JSON 格式');
  }
}

export function parsePositiveIntId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const id = Number.parseInt(raw, 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function normalizeExternalUrl(raw: string, allowDataUri: boolean = false): string | null {
  let normalized = raw.trim();
  if (!normalized) return null;
  if (!/^https?:\/\//i.test(normalized) && !(allowDataUri && /^data:/i.test(normalized))) {
    normalized = `https://${normalized}`;
  }
  try {
    const parsed = new URL(normalized);
    if (allowDataUri && parsed.protocol === 'data:') {
      return normalized.startsWith('data:image/') ? normalized : null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return normalized;
  } catch {
    return null;
  }
}

export function validateLogin(data: LoginInput): { valid: boolean; errors?: string[] } {
  const errors: string[] = [];

  if (!data.username || typeof data.username !== 'string') {
    errors.push('用户名不能为空且必须是字符串');
  }

  if (!data.password || typeof data.password !== 'string') {
    errors.push('密码不能为空且必须是字符串');
  }

  if (data.rememberMe !== undefined && typeof data.rememberMe !== 'boolean') {
    errors.push('记住我选项必须是布尔值');
  }

  return { valid: errors.length === 0, errors };
}

export function validateGroup(data: GroupInput): {
  valid: boolean;
  errors?: string[];
  sanitizedData?: Group;
} {
  const errors: string[] = [];
  const sanitizedData: Partial<Group> = {};

  if (!data.name || typeof data.name !== 'string' || !data.name.trim()) {
    errors.push('分组名称不能为空且必须是字符串');
  } else {
    sanitizedData.name = data.name.trim().slice(0, 100);
  }

  if (data.icon !== undefined) {
    sanitizedData.icon = typeof data.icon === 'string' ? data.icon.trim().slice(0, 16) : '';
  }

  if (data.order_num === undefined || typeof data.order_num !== 'number') {
    errors.push('排序号必须是数字');
  } else {
    sanitizedData.order_num = data.order_num;
  }

  if (data.is_public !== undefined) {
    if (typeof data.is_public === 'number' && (data.is_public === 0 || data.is_public === 1)) {
      sanitizedData.is_public = data.is_public;
    } else {
      errors.push('is_public 必须是 0 (私密) 或 1 (公开)');
    }
  } else {
    sanitizedData.is_public = 1;
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitizedData: errors.length === 0 ? (sanitizedData as Group) : undefined,
  };
}

export function validateSite(data: SiteInput): {
  valid: boolean;
  errors?: string[];
  sanitizedData?: Site;
} {
  const errors: string[] = [];
  const sanitizedData: Partial<Site> = {};

  if (!data.group_id || typeof data.group_id !== 'number') {
    errors.push('分组ID必须是数字且不能为空');
  } else {
    sanitizedData.group_id = data.group_id;
  }

  if (!data.name || typeof data.name !== 'string' || !data.name.trim()) {
    errors.push('站点名称不能为空且必须是字符串');
  } else {
    sanitizedData.name = data.name.trim().slice(0, 100);
  }

  if (!data.url || typeof data.url !== 'string') {
    errors.push('URL不能为空且必须是字符串');
  } else {
    const normalized = normalizeExternalUrl(data.url, false);
    if (normalized) {
      sanitizedData.url = normalized;
    } else {
      errors.push('无效的URL格式');
    }
  }

  if (data.internal_url !== undefined) {
    if (typeof data.internal_url !== 'string') {
      errors.push('内网/备用URL必须是字符串');
    } else if (data.internal_url.trim()) {
      const normalizedInternal = normalizeExternalUrl(data.internal_url, false);
      if (normalizedInternal) {
        sanitizedData.internal_url = normalizedInternal;
      } else {
        errors.push('无效的内网/备用URL格式');
      }
    } else {
      sanitizedData.internal_url = '';
    }
  }

  if (data.icon !== undefined) {
    if (typeof data.icon !== 'string') {
      errors.push('图标URL必须是字符串');
    } else if (data.icon.trim()) {
      const trimmedIcon = data.icon.trim();
      if (trimmedIcon.startsWith('emoji:')) {
        if (trimmedIcon.length > 6 && trimmedIcon.length <= 24) {
          sanitizedData.icon = trimmedIcon;
        } else {
          errors.push('Emoji 图标长度需在 1-18 字符之间');
        }
      } else {
        const normalizedIcon = normalizeExternalUrl(data.icon, true);
        if (normalizedIcon) {
          sanitizedData.icon = normalizedIcon;
        } else {
          errors.push('无效的图标URL格式');
        }
      }
    } else {
      sanitizedData.icon = '';
    }
  }

  if (data.description !== undefined) {
    sanitizedData.description =
      typeof data.description === 'string' ? data.description.trim().slice(0, 500) : '';
  }

  if (data.notes !== undefined) {
    sanitizedData.notes = typeof data.notes === 'string' ? data.notes.trim().slice(0, 1000) : '';
  }

  if (data.icon !== undefined) {
    sanitizedData.icon = typeof data.icon === 'string' ? data.icon.trim().slice(0, 16) : '';
  }

  if (data.order_num === undefined || typeof data.order_num !== 'number') {
    errors.push('排序号必须是数字');
  } else {
    sanitizedData.order_num = data.order_num;
  }

  if (data.is_public !== undefined) {
    if (typeof data.is_public === 'number' && (data.is_public === 0 || data.is_public === 1)) {
      sanitizedData.is_public = data.is_public;
    } else {
      errors.push('is_public 必须是 0 (私密) 或 1 (公开)');
    }
  } else {
    sanitizedData.is_public = 1;
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitizedData: errors.length === 0 ? (sanitizedData as Site) : undefined,
  };
}

export function validateConfig(data: ConfigInput): { valid: boolean; errors?: string[] } {
  const errors: string[] = [];
  if (data.value === undefined || typeof data.value !== 'string') {
    errors.push('配置值必须是字符串类型');
  }
  return { valid: errors.length === 0, errors };
}

export function validateExportData(data: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    errors.push('数据必须是对象');
    return { valid: false, errors };
  }

  const d = data as Record<string, unknown>;

  if (!d.version || typeof d.version !== 'string') {
    errors.push('缺少或无效的版本信息');
  }

  if (!d.exportDate || typeof d.exportDate !== 'string') {
    errors.push('缺少或无效的导出日期');
  }

  if (!Array.isArray(d.groups)) {
    errors.push('groups 必须是数组');
  } else {
    d.groups.forEach((group: unknown, index: number) => {
      if (!group || typeof group !== 'object') {
        errors.push(`groups[${index}]: 必须是对象`);
        return;
      }
      const g = group as Record<string, unknown>;
      if (!g.name || typeof g.name !== 'string') {
        errors.push(`groups[${index}]: name 必须是字符串`);
      }
      if (typeof g.order_num !== 'number') {
        errors.push(`groups[${index}]: order_num 必须是数字`);
      }
    });
  }

  if (!Array.isArray(d.sites)) {
    errors.push('sites 必须是数组');
  } else {
    d.sites.forEach((site: unknown, index: number) => {
      if (!site || typeof site !== 'object') {
        errors.push(`sites[${index}]: 必须是对象`);
        return;
      }
      const s = site as Record<string, unknown>;
      if (!s.name || typeof s.name !== 'string') {
        errors.push(`sites[${index}]: name 必须是字符串`);
      }
      if (!s.url || typeof s.url !== 'string') {
        errors.push(`sites[${index}]: url 必须是字符串`);
      } else {
        try {
          new URL(s.url);
        } catch {
          errors.push(`sites[${index}]: url 格式无效`);
        }
      }
      if (typeof s.group_id !== 'number') {
        errors.push(`sites[${index}]: group_id 必须是数字`);
      }
      if (typeof s.order_num !== 'number') {
        errors.push(`sites[${index}]: order_num 必须是数字`);
      }
    });
  }

  if (!d.configs || typeof d.configs !== 'object') {
    errors.push('configs 必须是对象');
  }

  return { valid: errors.length === 0, errors };
}
