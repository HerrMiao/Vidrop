const BASE = '/api';

const DEFAULTS = { parse: 25000, default: 60000 };

async function request(path, options = {}, timeout) {
  const controller = new AbortController();
  const t = window.setTimeout(() => controller.abort(), timeout ?? DEFAULTS.default);
  try {
    const res = await fetch(BASE + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      signal: controller.signal,
    });
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = null;
    }
    if (!res.ok) {
      throw new Error((data && data.detail) || `请求失败（${res.status}）`);
    }
    return data;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('请求超时，请检查网络连接或稍后重试');
    }
    throw err;
  } finally {
    window.clearTimeout(t);
  }
}

export const api = {
  health: () => request('/health', {}, 10000),
  parse: (url) =>
    request('/parse', { method: 'POST', body: JSON.stringify({ url }) }, DEFAULTS.parse),
  jobs: () => request('/jobs', {}, 15000),
  addJob: (payload) =>
    request('/jobs', { method: 'POST', body: JSON.stringify(payload) }, DEFAULTS.default),
  cancelJob: (id) => request(`/jobs/${id}/cancel`, { method: 'POST' }, 15000),
  deleteJob: (id) => request(`/jobs/${id}`, { method: 'DELETE' }, 15000),
  openFolder: (id) => request(`/jobs/${id}/open-folder`, { method: 'POST' }, 15000),
  settings: () => request('/settings', {}, 15000),
  saveSettings: (payload) =>
    request('/settings', { method: 'PUT', body: JSON.stringify(payload) }, 15000),
  saveCookies: (content) =>
    request('/settings/cookies', { method: 'POST', body: JSON.stringify({ content }) }, 15000),
  openDownloadDir: () => request('/settings/open-dir', { method: 'POST' }, 15000),
  thumbnail: (url) => `/api/thumbnail?url=${encodeURIComponent(url)}`,
};
