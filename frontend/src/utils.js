export function fmtBytes(bytes) {
  if (!bytes || bytes <= 0) return '未知';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = Number(bytes);
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[index]}`;
}

export function fmtSpeed(bytesPerSecond) {
  if (!bytesPerSecond || bytesPerSecond <= 0) return '';
  return `${fmtBytes(bytesPerSecond)}/s`;
}

export function fmtDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function fmtEta(seconds) {
  if (seconds == null || seconds < 0) return '';
  const total = Math.round(seconds);
  if (total < 60) return `剩余 ${Math.max(1, total)} 秒`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `剩余 ${m} 分 ${s} 秒`;
}

const PLATFORM_MAP = [
  { keys: ['youtube', 'youtu.be'], name: 'YouTube', color: 'bg-red-500' },
  { keys: ['bilibili', 'bili'], name: 'Bilibili', color: 'bg-sky-500' },
  { keys: ['douyin', 'tiktok'], name: '抖音', color: 'bg-zinc-900 dark:bg-white' },
  { keys: ['twitter', 'x.com'], name: 'X', color: 'bg-zinc-800' },
  { keys: ['vqq', 'tencent', 'qq'], name: '腾讯视频', color: 'bg-emerald-500' },
  { keys: ['iqiyi'], name: '爱奇艺', color: 'bg-green-500' },
  { keys: ['youku'], name: '优酷', color: 'bg-blue-500' },
  { keys: ['vimeo'], name: 'Vimeo', color: 'bg-cyan-500' },
  { keys: ['twitch'], name: 'Twitch', color: 'bg-purple-500' },
  { keys: ['kuaishou'], name: '快手', color: 'bg-orange-500' },
  { keys: ['ixigua', 'xigua'], name: '西瓜视频', color: 'bg-rose-500' },
  { keys: ['weibo'], name: '微博', color: 'bg-amber-500' },
  { keys: ['facebook'], name: 'Facebook', color: 'bg-blue-600' },
  { keys: ['instagram'], name: 'Instagram', color: 'bg-pink-500' },
  { keys: ['dailymotion'], name: 'Dailymotion', color: 'bg-indigo-500' },
  { keys: ['netflix'], name: 'Netflix', color: 'bg-red-600' },
];

export function platformMeta(key) {
  const raw = (key || '').toLowerCase();
  const found = PLATFORM_MAP.find((item) => item.keys.some((k) => raw.includes(k)));
  if (found) return found;
  return { name: key || '视频', color: 'bg-zinc-400' };
}

export const STATUS_META = {
  queued: {
    label: '排队中',
    chip: 'bg-zinc-100 text-zinc-600 dark:bg-white/10 dark:text-zinc-300',
  },
  preparing: {
    label: '解析中',
    chip: 'bg-amber-50 text-amber-600 dark:bg-amber-400/10 dark:text-amber-300',
  },
  downloading: {
    label: '下载中',
    chip: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300',
  },
  merging: {
    label: '合并中',
    chip: 'bg-violet-50 text-violet-600 dark:bg-violet-400/10 dark:text-violet-300',
  },
  completed: {
    label: '已完成',
    chip: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-400/10 dark:text-emerald-300',
  },
  error: {
    label: '失败',
    chip: 'bg-red-50 text-red-600 dark:bg-red-400/10 dark:text-red-300',
  },
  canceled: {
    label: '已取消',
    chip: 'bg-zinc-100 text-zinc-500 dark:bg-white/10 dark:text-zinc-400',
  },
};

export const ACTIVE_STATES = ['queued', 'preparing', 'downloading', 'merging'];

/**
 * Validate URL shape before sending to backend. Returns null if OK,
 * or a user-facing reason string that explains why the URL is not a
 * direct video / playlist page.
 */
export function validateVideoUrl(url) {
  const raw = (url || '').trim();
  if (!raw) return null;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const path = u.pathname.replace(/\/+$/, '');

  const isDouyin = host === 'douyin.com';
  const isBili = host === 'bilibili.com' || host === 'm.bilibili.com';
  const isYt = host === 'youtube.com' || host === 'm.youtube.com';

  // --- Douyin ---
  if (isDouyin) {
    // Acceptable: /video/<id>, /note/<id>, short v.douyin.com handled by yt-dlp
    if (!path || path === '' || path === '/' || path === '/homepage') {
      return '抖音首页不支持解析，请粘贴具体视频页面地址（形如 douyin.com/video/…）';
    }
    if (path.startsWith('/video/')) return null;
    if (path.startsWith('/note/')) return null;
    if (path.startsWith('/user/')) return null; // user page may yield a playlist
    // Everything else is a channel/feed page
    return (
      '抖音频道页不支持解析，请粘贴具体视频页面地址 ' +
      '(形如 douyin.com/video/74xxxxxxxx)'
    );
  }

  // --- Bilibili ---
  if (isBili) {
    if (!path || path === '' || path === '/') {
      return 'B 站首页不支持解析，请粘贴具体视频页面地址（形如 bilibili.com/video/BV…）';
    }
    if (path.startsWith('/video/') || path.startsWith('/bvid/')) return null;
    if (path.startsWith('/bangumi/')) return null;
    if (path.startsWith('/playlist/') || path.startsWith('/list/')) return null;
    if (path.startsWith('/read/')) return null;
    return 'B 站频道页不支持解析，请粘贴具体视频页面地址（形如 bilibili.com/video/BV…）';
  }

  // --- YouTube ---
  if (isYt) {
    if (!path || path === '' || path === '/') {
      return 'YouTube 首页不支持解析，请粘贴具体视频链接（youtube.com/watch?v=… 或 youtu.be/…）';
    }
    if (path === '/watch' || path === '/shorts' || path === '/live') return null;
    if (path.startsWith('/watch') || path.startsWith('/shorts/') || path.startsWith('/live/')) return null;
    if (path.startsWith('/playlist')) return null;
    if (path.startsWith('/embed/')) return null;
    return 'YouTube 频道页不支持解析，请粘贴具体视频链接';
  }

  // generic short links handled by yt-dlp
  return null;
}
