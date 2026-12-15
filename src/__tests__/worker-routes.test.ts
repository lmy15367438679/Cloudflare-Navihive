import { describe, expect, it } from 'vitest';
import type { D1Database, D1PreparedStatement, D1Result, Env } from '../API/http';
import worker from '../../worker/index';

interface MockGroupRow {
  id: number;
  name: string;
  icon: string;
  order_num: number;
  is_public: number;
  created_at: string;
  updated_at: string;
}

interface MockSiteRow {
  id: number;
  group_id: number;
  name: string;
  url: string;
  internal_url: string;
  icon: string;
  description: string;
  notes: string;
  order_num: number;
  is_public: number;
  created_at: string;
  updated_at: string;
}

function createMockD1() {
  const groups: MockGroupRow[] = [
    {
      id: 1,
      name: '公开分组',
      icon: 'Folder',
      order_num: 1,
      is_public: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 2,
      name: '私密分组',
      icon: 'Lock',
      order_num: 2,
      is_public: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  let sites: MockSiteRow[] = [
    {
      id: 101,
      group_id: 1,
      name: 'GitHub',
      url: 'https://github.com',
      internal_url: '',
      icon: '',
      description: 'Code hosting',
      notes: '',
      order_num: 1,
      is_public: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 102,
      group_id: 1,
      name: '内部管理台',
      url: 'https://admin.example.com',
      internal_url: 'http://10.0.0.5:8080',
      icon: '',
      description: 'Private site in public group',
      notes: '',
      order_num: 2,
      is_public: 0,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    {
      id: 103,
      group_id: 2,
      name: '私有云盘',
      url: 'https://nas.example.com',
      internal_url: '',
      icon: '',
      description: 'Site inside private group',
      notes: '',
      order_num: 1,
      is_public: 1,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
  ];

  const configs = new Map<string, string>([
    ['DB_INITIALIZED', 'true'],
    ['DB_SCHEMA_VERSION', '4'],
    ['site.title', 'NaviHive 测试'],
    ['user.favoriteSiteIds', '[101]'],
    ['ai.legacyKey', 'secret'],
  ]);

  const loginAttempts = new Map<string, { count: number; reset_at: number }>();

  function executeQuery<T>(
    sql: string,
    params: unknown[]
  ): {
    results: T[];
    changes: number;
  } {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized === 'SELECT value FROM configs WHERE key = ?') {
      const key = String(params[0] ?? '');
      const val = configs.get(key);
      return {
        results: (val !== undefined ? [{ value: val }] : []) as T[],
        changes: 0,
      };
    }

    if (normalized === 'SELECT key, value FROM configs') {
      return {
        results: Array.from(configs.entries()).map(([key, value]) => ({ key, value })) as T[],
        changes: 0,
      };
    }

    if (normalized.startsWith('INSERT INTO configs')) {
      configs.set(String(params[0]), String(params[1]));
      return { results: [] as T[], changes: 1 };
    }

    if (normalized.includes('FROM groups g LEFT JOIN sites s')) {
      const onlyPublic = normalized.includes('WHERE g.is_public IS NOT 0');
      const filteredGroups = [...groups]
        .filter((g) => !onlyPublic || g.is_public !== 0)
        .sort((a, b) => a.order_num - b.order_num);

      const rows: Record<string, unknown>[] = [];
      for (const g of filteredGroups) {
        const groupSites = sites
          .filter((s) => s.group_id === g.id && (!onlyPublic || s.is_public !== 0))
          .sort((a, b) => a.order_num - b.order_num);

        if (groupSites.length === 0) {
          rows.push({
            group_id: g.id,
            group_name: g.name,
            group_icon: g.icon,
            group_order: g.order_num,
            group_is_public: g.is_public,
            group_created_at: g.created_at,
            group_updated_at: g.updated_at,
            site_id: null,
            site_name: null,
            site_url: null,
            site_internal_url: null,
            site_icon: null,
            site_description: null,
            site_notes: null,
            site_order: null,
            site_is_public: null,
            site_created_at: null,
            site_updated_at: null,
          });
        } else {
          for (const s of groupSites) {
            rows.push({
              group_id: g.id,
              group_name: g.name,
              group_icon: g.icon,
              group_order: g.order_num,
              group_is_public: g.is_public,
              group_created_at: g.created_at,
              group_updated_at: g.updated_at,
              site_id: s.id,
              site_name: s.name,
              site_url: s.url,
              site_internal_url: s.internal_url,
              site_icon: s.icon,
              site_description: s.description,
              site_notes: s.notes,
              site_order: s.order_num,
              site_is_public: s.is_public,
              site_created_at: s.created_at,
              site_updated_at: s.updated_at,
            });
          }
        }
      }

      return { results: rows as T[], changes: 0 };
    }

    if (normalized.startsWith('DELETE FROM sites WHERE id IN')) {
      const ids = new Set(params.map((p) => Number(p)));
      const before = sites.length;
      sites = sites.filter((s) => !ids.has(s.id));
      return { results: [] as T[], changes: before - sites.length };
    }

    if (normalized.startsWith('UPDATE sites SET is_public = ?')) {
      const isPublic = Number(params[0]);
      const ids = new Set(params.slice(1).map((p) => Number(p)));
      let changes = 0;
      sites = sites.map((s) => {
        if (ids.has(s.id)) {
          changes += 1;
          return { ...s, is_public: isPublic };
        }
        return s;
      });
      return { results: [] as T[], changes };
    }

    if (normalized === 'SELECT count, reset_at FROM login_attempts WHERE ip = ?') {
      const ip = String(params[0] ?? '');
      const row = loginAttempts.get(ip);
      return { results: (row ? [row] : []) as T[], changes: 0 };
    }

    if (normalized.startsWith('INSERT INTO login_attempts')) {
      const ip = String(params[0]);
      const newResetAt = Number(params[1]);
      const now = Number(params[2]);
      const existing = loginAttempts.get(ip);
      if (!existing || existing.reset_at <= now) {
        loginAttempts.set(ip, { count: 1, reset_at: newResetAt });
      } else {
        loginAttempts.set(ip, {
          count: existing.count + 1,
          reset_at: existing.reset_at,
        });
      }
      return { results: [] as T[], changes: 1 };
    }

    if (normalized === 'DELETE FROM login_attempts WHERE ip = ?') {
      const deleted = loginAttempts.delete(String(params[0]));
      return { results: [] as T[], changes: deleted ? 1 : 0 };
    }

    throw new Error(`Unsupported mock D1 query: ${normalized}`);
  }

  const db: D1Database = {
    prepare(query: string): D1PreparedStatement {
      let boundParams: unknown[] = [];
      const statement: D1PreparedStatement = {
        bind(...values: unknown[]) {
          boundParams = values;
          return statement;
        },
        async first<T = unknown>() {
          const { results } = executeQuery<T>(query, boundParams);
          return results[0] ?? null;
        },
        async all<T = unknown>(): Promise<D1Result<T>> {
          const { results } = executeQuery<T>(query, boundParams);
          return { results, success: true };
        },
        async run<T = unknown>(): Promise<D1Result<T>> {
          const { changes } = executeQuery<T>(query, boundParams);
          return { success: true, meta: { changes } };
        },
      };
      return statement;
    },
    async exec() {
      return { count: 0, duration: 0 };
    },
    async batch<T = unknown>(statements: D1PreparedStatement[]) {
      return Promise.all(statements.map((stmt) => stmt.all<T>()));
    },
  };

  return {
    db,
    getSites: () => sites,
    loginAttempts,
  };
}

function makeEnv(db: D1Database, overrides: Partial<Env> = {}): Env {
  return {
    DB: db,
    AUTH_ENABLED: 'true',
    AUTH_SECRET: 'test-jwt-secret-key-for-vitest-only',
    AUTH_USERNAME: 'admin',
    AUTH_PASSWORD: '$2a$10$CwTycUXWue0Thq9StjUM0uJ8d7E2b1m6L5F3f0S9y4p2w1c3k8e7W',
    ...overrides,
  };
}

describe('Worker routes integration', () => {
  it('fails closed with 503 when AUTH_ENABLED=true and AUTH_SECRET is missing', async () => {
    const { db } = createMockD1();
    const env = makeEnv(db, { AUTH_ENABLED: 'true', AUTH_SECRET: '' });

    const res = await worker.fetch(new Request('https://navihive.test/api/bootstrap'), env);
    expect(res.status).toBe(503);
    const body = (await res.json()) as { success: boolean; message: string };
    expect(body.success).toBe(false);
    expect(body.message).toContain('AUTH_SECRET');
  });

  it('returns auth/enabled state for guest-enabled and guest-disabled deployments', async () => {
    const { db } = createMockD1();
    const guestRes = await worker.fetch(
      new Request('https://navihive.test/api/auth/enabled'),
      makeEnv(db)
    );
    expect(guestRes.status).toBe(200);
    expect(await guestRes.json()).toEqual({ enabled: true, guestAvailable: true });

    const lockedRes = await worker.fetch(
      new Request('https://navihive.test/api/auth/enabled'),
      makeEnv(db, { AUTH_REQUIRED_FOR_READ: 'true' })
    );
    expect(lockedRes.status).toBe(200);
    expect(await lockedRes.json()).toEqual({ enabled: true, guestAvailable: false });
  });

  it('filters out private groups, private sites, and non-site.* configs on unauthenticated /api/bootstrap', async () => {
    const { db } = createMockD1();
    const res = await worker.fetch(new Request('https://navihive.test/api/bootstrap'), makeEnv(db));
    expect(res.status).toBe(200);

    const payload = (await res.json()) as {
      auth: { enabled: boolean; guestAvailable: boolean; authenticated: boolean };
      groups: Array<{ id: number; name: string; sites: Array<{ id: number; name: string }> }>;
      configs: Record<string, string>;
    };

    expect(payload.auth).toEqual({
      enabled: true,
      guestAvailable: true,
      authenticated: false,
    });
    expect(payload.groups.map((g) => g.name)).toEqual(['公开分组']);
    expect(payload.groups[0]?.sites.map((s) => s.name)).toEqual(['GitHub']);
    expect(payload.configs).toEqual({ 'site.title': 'NaviHive 测试' });
    expect(payload.configs['user.favoriteSiteIds']).toBeUndefined();
    expect(payload.configs['ai.legacyKey']).toBeUndefined();
  });

  it('rejects unauthenticated batch site write routes with 401', async () => {
    const { db } = createMockD1();
    const env = makeEnv(db, { AUTH_ENABLED: 'true' });

    const deleteRes = await worker.fetch(
      new Request('https://navihive.test/api/sites/batch-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_ids: [101] }),
      }),
      env
    );
    expect(deleteRes.status).toBe(401);

    const visRes = await worker.fetch(
      new Request('https://navihive.test/api/sites/batch-visibility', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_ids: [101], is_public: 0 }),
      }),
      env
    );
    expect(visRes.status).toBe(401);
  });

  it('validates and executes batch site visibility & deletion when authenticated', async () => {
    const { db, getSites } = createMockD1();
    const env = makeEnv(db, { AUTH_ENABLED: 'false' });

    const invalidVisRes = await worker.fetch(
      new Request('https://navihive.test/api/sites/batch-visibility', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_ids: [], is_public: 2 }),
      }),
      env
    );
    expect(invalidVisRes.status).toBe(400);

    const visRes = await worker.fetch(
      new Request('https://navihive.test/api/sites/batch-visibility', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_ids: [101, 102], is_public: 0 }),
      }),
      env
    );
    expect(visRes.status).toBe(200);
    expect(await visRes.json()).toEqual({ success: true, updated: 2 });
    expect(getSites().find((s) => s.id === 101)?.is_public).toBe(0);

    const invalidDelRes = await worker.fetch(
      new Request('https://navihive.test/api/sites/batch-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_ids: ['bad'] }),
      }),
      env
    );
    expect(invalidDelRes.status).toBe(400);

    const delRes = await worker.fetch(
      new Request('https://navihive.test/api/sites/batch-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_ids: [102, 103] }),
      }),
      env
    );
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ success: true, deleted: 2 });
    expect(getSites().map((s) => s.id)).toEqual([101]);
  });

  it('blocks SSRF targets on /api/icon with 403', async () => {
    const { db } = createMockD1();
    const res = await worker.fetch(
      new Request('https://navihive.test/api/icon?url=http://127.0.0.1/favicon.ico'),
      makeEnv(db)
    );
    expect(res.status).toBe(403);
  });

  it('enforces D1 persistent login rate limiting after 5 failed attempts and across isolate cold starts', async () => {
    const { db, loginAttempts } = createMockD1();
    const env = makeEnv(db, { AUTH_ENABLED: 'true' });

    // 1. Simulate 5 failed attempts from 198.51.100.1 -> recorded in D1 -> 6th returns 429
    for (let i = 0; i < 5; i += 1) {
      const res = await worker.fetch(
        new Request('https://navihive.test/api/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '198.51.100.1',
          },
          body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
        }),
        env
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { success: boolean };
      expect(body.success).toBe(false);
    }
    expect(loginAttempts.get('198.51.100.1')?.count).toBe(5);

    const sixthRes = await worker.fetch(
      new Request('https://navihive.test/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.1',
        },
        body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
      }),
      env
    );
    expect(sixthRes.status).toBe(429);

    // 2. Cold-start simulation: fresh IP not in L1 memory limiter, but already blocked in D1
    loginAttempts.set('198.51.100.2', {
      count: 5,
      reset_at: Date.now() + 60_000,
    });
    const coldStartRes = await worker.fetch(
      new Request('https://navihive.test/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.2',
        },
        body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
      }),
      env
    );
    expect(coldStartRes.status).toBe(429);
  });
});
