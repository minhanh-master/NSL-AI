import { BookOpenCheck } from 'lucide-react';

export type AppView = 'workspace' | 'database' | 'guide';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onResetWorkspace: () => void;
}

export function TopBar({ activeView, onNavigate, onResetWorkspace }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-emerald-900/10 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:gap-6 sm:px-6 sm:py-3.5 lg:px-8">
        {/* Zone 1: Brand mark (single-line) */}
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="flex min-w-0 items-center gap-2 text-left sm:gap-2.5 sm:whitespace-nowrap sm:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
        >
          <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-emerald-900 text-white shrink-0">
            <BookOpenCheck className="h-4 w-4 sm:h-4.5 sm:w-4.5" aria-hidden="true" />
          </span>
          <span className="truncate font-display text-[13px] font-bold tracking-tight text-emerald-950 sm:text-lg sm:whitespace-nowrap">
            TÍCH HỢP NĂNG LỰC SỐ - AI
          </span>
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => onNavigate('workspace')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeView === 'workspace'
                ? 'border-emerald-800 text-emerald-950 font-semibold'
                : 'border-transparent text-slate-600 hover:text-emerald-900 hover:border-emerald-300'
            }`}
          >
            Tích hợp giáo án
          </button>
          <button
            type="button"
            onClick={() => onNavigate('database')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeView === 'database'
                ? 'border-emerald-800 text-emerald-950 font-semibold'
                : 'border-transparent text-slate-600 hover:text-emerald-900 hover:border-emerald-300'
            }`}
          >
            Cơ sở dữ liệu NLS – AI
          </button>
          <button
            type="button"
            onClick={() => onNavigate('guide')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
              activeView === 'guide'
                ? 'border-emerald-800 text-emerald-950 font-semibold'
                : 'border-transparent text-slate-600 hover:text-emerald-900 hover:border-emerald-300'
            }`}
          >
            Hướng dẫn sử dụng
          </button>
        </nav>

        {/* Zone 3: 1 Primary CTA button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              onNavigate('workspace');
              onResetWorkspace();
            }}
            className="rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-900 whitespace-nowrap shrink-0 sm:px-4 sm:py-2 sm:text-sm"
          >
            Giáo án mới
          </button>
        </div>
      </div>

      {/* Mobile compact nav row */}
      <nav aria-label="Điều hướng di động" className="flex md:hidden items-center gap-4 overflow-x-auto border-t border-slate-100 px-4 py-2 text-xs font-medium">
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className={`whitespace-nowrap shrink-0 py-1 ${
            activeView === 'workspace' ? 'text-emerald-900 font-semibold underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          Tích hợp giáo án
        </button>
        <button
          type="button"
          onClick={() => onNavigate('database')}
          className={`whitespace-nowrap shrink-0 py-1 ${
            activeView === 'database' ? 'text-emerald-900 font-semibold underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          Cơ sở dữ liệu NLS – AI
        </button>
        <button
          type="button"
          onClick={() => onNavigate('guide')}
          className={`whitespace-nowrap shrink-0 py-1 ${
            activeView === 'guide' ? 'text-emerald-900 font-semibold underline underline-offset-4' : 'text-slate-600'
          }`}
        >
          Hướng dẫn sử dụng
        </button>
      </nav>
    </header>
  );
}
