import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { fmtBytes, fmtDuration, platformMeta } from '../utils';
import { CheckIcon, DownloadIcon, FilmIcon, MusicIcon, SpinnerIcon } from '../icons';

const chipBase =
  'rounded-xl border px-3 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40';
const chipOn =
  'border-indigo-500 bg-indigo-50/80 ring-2 ring-indigo-500/10 dark:border-indigo-400/70 dark:bg-indigo-400/10';
const chipOff =
  'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50 dark:border-white/10 dark:bg-white/[0.02] dark:hover:bg-white/[0.06]';

export default function VideoPreview({ video, onDownload, submitting }) {
  const qualities = video.qualities || [];
  const defaultHeight = useMemo(() => {
    if (!qualities.length) return null;
    const exact = qualities.find((q) => q.height === 1080);
    if (exact) return exact.height;
    const below = qualities.find((q) => q.height < 1080);
    return (below || qualities[0]).height;
  }, [qualities]);

  const [mediaType, setMediaType] = useState('video');
  const [height, setHeight] = useState(defaultHeight);
  const [audioFormat, setAudioFormat] = useState('mp3');
  const [imageOk, setImageOk] = useState(true);

  useEffect(() => {
    setMediaType('video');
    setHeight(defaultHeight);
    setAudioFormat('mp3');
    setImageOk(true);
  }, [video.url, defaultHeight]);

  const platform = platformMeta(video.extractor || video.url);
  const selected = qualities.find((q) => q.height === height) || qualities[0];
  const audioSize = video.audio?.size || 0;
  const estimate = mediaType === 'video' ? selected?.size || 0 : audioSize;

  const submit = () =>
    onDownload({
      url: video.url,
      title: video.title,
      thumbnail: video.thumbnail,
      extractor: video.extractor,
      media_type: mediaType,
      height: mediaType === 'video' ? height : null,
      audio_format: audioFormat,
    });

  return (
    <section className="mt-6 animate-fade-up overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-sm shadow-zinc-900/[0.03] dark:border-white/10 dark:bg-white/[0.03]">
      <div className="flex flex-col gap-5 p-4 sm:flex-row sm:p-5">
        <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-zinc-100 to-zinc-200 dark:from-white/10 dark:to-white/[0.03] sm:w-[236px]">
          {video.thumbnail && imageOk ? (
            <img
              src={api.thumbnail(video.thumbnail)}
              alt={video.title}
              referrerPolicy="no-referrer"
              onError={() => setImageOk(false)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-zinc-400 dark:text-zinc-500">
              <FilmIcon className="h-8 w-8" />
            </div>
          )}
          {video.duration > 0 && (
            <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
              {fmtDuration(video.duration)}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <div className="flex items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-white/10 dark:text-zinc-300">
              <span className={`h-1.5 w-1.5 rounded-full ${platform.color}`} />
              {platform.name}
            </span>
            {video.uploader && (
              <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">{video.uploader}</span>
            )}
          </div>
          <h2 className="mt-2 line-clamp-2 text-[17px] font-semibold leading-snug tracking-tight">
            {video.title}
          </h2>
          <div className="mt-1.5 text-xs text-zinc-400 dark:text-zinc-500">
            {qualities.length > 0 ? `${qualities.length} 种清晰度` : '可下载'}
            {video.duration > 0 ? ` · 时长 ${fmtDuration(video.duration)}` : ''}
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-zinc-100 px-4 py-4 dark:border-white/[0.06] sm:px-5">
        <div className="inline-flex rounded-xl bg-zinc-100 p-1 dark:bg-white/[0.06]">
          <button
            type="button"
            onClick={() => setMediaType('video')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${
              mediaType === 'video'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-white/15 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <FilmIcon className="h-3.5 w-3.5" />
            视频 + 音频
          </button>
          <button
            type="button"
            onClick={() => setMediaType('audio')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition ${
              mediaType === 'audio'
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-white/15 dark:text-white'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            <MusicIcon className="h-3.5 w-3.5" />
            仅音频
          </button>
        </div>

        {mediaType === 'video' ? (
          qualities.length > 0 ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {qualities.map((quality) => {
                const active = quality.height === selected?.height;
                return (
                  <button
                    key={quality.height}
                    type="button"
                    onClick={() => setHeight(quality.height)}
                    className={`${chipBase} ${active ? chipOn : chipOff}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold tabular-nums">{quality.label}</span>
                      {active && <CheckIcon className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-zinc-400 dark:text-zinc-500">
                      {quality.has_audio ? '含音轨' : '视频流'}
                      {quality.size ? ` · ${fmtBytes(quality.size)}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-zinc-400">未获取到可选清晰度，将自动下载最佳画质。</p>
          )
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'mp3', label: 'MP3', hint: '192 kbps · 兼容性最佳' },
              { key: 'm4a', label: 'M4A', hint: '原始 AAC 音质' },
            ].map((option) => {
              const active = audioFormat === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setAudioFormat(option.key)}
                  className={`${chipBase} ${active ? chipOn : chipOff}`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold">{option.label}</span>
                    {active && <CheckIcon className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-zinc-400 dark:text-zinc-500">{option.hint}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-col gap-3 pt-0.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-zinc-400 dark:text-zinc-500">
            {mediaType === 'video'
              ? `自动封装为 MP4${selected?.has_audio === false ? '，并合并音轨' : ''}`
              : '自动提取音轨'}
            {estimate > 0 ? ` · 预计 ${fmtBytes(estimate)}` : ''}
          </p>
          <button
            type="button"
            onClick={submit}
            disabled={submitting}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 text-[13px] font-medium text-white shadow-sm transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {submitting ? <SpinnerIcon className="h-4 w-4" /> : <DownloadIcon className="h-[18px] w-[18px]" />}
            {mediaType === 'video' ? '开始下载' : `提取 ${audioFormat.toUpperCase()}`}
          </button>
        </div>
      </div>
    </section>
  );
}
