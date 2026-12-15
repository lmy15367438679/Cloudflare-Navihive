import { describe, it, expect } from 'vitest';
import { getPinyinInitials, searchInternal } from '../utils/search';
import type { Group, Site } from '../API/http';

const groups: Group[] = [
  { id: 1, name: 'AI 工具', order_num: 0 },
  { id: 2, name: '云服务', order_num: 1 },
  { id: 3, name: '常用工具', order_num: 2 },
  { id: 4, name: '开发', order_num: 3 },
];

const sites: Site[] = [
  {
    id: 10,
    group_id: 2,
    name: 'Cloudflare',
    url: 'https://dash.cloudflare.com',
    icon: 'https://dash.cloudflare.com/favicon.ico',
    description: '边缘计算与 Workers 平台',
    notes: '主力部署账号',
    order_num: 0,
  },
  {
    id: 11,
    group_id: 2,
    name: 'Cloudflare Docs',
    url: 'https://developers.cloudflare.com',
    icon: '',
    description: 'Workers 与 D1 官方文档',
    notes: '',
    order_num: 1,
  },
  {
    id: 12,
    group_id: 1,
    name: 'ChatGPT',
    url: 'https://chatgpt.com',
    internal_url: 'http://192.168.1.10:3000',
    icon: '',
    description: 'OpenAI 对话助手',
    notes: '日常写作',
    order_num: 0,
  },
  {
    id: 13,
    group_id: 3,
    name: '在线格式转换',
    url: 'https://convert.example.com',
    icon: '',
    description: '文档转换',
    notes: '',
    order_num: 0,
  },
];

describe('searchInternal', () => {
  it('returns empty array for blank query', () => {
    expect(searchInternal('   ', groups, sites)).toEqual([]);
  });

  it('ranks exact name matches ahead of partial matches', () => {
    const results = searchInternal('Cloudflare', groups, sites);
    expect(results.length).toBeGreaterThanOrEqual(2);
    expect(results[0]?.name).toBe('Cloudflare');
    expect(results[0]?.icon).toBe('https://dash.cloudflare.com/favicon.ico');
    expect(results[1]?.name).toBe('Cloudflare Docs');
  });

  it('supports multi-keyword space-separated AND search across fields', () => {
    const results = searchInternal('cloudflare d1', groups, sites);
    expect(results).toHaveLength(1);
    expect(results[0]?.id).toBe(11);
  });

  it('matches sites by group name and notes', () => {
    const byNote = searchInternal('主力部署', groups, sites);
    expect(byNote).toHaveLength(1);
    expect(byNote[0]?.id).toBe(10);

    const byGroup = searchInternal('AI 对话', groups, sites);
    expect(byGroup).toHaveLength(1);
    expect(byGroup[0]?.id).toBe(12);
  });

  it('supports Chinese pinyin initials, subsequence fuzzy match, and internal_url search', () => {
    expect(getPinyinInitials('常用工具')).toBe('cygj');
    expect(getPinyinInitials('开发')).toBe('kf');
    expect(getPinyinInitials('学习')).toBe('xx');
    expect(getPinyinInitials('影视')).toBe('ys');
    expect(getPinyinInitials('资料')).toBe('zl');
    expect(getPinyinInitials('研究生课程')).toBe('yjskc');

    const byPinyinGroup = searchInternal('cygj', groups, sites);
    expect(byPinyinGroup.some((r) => r.type === 'group' && r.name === '常用工具')).toBe(true);

    const byPinyinSite = searchInternal('zxgs', groups, sites);
    expect(byPinyinSite.some((r) => r.type === 'site' && r.id === 13)).toBe(true);

    const byFuzzy = searchInternal('cgpt', groups, sites);
    expect(byFuzzy.some((r) => r.type === 'site' && r.id === 12)).toBe(true);

    const byInternalUrl = searchInternal('192.168.1.10', groups, sites);
    expect(byInternalUrl.some((r) => r.type === 'site' && r.id === 12)).toBe(true);
  });
});
