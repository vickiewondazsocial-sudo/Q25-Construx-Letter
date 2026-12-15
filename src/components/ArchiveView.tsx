import React, { useMemo, useState } from 'react';
import {
  Search,
  FileDown,
  FileArchive,
  Copy,
  Trash2,
  FolderOpen,
  FileSpreadsheet,
  Send,
} from 'lucide-react';
import type { Letter, LetterStatus } from '../types/letter';

interface ArchiveViewProps {
  letters: Letter[];
  loading: boolean;
  isAdmin: boolean;
  onOpenLetter: (letter: Letter) => void;
  onDuplicateLetter: (letter: Letter) => void;
  onExportPdf: (letter: Letter) => void;
  onSendLetter: (letter: Letter) => void;
  onTrashLetter: (letter: Letter) => void;
  onExportCsv: (letters: Letter[]) => void;
  onExportZip: (letters: Letter[]) => void;
  onNewLetter: () => void;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  letters,
  loading,
  isAdmin,
  onOpenLetter,
  onDuplicateLetter,
  onExportPdf,
  onSendLetter,
  onTrashLetter,
  onExportCsv,
  onExportZip,
  onNewLetter,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LetterStatus>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');

  const activeLetters = useMemo(() => letters.filter((l) => !l.isDeleted), [letters]);

  const years = useMemo(() => {
    const set = new Set(activeLetters.map((l) => (l.letterDate || '').slice(0, 4)).filter(Boolean));
    return Array.from(set).sort().reverse();
  }, [activeLetters]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeLetters.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (yearFilter !== 'all' && !(l.letterDate || '').startsWith(yearFilter)) return false;
      if (!q) return true;
      return (
        l.referenceNo.toLowerCase().includes(q) ||
        l.recipientName.toLowerCase().includes(q) ||
        l.recipientTitle.toLowerCase().includes(q) ||
        l.subject.toLowerCase().includes(q)
      );
    });
  }, [activeLetters, searchQuery, statusFilter, yearFilter]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-black/10 dark:border-white/10">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#8E6B10] dark:text-[#D4AF37] font-semibold">
            Correspondence Ledger
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold mt-1">Official Archive</h1>
        </div>
        <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onExportCsv(filtered)}
            disabled={filtered.length === 0}
            className="min-h-[44px] sm:min-h-[36px] px-3.5 text-xs font-medium border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] hover:border-[#C9A227] flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onExportZip(filtered)}
            disabled={filtered.length === 0}
            className="min-h-[44px] sm:min-h-[36px] px-3.5 text-xs font-medium border border-black/15 dark:border-white/15 bg-white dark:bg-[#141416] hover:border-[#C9A227] flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileArchive className="w-3.5 h-3.5" />
            <span>Backup PDFs (ZIP)</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B655E] dark:text-[#9E978E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reference, recipient, or subject..."
            className="w-full min-h-[44px] sm:min-h-[40px] pl-9 pr-3 text-sm bg-white dark:bg-[#141416] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex-1 sm:flex-none grid grid-cols-4 sm:flex items-center p-1 bg-[#EFECE5] dark:bg-[#1C1C1F] border border-black/8 dark:border-white/8">
            {(['all', 'draft', 'final', 'sent'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white dark:bg-[#141416] text-[#181615] dark:text-[#F4F1EA] shadow-xs'
                    : 'text-[#6B655E] dark:text-[#9E978E] hover:text-[#181615] dark:hover:text-[#F4F1EA]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            aria-label="Filter archive by year"
            className="min-h-[44px] sm:min-h-[40px] px-3 text-xs font-medium bg-white dark:bg-[#141416] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
          >
            <option value="all">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Loading / Empty / Table List */}
      {loading ? (
        <div className="border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] divide-y divide-black/8 dark:divide-white/8">
          {[1, 2, 3].map((row) => (
            <div key={row} className="p-5 flex items-center justify-between gap-4 animate-pulse">
              <div className="space-y-2 flex-1">
                <div className="h-3.5 w-44 bg-black/10 dark:bg-white/10" />
                <div className="h-4 w-72 bg-black/10 dark:bg-white/10" />
              </div>
              <div className="h-8 w-36 bg-black/10 dark:bg-white/10" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-8 sm:p-12 text-center space-y-3">
          <h3 className="font-display text-xl font-semibold">No letters match this view</h3>
          <p className="text-sm text-[#6B655E] dark:text-[#9E978E] max-w-md mx-auto">
            {activeLetters.length === 0
              ? 'Compose your first executive letter on official Q25 Luxury Construx stationery to begin building your archive.'
              : 'Try adjusting your search query, status filter, or year selection.'}
          </p>
          {activeLetters.length === 0 && (
            <button
              type="button"
              onClick={onNewLetter}
              className="mt-2 min-h-[44px] px-5 py-2.5 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold cursor-pointer"
            >
              Compose First Letter
            </button>
          )}
        </div>
      ) : (
        <div className="border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] divide-y divide-black/8 dark:divide-white/8">
          {filtered.map((letter) => {
            const canTrash = isAdmin || letter.status === 'draft';
            return (
              <div
                key={letter.id}
                className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAF9F6] dark:hover:bg-[#19191C] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B655E] dark:text-[#9E978E]">
                    <span className="font-mono-tabular font-semibold text-[#181615] dark:text-[#F4F1EA]">
                      {letter.referenceNo}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold uppercase tracking-wider text-[11px] ${
                        letter.status === 'final'
                          ? 'text-[#8E6B10] dark:text-[#D4AF37]'
                          : letter.status === 'sent'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-[#6B655E] dark:text-[#9E978E]'
                      }`}
                    >
                      {letter.status}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{letter.letterDate}</span>
                    {letter.signatureApplied && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>CEO Signed</span>
                      </>
                    )}
                  </div>
                  <div className="font-semibold text-sm text-[#181615] dark:text-[#F4F1EA] truncate">
                    {letter.recipientName || 'Untitled Recipient'}
                    {letter.recipientTitle ? ` — ${letter.recipientTitle}` : ''}
                  </div>
                  <div className="text-xs text-[#57524C] dark:text-[#A8A29A] truncate">
                    {letter.subject || 'No subject specified'}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenLetter(letter)}
                    className="min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border border-black/12 dark:border-white/12 hover:border-[#C9A227] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Open</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportPdf(letter)}
                    className="min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border border-black/12 dark:border-white/12 hover:border-[#C9A227] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendLetter(letter)}
                    className="min-h-[44px] sm:min-h-[36px] px-3 text-xs font-semibold bg-[#C9A227]/15 border border-[#C9A227]/50 text-[#8E6B10] dark:text-[#D4AF37] hover:bg-[#C9A227] hover:text-[#111111] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Email / WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateLetter(letter)}
                    className="min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border border-black/12 dark:border-white/12 hover:border-[#C9A227] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicate</span>
                  </button>
                  {canTrash && (
                    <button
                      type="button"
                      onClick={() => onTrashLetter(letter)}
                      title="Move to Trash"
                      aria-label={`Move ${letter.referenceNo} to Trash`}
                      className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[36px] px-3 text-xs font-medium border border-black/12 dark:border-white/12 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Trash</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
