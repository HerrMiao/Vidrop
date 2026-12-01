import { useMemo, useState } from 'react';
import { api } from '../api';
import {
  ACTIVE_STATES,
  STATUS_META,
  fmtBytes,
  fmtEta,
  fmtSpeed,
  platformMeta,
} from '../utils';
import { DownloadIcon, FolderIcon, SpinnerIcon, TrashIcon } from '../icons';

const actionCls =
  'inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11.5px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100';

function Thumb({ job }) {
  const [ok, setOk] = useState(true);
  if (!job.thumbnail || !ok) {
    return <div className="h-full w-full bg-zinc-100 dark:bg-white/[0.06]" />;
  }
  return (
    <img
      src={api.thumbnail(job.thumbnail)}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setOk(false)}
      className="h-full w-full object-cover"
    />
  );
}

function JobCard({ job, onCancel, onDelete, onOpenFolder, canReveal }) {
  const meta = STATUS_META[job.state] || STATUS_META.queued;
  const active = ACTIVE_STATES.includes(job.state);
  const percent = Math.min(100, Math.max(0, job.progress || 0));
  const platform = platformMeta(job.extractor || job.url);
  const typeLabel =
    job.media_type === 'audio'
      ? job.audio_format.toUpperCase()
      : job.height
        ? `${job.height}p · MP4`
        : 'MP4';

  return (
    <article className="animate-fade-up rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-sm shadow-zinc-900/[0.02] dark:border-white/10 dark:bg-white/[0.03] sm:p-4">
      <div className="flex items-start gap-3">
        <div className="hidden h-[52px] w-[88px] shrink-0 overflow-hidden rounded-lg sm:block">
          <Thumb job={job} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-[13.5px] font-medium leading-snug" title={job.title}>
                {job.title}
              </h3>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                <span className={`h-1.5 w-1.5 rounded-full ${platform.color}`} />
                <span>{platform.name}</span>
                <span>·</span>
                <span>{typeLabel}</span>
                {job.state === 'completed' && job.total_bytes > 0 && (
                  <>
                    <span>·</span>
                    <span>{fmtBytes(job.total_bytes)}</span>
                  </>
                )}
              </div>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.chip}`}>
              {meta.label}
            </span>
          </div>

          {(active || job.state === 'completed') && (
            <div className="mt-2.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-white/10">
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                    job.state === 'completed'
                      ? 'bg-emerald-500'
                      : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                  }`}
                  style={{ width: `${job.state === 'completed' ? 100 : Math.max(2, percent)}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                <span className="flex items-center gap-1.5">
                  {active && job.state !== 'downloading' && <SpinnerIcon className="h-3 w-3" />}
                  {job.state === 'completed'
                    ? '已保存到本地'
                    : job.state === 'merging'
                      ? '正在合并音视频…'
                      : job.state === 'preparing'
                        ? '正在准备…'
                        : job.state === 'queued'
                          ? '等待开始'
                          : `${percent.toFixed(0)}%`}
                </span>
                <span className="flex items-center gap-3">
                  {job.state === 'downloading' && job.speed ? <span>{fmtSpeed(job.speed)}</span> : null}
                  {job.state === 'downloading' && job.eta ? <span>{fmtEta(job.eta)}</span> : null}
                  {job.state === 'downloading' && job.total_bytes > 0 ? (
                    <span>
                      {fmtBytes(job.downloaded_bytes)} / {fmtBytes(job.total_bytes)}
                    </span>
                  ) : null}
                </span>
              </div>
            </div>
          )}

          {job.state === 'error' && job.error && (
            <p className="mt-2 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-red-600 dark:bg-red-400/10 dark:text-red-300">
              {job.error}
            </p>
          )}

          <div className="-ml-1.5 mt-2 flex flex-wrap items-center gap-0.5">
            {active && (
              <button type="button" className={actionCls} onClick={() => onCancel(job.id)}>
                取消
              </button>
            )}
            {job.state === 'completed' && (
              <>
                {canReveal && (
                  <button type="button" className={actionCls} onClick={() => onOpenFolder(job.id)}>
                    <FolderIcon className="h-3.5 w-3.5" />
                    打开文件夹
                  </button>
                )}
                <a href={`/api/jobs/${job.id}/file`} className={actionCls}>
                  <DownloadIcon className="h-3.5 w-3.5" />
                  保存到本机
                </a>
              </>
            )}
            {!active && (
              <button
                type="button"
                className={`${actionCls} hover:text-red-500 dark:hover:text-red-400`}
                onClick={() => onDelete(job.id)}
              >
                <TrashIcon className="h-3.5 w-3.5" />
                删除
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function JobList({ jobs, onCancel, onDelete, onOpenFolder, canReveal = true }) {
  const activeCount = useMemo(
    () => jobs.filter((job) => ACTIVE_STATES.includes(job.state)).length,
    [jobs]
  );

  if (!jobs.length) {
    return (
      <section className="mt-10">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[15px] font-semibold tracking-tight">下载任务</h2>
        </div>
        <div className="mt-3 rounded-2xl border border-dashed border-zinc-200 px-4 py-10 text-center dark:border-white/10">
          <p className="text-[13px] text-zinc-400 dark:text-zinc-500">
            暂无下载任务，解析链接后点击「开始下载」即可加入队列
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-10">
      <div className="mb-3 flex items-center justify-between px-1">
        <h2 className="text-[15px] font-semibold tracking-tight">下载任务</h2>
        <span className="text-[11.5px] text-zinc-400 dark:text-zinc-500">
          {activeCount > 0 ? `${activeCount} 个进行中 · ` : ''}共 {jobs.length} 个
        </span>
      </div>
      <div className="space-y-2.5">
        {jobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            onCancel={onCancel}
            onDelete={onDelete}
            onOpenFolder={onOpenFolder}
            canReveal={canReveal}
          />
        ))}
      </div>
    </section>
  );
}
