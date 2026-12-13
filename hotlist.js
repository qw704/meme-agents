// B 站热点: 优先用每日轮换的内置库 (离线可玩);
// 同时尝试几个 CORS 友好的热榜源, 成功则混入拉取到的热词, 失败 2 秒内静默回落。
// B 站官方 API 有跨域与风控限制 (实测 403), 因此不作为唯一来源。

import { dailyHotWords, deriveEntry } from './content/memes.js';

const KEY = 'meme-agents.submissions';
export const CUSTOM_KEY = KEY;

const ENDPOINTS = [
  {
    url: 'https://api.bilibili.com/x/web-interface/search/square?limit=12',
    pick: (json) => (json?.data?.trending?.list || []).map((it) => it.keyword || it.show_name),
  },
];

export function loadSubmissions() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((w) => typeof w === 'string' && w.trim()).slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function saveSubmission(word) {
  const list = loadSubmissions();
  const clean = word.trim().slice(0, 12);
  if (!clean) return list;
  if (!list.includes(clean)) list.unshift(clean);
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 12)));
  } catch {}
  return list;
}

/// 尝试在线拉取; 任何异常都 resolve 为 null。
async function fetchRemote(timeoutMs = 2200) {
  for (const endpoint of ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(endpoint.url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      clearTimeout(timer);
      if (!response.ok) continue;
      const json = await response.json();
      const words = endpoint.pick(json).filter((w) => typeof w === 'string' && w.length > 1 && w.length < 16);
      if (words.length >= 5) return words.slice(0, 8);
    } catch {
      // 跨域/超时/解析失败: 静默跳过
    }
  }
  return null;
}

/// 组装今日热点词条: 每日固定 3 条 + 玩家投稿 + 可选网络热词。
export async function loadTodayHot(date = new Date(), options = {}) {
  const base = options.daily || dailyHotWords(date, 3);
  const entries = base.map((h) => ({ ...h }));
  let source = '内置热梗库 (今日轮换)';
  if (options.online !== false) {
    const remote = await fetchRemote(options.timeoutMs);
    if (remote?.length) {
      source = `热榜接口 + 内置库 (${remote[0]} 等 ${remote.length} 条)`;
      for (const word of remote) {
        if (entries.length >= 6) break;
        if (!entries.some((e) => e.word === word)) entries.push({ ...deriveEntry(word), hot: true });
      }
    }
  }
  for (const word of options.submissions || []) {
    if (entries.some((e) => e.word === word)) continue;
    entries.push({ ...deriveEntry(word), custom: true });
  }
  return { entries: entries.slice(0, 8), source };
}