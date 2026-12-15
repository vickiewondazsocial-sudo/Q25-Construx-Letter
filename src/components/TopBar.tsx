import React from 'react';
import { Plus } from 'lucide-react';
import type { AppView } from '../types/letter';

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNewLetter: () => void;
  archiveCount: number;
  trashCount: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onSelectView,
  onNewLetter,
  archiveCount,
  trashCount,
}) => {
  const navItems: { id: AppView; label: string }[] = [
    { id: 'editor', label: 'Compose' },
    { id: 'archive', label: archiveCount > 0 ? `Archive (${archiveCount})` : 'Archive' },
    { id: 'templates', label: 'Templates' },
    { id: 'trash', label: trashCount > 0 ? `Trash (${trashCount})` : 'Trash' },
  ];

  return (
    <header className="no-print md:sticky md:top-0 z-30 bg-[#F7F5F0]/95 dark:bg-[#0B0B0C]/95 backdrop-blur-md border-b border-black/10 dark:border-white/10">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-14 md:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('editor')}
          className="font-display text-base sm:text-xl font-semibold tracking-tight text-[#181615] dark:text-[#F4F1EA] whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] flex items-center"
        >
          Q25 Construx Letter
        </button>

        {/* Zone 2: 4 Single-line Navigation Links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Workspace sections">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#181615] dark:text-[#F4F1EA]'
                    : 'text-[#6B655E] dark:text-[#9E978E] hover:text-[#181615] dark:hover:text-[#F4F1EA]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#C9A227]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary CTA */}
        <button
          type="button"
          onClick={onNewLetter}
          className="min-h-[40px] px-3.5 sm:px-4 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Letter</span>
        </button>
      </div>
    </header>
  );
};
