import { AlertIcon, CheckIcon } from '../icons';

export default function Toasts({ toasts }) {
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[70] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col items-center gap-2 sm:left-auto sm:right-5 sm:translate-x-0 sm:items-end">
      {toasts.map((toast) => {
        const tone =
          toast.type === 'error'
            ? 'border-red-200 bg-red-50/95 text-red-700 dark:border-red-400/20 dark:bg-red-950/85 dark:text-red-200'
            : toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50/95 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-950/85 dark:text-emerald-200'
              : 'border-zinc-200 bg-white/95 text-zinc-700 dark:border-white/10 dark:bg-[#18181b]/95 dark:text-zinc-200';
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex w-full items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px] shadow-lg shadow-zinc-900/5 backdrop-blur-xl animate-fade-up ${tone}`}
          >
            <span className="mt-0.5 shrink-0">
              {toast.type === 'error' ? <AlertIcon className="h-4 w-4" /> : <CheckIcon className="h-4 w-4" />}
            </span>
            <span className="leading-snug">{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}
