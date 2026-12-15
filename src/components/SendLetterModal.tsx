import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Share2,
  X,
} from 'lucide-react';
import {
  buildMailtoUrl,
  buildWhatsAppUrl,
  formatLetterPlainText,
} from '../lib/shareExport';
import type { Letter } from '../types/letter';

interface SendLetterModalProps {
  open: boolean;
  letter: Letter | null;
  onClose: () => void;
  onDownloadPdf: (letter: Letter) => Promise<void>;
  onNativeSharePdf: (letter: Letter) => Promise<void>;
}

export const SendLetterModal: React.FC<SendLetterModalProps> = ({
  open,
  letter,
  onClose,
  onDownloadPdf,
  onNativeSharePdf,
}) => {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [attachPdfFirst, setAttachPdfFirst] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busyChannel, setBusyChannel] = useState<'native' | 'email' | 'whatsapp' | null>(null);

  const plainLetterText = useMemo(
    () => (letter ? formatLetterPlainText(letter, true) : ''),
    [letter]
  );

  const emailSubject = useMemo(() => {
    if (!letter) return '';
    const ref = letter.referenceNo ? `${letter.referenceNo} — ` : '';
    return `${ref}${letter.subject || 'Official Correspondence — Q25 Luxury Construx'}`;
  }, [letter]);

  const mailtoHref = useMemo(
    () => buildMailtoUrl(recipientEmail, emailSubject, plainLetterText),
    [recipientEmail, emailSubject, plainLetterText]
  );

  const whatsappHref = useMemo(
    () => buildWhatsAppUrl(whatsappPhone, plainLetterText),
    [whatsappPhone, plainLetterText]
  );

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  if (!open || !letter) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainLetterText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handlePreparePdf = async (channel: 'email' | 'whatsapp') => {
    if (!attachPdfFirst) return;
    setBusyChannel(channel);
    try {
      await onDownloadPdf(letter);
    } finally {
      setBusyChannel(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-modal-title"
    >
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto bg-[#F7F5F0] dark:bg-[#141416] text-[#181615] dark:text-[#F4F1EA] border-t sm:border border-black/15 dark:border-white/15 rounded-t-2xl sm:rounded-none p-5 sm:p-7 shadow-2xl">
        {/* Mobile Drag Handle */}
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-black/20 dark:bg-white/20 rounded-full mx-auto mb-4"
        />

        <div className="flex items-start justify-between gap-4 pb-4 border-b border-black/10 dark:border-white/10">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#8E6B10] dark:text-[#D4AF37] font-semibold">
              Dispatch Correspondence
            </p>
            <h2
              id="send-modal-title"
              className="font-display text-xl sm:text-2xl font-semibold mt-0.5 truncate"
            >
              Export to Email &amp; WhatsApp
            </h2>
            <p className="text-xs text-[#6B655E] dark:text-[#9E978E] mt-1 font-mono-tabular truncate">
              {letter.referenceNo} · {letter.recipientName || 'Recipient'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dispatch dialog"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Mobile Native PDF Share (Directly attaches PDF on iOS/Android) */}
          {canNativeShare && (
            <div className="p-4 bg-white dark:bg-[#1C1C1F] border border-[#C9A227]/50 space-y-2.5">
              <div className="text-xs font-semibold text-[#181615] dark:text-[#F4F1EA]">
                Direct Mobile PDF Share
              </div>
              <p className="text-xs text-[#6B655E] dark:text-[#9E978E]">
                Attach the official A4 PDF directly into WhatsApp, Mail, or Gmail using your device share sheet.
              </p>
              <button
                type="button"
                disabled={busyChannel !== null}
                onClick={async () => {
                  setBusyChannel('native');
                  try {
                    await onNativeSharePdf(letter);
                  } finally {
                    setBusyChannel(null);
                  }
                }}
                className="w-full min-h-[44px] px-4 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>
                  {busyChannel === 'native'
                    ? 'Preparing A4 PDF...'
                    : 'Share A4 PDF to WhatsApp / Email'}
                </span>
              </button>
            </div>
          )}

          {/* Download PDF Toggle */}
          <label className="min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-3 bg-white dark:bg-[#1C1C1F] border border-black/10 dark:border-white/10 text-xs cursor-pointer">
            <span className="text-[#181615] dark:text-[#F4F1EA]">
              Also download A4 PDF file when opening Email or WhatsApp
            </span>
            <input
              type="checkbox"
              checked={attachPdfFirst}
              onChange={(e) => setAttachPdfFirst(e.target.checked)}
              className="w-4 h-4 accent-[#C9A227] shrink-0"
            />
          </label>

          {/* WhatsApp Dispatch */}
          <div className="p-4 bg-white dark:bg-[#1C1C1F] border border-black/10 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Send via WhatsApp</span>
              </span>
              <span className="text-[11px] text-[#6B655E] dark:text-[#9E978E]">
                Number optional
              </span>
            </div>
            <input
              type="tel"
              inputMode="tel"
              value={whatsappPhone}
              onChange={(e) => setWhatsappPhone(e.target.value)}
              placeholder="Recipient WhatsApp (e.g. +2348103706865)"
              className="w-full min-h-[44px] px-3 text-sm font-mono-tabular bg-[#F7F5F0] dark:bg-[#141416] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
            />
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void handlePreparePdf('whatsapp')}
              className="w-full min-h-[44px] px-4 bg-[#181615] dark:bg-[#F4F1EA] text-white dark:text-[#111111] hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-2 transition-opacity"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {busyChannel === 'whatsapp'
                  ? 'Downloading PDF...'
                  : attachPdfFirst
                  ? 'Download PDF & Open WhatsApp'
                  : 'Open in WhatsApp'}
              </span>
            </a>
          </div>

          {/* Email Dispatch */}
          <div className="p-4 bg-white dark:bg-[#1C1C1F] border border-black/10 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#8E6B10] dark:text-[#D4AF37]" />
                <span>Send via Email</span>
              </span>
              <span className="text-[11px] text-[#6B655E] dark:text-[#9E978E]">
                Pre-fills subject &amp; text
              </span>
            </div>
            <input
              type="email"
              inputMode="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="Recipient email (e.g. client@company.com)"
              className="w-full min-h-[44px] px-3 text-sm bg-[#F7F5F0] dark:bg-[#141416] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
            />
            <a
              href={mailtoHref}
              onClick={() => void handlePreparePdf('email')}
              className="w-full min-h-[44px] px-4 border border-black/15 dark:border-white/15 bg-[#EFECE5] dark:bg-[#141416] hover:border-[#C9A227] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Mail className="w-4 h-4" />
              <span>
                {busyChannel === 'email'
                  ? 'Downloading PDF...'
                  : attachPdfFirst
                  ? 'Download PDF & Compose Email'
                  : 'Open Email App'}
              </span>
            </a>
          </div>

          {/* Utility Row: Copy Text / Download PDF Only */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] px-4 text-xs font-medium border border-black/12 dark:border-white/12 bg-white dark:bg-[#1C1C1F] hover:border-[#C9A227] flex items-center justify-center gap-2 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Letter Text Copied' : 'Copy Letter Text'}</span>
            </button>
            <button
              type="button"
              onClick={() => void onDownloadPdf(letter)}
              className="min-h-[44px] px-4 text-xs font-medium border border-black/12 dark:border-white/12 bg-white dark:bg-[#1C1C1F] hover:border-[#C9A227] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download A4 PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
