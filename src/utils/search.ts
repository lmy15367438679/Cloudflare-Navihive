/**
 * 站内搜索工具函数（支持空格多关键词 AND 分词 + 相关度权重排序）
 */

import type { Group, Site } from '../API/http';

/**
 * 搜索结果项
 */
export interface SearchResultItem {
  type: 'site' | 'group';
  id: number;
  groupId?: number; // site 才有
  groupName?: string; // site 才有
  name: string;
  url?: string; // site 才有
  icon?: string; // site 才有
  description?: string;
  notes?: string; // site 才有
  matchedFields: string[]; // 匹配到的字段名称，用于高亮显示
}

interface ScoredResult {
  item: SearchResultItem;
  score: number;
}

function tokenize(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

const PINYIN_BOUNDARIES: ReadonlyArray<readonly [string, string]> = [
  ['a', '阿'],
  ['b', '八'],
  ['c', '擦'],
  ['d', '搭'],
  ['e', '蛾'],
  ['f', '发'],
  ['g', '噶'],
  ['h', '哈'],
  ['j', '击'],
  ['k', '喀'],
  ['l', '垃'],
  ['m', '妈'],
  ['n', '拿'],
  ['o', '哦'],
  ['p', '啪'],
  ['q', '七'],
  ['r', '然'],
  ['s', '撒'],
  ['t', '他'],
  ['w', '哇'],
  ['x', '西'],
  ['y', '丫'],
  ['z', '匝'],
];

const zhCollator =
  typeof Intl !== 'undefined' ? new Intl.Collator('zh-Hans-CN', { sensitivity: 'base' }) : null;

const pinyinCache = new Map<string, string>();

function getCharPinyinInitial(ch: string): string {
  if (!zhCollator) return '';
  for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i--) {
    const entry = PINYIN_BOUNDARIES[i];
    if (entry && zhCollator.compare(ch, entry[1]) >= 0) {
      return entry[0];
    }
  }
  return '';
}

/**
 * 提取文本的拼音首字母序列（保留英文数字，汉字转首字母；带容量上限缓存）
 */
export function getPinyinInitials(text: string): string {
  if (!text) return '';
  const cached = pinyinCache.get(text);
  if (cached !== undefined) return cached;

  let out = '';
  for (const ch of text) {
    if (/[a-z0-9]/i.test(ch)) {
      out += ch.toLowerCase();
    } else if (/[\u4e00-\u9fff]/.test(ch)) {
      out += getCharPinyinInitial(ch);
    }
  }

  if (pinyinCache.size >= 2000) {
    pinyinCache.clear();
  }
  pinyinCache.set(text, out);
  return out;
}

/**
 * 字符子序列模糊匹配（例如 "cgpt" 匹配 "chatgpt"）
 */
export function isSubsequenceMatch(needle: string, haystack: string): boolean {
  if (!needle || !haystack || needle.length > haystack.length) return false;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (needle[i] === haystack[j]) i++;
  }
  return i === needle.length;
}

/**
 * 搜索站点（支持多词 AND 匹配与按字段权重打分）
 */
