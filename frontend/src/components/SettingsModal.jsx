import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { fmtBytes } from '../utils';
import { AlertIcon, CheckIcon, FolderIcon, SpinnerIcon, XIcon } from '../icons';

const inputCls =
  'h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-[13px] outline-none transition placeholder:text-zinc-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-100 dark:placeholder:text-zinc-500';

const COOKIE_MODES = [
  { key: 'none', label: '不使用' },
  { key: 'file', label: 'cookies.txt' },
  { key: 'browser', label: '读取浏览器' },
];

const BROWSERS = ['chrome', 'edge', 'firefox', 'brave', 'safari'];

function Section({ title, hint, children }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-[12.5px] font-medium text-zinc-700 dark:text-zinc-300">{title}</label>
        {hint ? <span className="text-[11px] text-zinc-400 dark:text-zinc-500">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

export default function SettingsModal({ open, settings, health, onClose, onRefresh, notify }) {
  const [form, setForm] = useState(null);
  const [cookieText, setCookieText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingCookies, setSavingCookies] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (open && settings) {
      setForm({
        download_dir: settings.download_dir || '',
        proxy: settings.proxy || '',
        cookies_mode: settings.cookies_mode || 'none',
        cookies_browser: settings.cookies_browser || 'chrome',
        ffmpeg_path: settings.ffmpeg_path || '',
      });
      setCookieText('');
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !form) return null;

  const patch = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    setSaving(true);
    try {
      await api.saveSettings(form);
      await onRefresh();
      notify('设置已保存', 'success');
      onClose();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const saveCookies = async () => {
    if (!cookieText.trim()) {
      notify('请先粘贴或上传 cookies.txt 内容', 'error');
      return;
    }
    setSavingCookies(true);
    try {
      await api.saveCookies(cookieText);
      await onRefresh();
      setCookieText('');
      notify('Cookies 已保存', 'success');
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setSavingCookies(false);
    }
  };

  const onFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setCookieText(text);
      notify(`已读取 ${file.name}，点击「保存 Cookies」生效`, 'info');
    } catch (error) {
      notify('读取文件失败', 'error');
    } finally {
      event.target.value = '';
    }
  };

  const openDir = async () => {
    try {
      await api.openDownloadDir();
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm animate-fade-in sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl animate-fade-up dark:border-white/10 dark:bg-[#111113] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4 dark:border-white/[0.06]">
          <h3 className="text-[15px] font-semibold tracking-tight">设置</h3>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <Section title="保存位置" hint="对之后新建的任务生效">
            <div className="flex gap-2">
              <input
                value={form.download_dir}
                onChange={(event) => patch('download_dir', event.target.value)}
                placeholder="例如 C:\Users\me\Downloads\Videos"
                className={inputCls}
              />
              {health?.can_reveal !== false && (
                <button
                  type="button"
                  onClick={openDir}
                  title="打开文件夹"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-zinc-200 text-zinc-500 transition hover:bg-zinc-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10"
                >
                  <FolderIcon className="h-[18px] w-[18px]" />
                </button>
              )}
            </div>
          </Section>

          <Section title="网络代理" hint="支持 HTTP / SOCKS5">
            <input
              value={form.proxy}
              onChange={(event) => patch('proxy', event.target.value)}
              placeholder="http://127.0.0.1:7890"
              className={inputCls}
            />
            <p className="text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              访问海外平台受限时填写，留空表示直连。
            </p>
          </Section>

          <Section
            title="Cookies"
            hint={settings.cookies_exists ? `已导入 ${fmtBytes(settings.cookies_size)}` : '用于登录可见内容'}
          >
            <div className="inline-flex w-full rounded-xl bg-zinc-100 p-1 dark:bg-white/[0.06]">
              {COOKIE_MODES.map((mode) => (
                <button
                  key={mode.key}
                  type="button"
                  onClick={() => patch('cookies_mode', mode.key)}
                  className={`flex-1 rounded-lg px-2 py-1.5 text-[12px] font-medium transition ${
                    form.cookies_mode === mode.key
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-white/15 dark:text-white'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {form.cookies_mode === 'file' && (
              <div className="space-y-2 pt-1">
                <textarea
                  value={cookieText}
                  onChange={(event) => setCookieText(event.target.value)}
                  placeholder="# Netscape HTTP Cookie File&#10;粘贴从浏览器扩展导出的 cookies.txt 内容..."
                  rows={4}
                  spellCheck={false}
                  className="w-full resize-none rounded-xl border border-zinc-200 bg-white px-3 py-2 font-mono text-[11.5px] leading-relaxed outline-none transition placeholder:font-sans placeholder:text-zinc-400 focus:border-indigo-400 focus:ring-4 focus:ring-indigo-500/10 dark:border-white/10 dark:bg-white/[0.04] dark:text-zinc-200"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="h-8 rounded-lg border border-zinc-200 px-2.5 text-[11.5px] font-medium text-zinc-600 transition hover:bg-zinc-50 dark:border-white/10 dark:text-zinc-300 dark:hover:bg-white/10"
                    >
                      选择 cookies.txt
                    </button>
                    <input ref={fileRef} type="file" accept=".txt,text/plain" onChange={onFile} className="hidden" />
                    {settings.cookies_exists && (
                      <span className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                        <CheckIcon className="h-3 w-3" />已存在
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={saveCookies}
                    disabled={savingCookies}
                    className="flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-[11.5px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
                  >
                    {savingCookies && <SpinnerIcon className="h-3 w-3" />}
                    保存 Cookies
                  </button>
                </div>
              </div>
            )}

            {form.cookies_mode === 'browser' && (
              <div className="pt-1">
                <select
                  value={form.cookies_browser}
                  onChange={(event) => patch('cookies_browser', event.target.value)}
                  className={inputCls}
                >
                  {BROWSERS.map((browser) => (
                    <option key={browser} value={browser}>
                      {browser}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
                  需要先关闭浏览器，否则可能读取失败。
                </p>
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              B 站 1080P+/4K、会员视频或 YouTube 年龄限制视频需要登录 Cookies。
            </p>
          </Section>

          <Section title="FFmpeg 路径" hint="可选">
            <input
              value={form.ffmpeg_path}
              onChange={(event) => patch('ffmpeg_path', event.target.value)}
              placeholder="留空自动检测 PATH 中的 ffmpeg"
              className={inputCls}
            />
          </Section>

          <div className="rounded-xl border border-zinc-100 bg-zinc-50/60 px-3.5 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.03]">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-zinc-500 dark:text-zinc-400">yt-dlp</span>
              <span className="font-mono text-zinc-600 dark:text-zinc-300">
                {health?.yt_dlp || settings.ytdlp_version || '—'}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11.5px]">
              <span className="text-zinc-500 dark:text-zinc-400">FFmpeg</span>
              <span
                className={`flex items-center gap-1 ${
                  health?.ffmpeg ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {health?.ffmpeg ? (
                  <>
                    <CheckIcon className="h-3 w-3" />已检测到
                  </>
                ) : (
                  <>
                    <AlertIcon className="h-3 w-3" />未安装
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-100 px-5 py-3.5 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl px-4 text-[13px] font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/10"
          >
            关闭
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-[13px] font-medium text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            {saving && <SpinnerIcon className="h-4 w-4" />}
            保存设置
          </button>
        </div>
      </div>
    </div>
  );
}
