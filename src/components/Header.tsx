import { Search } from 'lucide-react';

interface HeaderProps {
  onOpenSearch: () => void;
}

export function Header({ onOpenSearch }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-400/15 bg-[#060B14]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <a
          href="#overview"
          className="text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
        >
          Isobar
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
        >
          <a
            href="#overview"
            className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded px-1 py-0.5"
          >
            Overview
          </a>
          <a
            href="#map"
            className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded px-1 py-0.5"
          >
            Weather Map
          </a>
          <a
            href="#hourly"
            className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded px-1 py-0.5"
          >
            Hourly
          </a>
          <a
            href="#daily"
            className="whitespace-nowrap shrink-0 transition-colors duration-150 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded px-1 py-0.5"
          >
            7-Day Forecast
          </a>
        </nav>

        <button
          type="button"
          onClick={onOpenSearch}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-cyan-400/35 bg-cyan-500/12 px-4 text-sm font-medium text-cyan-200 whitespace-nowrap shrink-0 transition-colors duration-150 hover:border-cyan-300/60 hover:bg-cyan-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Search City</span>
        </button>
      </div>
    </header>
  );
}
