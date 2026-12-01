import { DownloadLogo, MoonIcon, SettingsIcon, SunIcon } from '../icons';

export default function Header({ dark, onToggleTheme, onSettings }) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-[#fafafa]/80 backdrop-blur-xl dark:border-white/10 dark:bg-[#09090b]/80">
      <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-5">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
            <DownloadLogo className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-tight">Vidrop</div>
            <div className="text-[11px] text-zinc-400 dark:text-zinc-500">全平台视频下载器</div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleTheme}
            title="切换主题"
            className="grid h-9 w-9 place-items-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
          >
            {dark ? <SunIcon className="h-[18px] w-[18px]" /> : <MoonIcon className="h-[18px] w-[18px]" />}
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <SettingsIcon className="h-[18px] w-[18px]" />
            <span className="hidden sm:inline">设置</span>
          </button>
        </div>
      </div>
    </header>
  );
}
