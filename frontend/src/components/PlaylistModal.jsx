import { useEffect, useState } from 'react';
import { fmtDuration } from '../utils';
import { CheckIcon, DownloadIcon, ListIcon, SpinnerIcon, XIcon } from '../icons';

const QUALITY_OPTIONS = [
  { key: 'best', label: '最高画质', height: null },
  { key: '2160', label: '≤ 4K', height: 2160 },
  { key: '1080', label: '≤ 1080p', height: 1080 },
  { key: '720', label: '≤ 720p', height: 720 },
];

export default function PlaylistModal({ playlist, onSubmit, onClose, submitting }) {
  const entries = playlist.entries || [];
  const [selected, setSelected] = useState(() => new Set(entries.map((entry) => entry.index)));
  const [quality, setQuality] = useState('1080');

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggle = (index) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const allSelected = selected.size === entries.length && entries.length > 0;
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(entries.map((e) => e.index)));

  const height = QUALITY_OPTIONS.find((q) => q.key === quality)?.height ?? null;

  const submit = () => {
    const chosen = entries.filter((entry) => selected.has(entry.index) && entry.url);
    onSubmit(chosen, height);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm animate-fade-in sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl animate-fade-up dark:border-white/10 dark:bg-[#111113] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-5 py-4 dark:border-white/[0.06]">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300">
              <ListIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate text-[15px] font-semibold tracking-tight">{playlist.title}</h3>
              <p className="mt-0.5 text-xs text-zinc-400">
                检测到播放列表 / 多 P 视频 · 共 {entries.length} 个条目
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-5 py-2.5 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={toggleAll}
            className="flex items-center gap-2 text-[12.5px] font-medium text-zinc-600 transition hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
          >
            <span
              className={`grid h-4 w-4 place-items-center rounded border transition ${
                allSelected
                  ? 'border-indigo-500 bg-indigo-500 text-white'
                  : 'border-zinc-300 bg-white dark:border-white/25 dark:bg-transparent'
              }`}
            >
              {allSelected && <CheckIcon className="h-3 w-3" />}
            </span>
            {allSelected ? '取消全选' : '全选'}
          </button>
          <div className="flex items-center gap-1">
            {QUALITY_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setQuality(option.key)}
                className={`rounded-lg px-2 py-1 text-[11.5px] font-medium transition ${
                  quality === option.key
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/10'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {entries.map((entry) => {
            const active = selected.has(entry.index);
            return (
              <button
                key={`${entry.index}-${entry.id}`}
                type="button"
                onClick={() => toggle(entry.index)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-zinc-50 dark:hover:bg-white/[0.04]"
              >
                <span
                  className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded border transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-500 text-white'
                      : 'border-zinc-300 bg-white dark:border-white/25 dark:bg-transparent'
                  }`}
                >
                  {active && <CheckIcon className="h-3 w-3" />}
                </span>
                <span className="w-6 shrink-0 text-center text-[11px] tabular-nums text-zinc-400">
                  {entry.index}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-zinc-700 dark:text-zinc-200">
                  {entry.title}
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-zinc-400">
                  {entry.duration ? fmtDuration(entry.duration) : ''}
                </span>
              </button>
            );
          })}
          {entries.length === 0 && (
            <p className="py-10 text-center text-sm text-zinc-400">该播放列表没有可下载的条目</p>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-zinc-100 px-5 py-3.5 dark:border-white/[0.06]">
          <p className="text-xs text-zinc-400">已选择 {selected.size} 项</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl px-4 text-[13px] font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/10"
            >
              取消
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={submitting || selected.size === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-[13px] font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              {submitting ? <SpinnerIcon className="h-4 w-4" /> : <DownloadIcon className="h-4 w-4" />}
              加入下载队列
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
