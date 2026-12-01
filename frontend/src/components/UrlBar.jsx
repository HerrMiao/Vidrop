import { useRef } from 'react';
import { ClipboardIcon, LinkIcon, SpinnerIcon, XIcon } from '../icons';

export default function UrlBar({ url, setUrl, onParse, parsing, notify }) {
  const inputRef = useRef(null);

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        notify('剪贴板为空', 'error');
        return;
      }
      setUrl(text.trim());
      inputRef.current?.focus();
    } catch (e) {
      notify('无法读取剪贴板，请手动粘贴链接', 'error');
    }
  };

  const submit = (event) => {
    event.preventDefault();
    onParse();
  };

  return (
    <form onSubmit={submit} className="group relative">
      <div className="flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white py-2 pl-3.5 pr-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition focus-within:border-indigo-400 focus-within:shadow-[0_0_0_4px_rgba(99,102,241,0.1)] dark:border-white/10 dark:bg-white/[0.04] dark:focus-within:border-indigo-400/70">
        <LinkIcon className="h-[18px] w-[18px] shrink-0 text-zinc-400" />
        <input
          ref={inputRef}
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="粘贴视频链接，例如 https://www.bilibili.com/video/BV..."
          spellCheck={false}
          autoComplete="off"
          className="h-10 w-full min-w-0 bg-transparent text-[14px] outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500"
        />
        {url && (
          <button
            type="button"
            onClick={() => {
              setUrl('');
              inputRef.current?.focus();
            }}
            title="清空"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-white/10 dark:hover:text-zinc-200"
          >
            <XIcon className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={paste}
          className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100 sm:flex"
        >
          <ClipboardIcon className="h-4 w-4" />
          粘贴
        </button>
        <button
          type="submit"
          disabled={parsing || !url.trim()}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-[13px] font-medium text-white shadow-sm transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 sm:px-5"
        >
          {parsing ? <SpinnerIcon className="h-4 w-4" /> : null}
          {parsing ? '解析中' : '解析'}
        </button>
      </div>
    </form>
  );
}