function searchSites(
  sites: Site[],
  tokens: string[],
  fullLowerQuery: string,
  groupsMap: Map<number, Group>
): ScoredResult[] {
  const results: ScoredResult[] = [];
  if (tokens.length === 0) return results;

  for (const site of sites) {
    if (site.id === undefined) continue;
    const group = groupsMap.get(site.group_id);
    const groupName = group?.name || '';

    const lowerName = (site.name || '').toLowerCase();
    const lowerUrl = (site.url || '').toLowerCase();
    const lowerInternalUrl = (site.internal_url || '').toLowerCase();
    const lowerDesc = (site.description || '').toLowerCase();
    const lowerNotes = (site.notes || '').toLowerCase();
    const lowerGroup = groupName.toLowerCase();
    const pinyinName = getPinyinInitials(site.name || '');
    const pinyinGroup = getPinyinInitials(groupName);

    let allTokensMatched = true;
    let score = 0;
    const matchedFieldSet = new Set<string>();

    for (const token of tokens) {
      let tokenScore = 0;
      if (lowerName === token) {
        tokenScore = Math.max(tokenScore, 100);
        matchedFieldSet.add('name');
      } else if (lowerName.startsWith(token)) {
        tokenScore = Math.max(tokenScore, 75);
        matchedFieldSet.add('name');
      } else if (lowerName.includes(token)) {
        tokenScore = Math.max(tokenScore, 55);
        matchedFieldSet.add('name');
      } else if (pinyinName && pinyinName.startsWith(token)) {
        tokenScore = Math.max(tokenScore, 60);
        matchedFieldSet.add('name');
      } else if (pinyinName && pinyinName.includes(token)) {
        tokenScore = Math.max(tokenScore, 45);
        matchedFieldSet.add('name');
      } else if (token.length >= 2 && isSubsequenceMatch(token, lowerName)) {
        tokenScore = Math.max(tokenScore, 35);
        matchedFieldSet.add('name');
      }

      if (lowerGroup && lowerGroup.includes(token)) {
        tokenScore = Math.max(tokenScore, 32);
        matchedFieldSet.add('group');
      } else if (pinyinGroup && pinyinGroup.includes(token)) {
        tokenScore = Math.max(tokenScore, 26);
        matchedFieldSet.add('group');
      }

      if (
        (lowerUrl && lowerUrl.includes(token)) ||
        (lowerInternalUrl && lowerInternalUrl.includes(token))
      ) {
        tokenScore = Math.max(tokenScore, 28);
        matchedFieldSet.add('url');
      }

      if (lowerDesc && lowerDesc.includes(token)) {
        tokenScore = Math.max(tokenScore, 20);
        matchedFieldSet.add('description');
      }

      if (lowerNotes && lowerNotes.includes(token)) {
        tokenScore = Math.max(tokenScore, 12);
        matchedFieldSet.add('notes');
      }

      if (tokenScore === 0) {
        allTokensMatched = false;
        break;
      }
      score += tokenScore;
    }

    if (!allTokensMatched) continue;

    // 整词连续命中额外加分
    if (lowerName === fullLowerQuery) score += 60;
    else if (lowerName.startsWith(fullLowerQuery)) score += 30;
    else if (lowerName.includes(fullLowerQuery)) score += 15;

    results.push({
      score,
      item: {
        type: 'site',
        id: site.id,
        groupId: site.group_id,
        groupName: groupName || '未知分组',
        name: site.name,
        url: site.url,
        icon: site.icon,
        description: site.description,
        notes: site.notes,
        matchedFields: Array.from(matchedFieldSet),
      },
    });
  }

  return results;
}

/**
 * 搜索分组
 */
function searchGroups(groups: Group[], tokens: string[], fullLowerQuery: string): ScoredResult[] {
  const results: ScoredResult[] = [];
  if (tokens.length === 0) return results;

  for (const group of groups) {
    if (group.id === undefined) continue;
    const lowerName = (group.name || '').toLowerCase();
    const pinyinGroup = getPinyinInitials(group.name || '');

    let allMatched = true;
    let score = 0;

    for (const token of tokens) {
      if (lowerName === token) score += 90;
      else if (lowerName.startsWith(token)) score += 65;
      else if (lowerName.includes(token)) score += 45;
      else if (pinyinGroup && pinyinGroup.startsWith(token)) score += 55;
      else if (pinyinGroup && pinyinGroup.includes(token)) score += 40;
      else {
        allMatched = false;
        break;
      }
    }

    if (!allMatched) continue;
    if (lowerName === fullLowerQuery) score += 40;

    results.push({
      score,
      item: {
        type: 'group',
        id: group.id,
        name: group.name,
        matchedFields: ['name'],
      },
    });
  }

  return results;
}

/**
 * 站内搜索主函数
 */
export function searchInternal(
  query: string,
  groups: Group[],
  sites: Site[],
  maxResults: number = 50
): SearchResultItem[] {
  try {
    const tokens = tokenize(query);
    if (tokens.length === 0) {
      return [];
    }

    const fullLowerQuery = query.trim().toLowerCase();
    const groupsMap = new Map<number, Group>();
    for (const group of groups) {
      if (group.id !== undefined) {
        groupsMap.set(group.id, group);
      }
    }

    const siteResults = searchSites(sites, tokens, fullLowerQuery, groupsMap);
    const groupResults = searchGroups(groups, tokens, fullLowerQuery);

    return [...siteResults, ...groupResults]
      .sort((a, b) => b.score - a.score)
      .slice(0, maxResults)
      .map((entry) => entry.item);
  } catch (error) {
    console.error('搜索出错:', error);
    return [];
  }
}

/**
 * 高亮匹配文本
 */
export function highlightMatch(text: string, query: string): string {
  if (!text || !query) return text;

  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const index = lowerText.indexOf(lowerQuery);

  if (index === -1) return text;

  const before = text.slice(0, index);
  const match = text.slice(index, index + query.length);
  const after = text.slice(index + query.length);

  return `${before}<mark>${match}</mark>${after}`;
}
