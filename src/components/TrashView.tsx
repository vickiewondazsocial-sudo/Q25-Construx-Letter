import React, { useMemo } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { Letter } from '../types/letter';

interface TrashViewProps {
  letters: Letter[];
  onRestore: (letter: Letter) => Promise<void>;
  onDeleteForever: (letter: Letter) => Promise<void>;
}

export const TrashView: React.FC<TrashViewProps> = ({
  letters,
  onRestore,
  onDeleteForever,
}) => {
  const trashed = useMemo(() => letters.filter((l) => l.isDeleted), [letters]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-8 space-y-6">
      <div className="pb-5 border-b border-black/10 dark:border-white/10">
        <p className="text-xs uppercase tracking-[0.16em] text-[#8E6B10] dark:text-[#D4AF37] font-semibold">
          Retention Window
        </p>
        <h1 className="font-display text-3xl font-semibold mt-1">Trash &amp; Recovery</h1>
        <p className="text-sm text-[#6B655E] dark:text-[#9E978E] mt-1">
          Deleted letters remain recoverable for 30 days before permanent removal.
        </p>
      </div>

      {trashed.length === 0 ? (
        <div className="border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-12 text-center">
          <h3 className="font-display text-xl font-semibold">Trash is empty</h3>
          <p className="text-sm text-[#6B655E] dark:text-[#9E978E] mt-1">
            Letters moved to Trash from the archive will appear here.
          </p>
        </div>
      ) : (
        <div className="border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] divide-y divide-black/8 dark:divide-white/8">
          {trashed.map((l) => {
            const refDate = new Date(l.deletedAt || l.updatedAt).getTime();
            const daysLeft = Math.max(
              0,
              30 - Math.floor((Date.now() - refDate) / (1000 * 60 * 60 * 24))
            );
            return (
              <div
                key={l.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-[#6B655E] dark:text-[#9E978E]">
                    <span className="font-mono-tabular font-semibold text-[#181615] dark:text-[#F4F1EA]">
                      {l.referenceNo}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{daysLeft} days remaining</span>
                  </div>
                  <div className="font-semibold text-sm truncate">
                    {l.recipientName || 'Untitled Recipient'}
                  </div>
                  <div className="text-xs text-[#6B655E] dark:text-[#9E978E] truncate">
                    {l.subject || 'No subject'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onRestore(l)}
                    className="h-9 px-3 text-xs font-medium border border-black/12 dark:border-white/12 hover:border-[#C9A227] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteForever(l)}
                    className="h-9 px-3 text-xs font-medium border border-black/12 dark:border-white/12 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Forever</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
