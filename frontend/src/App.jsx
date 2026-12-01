import { useCallback, useEffect, useState } from 'react';
import Header from './components/Header';
import UrlBar from './components/UrlBar';
import VideoPreview from './components/VideoPreview';
import PlaylistModal from './components/PlaylistModal';
import JobList from './components/JobList';
import SettingsModal from './components/SettingsModal';
import Toasts from './components/Toasts';
import { api } from './api';
import { AlertIcon } from './icons';
import { validateVideoUrl } from './utils';

function PreviewSkeleton() {
  return (
    <div className="mt-6 animate-pulse overflow-hidden rounded-2xl border border-zinc-200/80 bg-white p-5 dark:border-white/10 dark:bg-white/[0.03]">
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="aspect-video w-full rounded-xl bg-zinc-100 dark:bg-white/[0.06] sm:w-[236px]" />
        <div className="flex-1 space-y-3 py-1">
          <div className="h-3 w-24 rounded bg-zinc-100 dark:bg-white/[0.06]" />
          <div className="h-5 w-4/5 rounded bg-zinc-100 dark:bg-white/[0.06]" />
          <div className="h-3 w-2/5 rounded bg-zinc-100 dark:bg-white/[0.06]" />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-3 gap-2">
        <div className="h-14 rounded-xl bg-zinc-100 dark:bg-white/[0.06]" />
        <div className="h-14 rounded-xl bg-zinc-100 dark:bg-white/[0.06]" />
        <div className="h-14 rounded-xl bg-zinc-100 dark:bg-white/[0.06]" />
      </div>
    </div>
  );
}

export default function App() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('vidrop-theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  const [url, setUrl] = useState('');
  const [parsing, setParsing] = useState(false);
  const [preview, setPreview] = useState(null);
  const [playlist, setPlaylist] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState(null);
  const [health, setHealth] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submittingPlaylist, setSubmittingPlaylist] = useState(false);

  const notify = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('vidrop-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const refreshHealth = useCallback(async () => {
    try {
      setHealth(await api.health());
    } catch (error) {
      /* backend offline */
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      setSettings(await api.settings());
    } catch (error) {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    refreshHealth();
    refreshSettings();
  }, [refreshHealth, refreshSettings]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const data = await api.jobs();
        if (alive) setJobs(data.jobs || []);
      } catch (error) {
        /* ignore transient failures */
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleParse = async () => {
    const value = url.trim();
    if (!value) {
      notify('请先粘贴视频链接', 'error');
      return;
    }
    const preCheck = validateVideoUrl(value);
    if (preCheck) {
      notify(preCheck, 'error');
      return;
    }
    setParsing(true);
    setPreview(null);
    setPlaylist(null);
    try {
      const data = await api.parse(value);
      if (data.kind === 'playlist') {
        if (!data.entries?.length) {
          notify('该播放列表没有可下载的条目', 'error');
          return;
        }
        setPlaylist(data);
      } else {
        setPreview(data);
      }
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setParsing(false);
    }
  };

  const handleDownload = async (payload) => {
    setSubmitting(true);
    try {
      const job = await api.addJob(payload);
      setJobs((prev) => [job, ...prev.filter((item) => item.id !== job.id)]);
      notify('已加入下载队列', 'success');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePlaylistSubmit = async (entries, height) => {
    if (!entries.length) {
      notify('请至少选择一个条目', 'error');
      return;
    }
    setSubmittingPlaylist(true);
    let added = 0;
    try {
      for (const entry of entries) {
        try {
          await api.addJob({
            url: entry.url,
            title: entry.title,
            thumbnail: entry.thumbnail,
            extractor: playlist?.extractor || '',
            media_type: 'video',
            height,
          });
          added += 1;
        } catch (error) {
          /* skip broken entries */
        }
      }
      if (added > 0) {
        notify(`已添加 ${added} 个下载任务`, 'success');
        setPlaylist(null);
      } else {
        notify('所选条目均无法加入队列', 'error');
      }
    } finally {
      setSubmittingPlaylist(false);
    }
  };

  const cancelJob = async (id) => {
    try {
      await api.cancelJob(id);
      notify('任务已取消');
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const deleteJob = async (id) => {
    try {
      await api.deleteJob(id);
      setJobs((prev) => prev.filter((job) => job.id !== id));
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  const openFolder = async (id) => {
    try {
      await api.openFolder(id);
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  return (
    <div className="relative min-h-screen">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[460px] bg-[radial-gradient(60%_100%_at_50%_0%,rgba(99,102,241,0.14),transparent_72%)] dark:bg-[radial-gradient(60%_100%_at_50%_0%,rgba(99,102,241,0.2),transparent_72%)]"
      />

      <Header dark={dark} onToggleTheme={() => setDark((prev) => !prev)} onSettings={() => setSettingsOpen(true)} />

      <main className="mx-auto w-full max-w-3xl px-5 pb-24 pt-12 sm:pt-16">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white/70 px-2.5 py-1 text-[11px] font-medium text-zinc-500 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/[0.05] dark:text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            yt-dlp 驱动 · 支持 1000+ 网站
          </span>
          <h1 className="mt-4 text-[32px] font-semibold leading-[1.15] tracking-tight sm:text-[42px]">
            粘贴链接，把视频
            <span className="bg-gradient-to-r from-indigo-500 to-violet-500 bg-clip-text text-transparent">
              保存到本地
            </span>
          </h1>
          <p className="mx-auto mt-3 max-w-md text-[13.5px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            支持 YouTube、Bilibili、抖音、腾讯视频、X 等平台，选择清晰度后一键下载高清视频或提取音频。
          </p>
        </div>

        <div className="mt-8">
          <UrlBar url={url} setUrl={setUrl} onParse={handleParse} parsing={parsing} notify={notify} />
        </div>

        {health && !health.ffmpeg && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/80 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/[0.08] dark:text-amber-200">
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              未检测到 FFmpeg：1080p 及以上画质需要合并音视频，音视频转码也会失败。请安装 FFmpeg
              后重启应用（安装方法见 README），或在设置中填写 FFmpeg 路径。
            </p>
          </div>
        )}

        {parsing && <PreviewSkeleton />}

        {preview && !parsing && (
          <VideoPreview video={preview} onDownload={handleDownload} submitting={submitting} />
        )}

        <JobList
          jobs={jobs}
          onCancel={cancelJob}
          onDelete={deleteJob}
          onOpenFolder={openFolder}
          canReveal={health?.can_reveal !== false}
        />

        <footer className="mt-16 text-center text-[11px] text-zinc-400 dark:text-zinc-600">
          本地运行 · 数据不上传 · 请遵守各平台的使用条款与版权规定
        </footer>
      </main>

      {playlist && (
        <PlaylistModal
          playlist={playlist}
          onSubmit={handlePlaylistSubmit}
          onClose={() => setPlaylist(null)}
          submitting={submittingPlaylist}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        health={health}
        onClose={() => setSettingsOpen(false)}
        onRefresh={async () => {
          await Promise.all([refreshSettings(), refreshHealth()]);
        }}
        notify={notify}
      />

      <Toasts toasts={toasts} />
    </div>
  );
}
