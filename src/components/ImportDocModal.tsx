import React, { useRef, useState } from 'react';
import { Upload, X, FileText, AlertCircle, Check } from 'lucide-react';
import {
  analyzeAndFormatText,
  formatBOQToHtml,
  parseBOQ,
  type BoqResult,
  type TableParseStats,
} from '../lib/docParser';

interface ImportDocModalProps {
  open: boolean;
  onClose: () => void;
  onExtracted: (html: string, rawText: string) => void;
}

export const ImportDocModal: React.FC<ImportDocModalProps> = ({
  open,
  onClose,
  onExtracted,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [rawText, setRawText] = useState('');
  const [formattedHtml, setFormattedHtml] = useState('');
  const [hasTables, setHasTables] = useState(false);
  const [boqResult, setBoqResult] = useState<BoqResult | null>(null);
  const [stats, setStats] = useState<TableParseStats | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open) return null;

  const reset = () => {
    setStatus('');
    setProgress(0);
    setRawText('');
    setFormattedHtml('');
    setHasTables(false);
    setBoqResult(null);
    setStats(null);
    setErrorMsg('');
  };

  const processExtractedText = (text: string, nativeHtml?: string) => {
    const cleaned = text.trim();
    if (!cleaned) {
      throw new Error('No readable text found in document.');
    }
    setRawText(cleaned);

    const boq = parseBOQ(cleaned);
    if (boq.isBOQ) {
      setBoqResult(boq);
      setFormattedHtml(formatBOQToHtml(boq));
      setHasTables(true);
      setStats({
        tables: boq.sections.length,
        rows: boq.sections.reduce((acc, s) => acc + s.rows.length, 0),
        fixes: ['Structured Bill of Quantities sections'],
      });
    } else {
      setBoqResult(null);
      const analyzed = analyzeAndFormatText(cleaned, nativeHtml);
      setFormattedHtml(analyzed.html);
      setHasTables(analyzed.hasTables);
      setStats(analyzed.stats);
    }
  };

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('File exceeds the 20 MB limit.');
      return;
    }

    reset();
    const ext = (file.name.split('.').pop() || '').toLowerCase();

    try {
      if (ext === 'txt' || ext === 'csv' || ext === 'md') {
        setStatus('Reading text file...');
        setProgress(50);
        const txt = await file.text();
        processExtractedText(txt);
        setProgress(100);
        setStatus('Document parsed successfully');
      } else if (ext === 'docx' || ext === 'doc') {
        setStatus('Parsing Word document...');
        setProgress(35);
        const mammoth = await import('mammoth');
        const arrayBuffer = await file.arrayBuffer();
        const [rawRes, htmlRes] = await Promise.all([
          mammoth.extractRawText({ arrayBuffer }),
          mammoth.convertToHtml({ arrayBuffer }),
        ]);
        processExtractedText(rawRes.value || '', htmlRes.value || undefined);
        setProgress(100);
        setStatus('Word document parsed');
      } else if (ext === 'pdf') {
        setStatus('Loading PDF reader...');
        setProgress(20);
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const maxPages = Math.min(pdf.numPages, 20);
        let fullText = '';

        for (let p = 1; p <= maxPages; p++) {
          setStatus(`Reading PDF page ${p} of ${maxPages}...`);
          setProgress(20 + Math.round((p / maxPages) * 60));
          const page = await pdf.getPage(p);
          const content = await page.getTextContent();
          const pageText = content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ');
          fullText += pageText + '\n\n';
        }

        if (fullText.trim().length < 40) {
          setStatus('Scanned PDF detected — running OCR on first page...');
          setProgress(70);
          const firstPage = await pdf.getPage(1);
          const viewport = firstPage.getViewport({ scale: 2 });
          const canvas = document.createElement('canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            await firstPage.render({ canvasContext: ctx, viewport, canvas }).promise;
            const Tesseract = await import('tesseract.js');
            const ocr = await Tesseract.recognize(canvas, 'eng');
            fullText = ocr.data.text || fullText;
          }
        }

        processExtractedText(fullText);
        setProgress(100);
        setStatus('PDF extracted successfully');
      } else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
        setStatus('Running OCR on scanned image...');
        setProgress(30);
        const Tesseract = await import('tesseract.js');
        const ocr = await Tesseract.recognize(file, 'eng', {
          logger: (m) => {
            if (m.status === 'recognizing text' && typeof m.progress === 'number') {
              setProgress(30 + Math.round(m.progress * 65));
            }
          },
        });
        processExtractedText(ocr.data.text || '');
        setProgress(100);
        setStatus('Scan OCR completed');
      } else {
        setErrorMsg('Unsupported file type. Use .pdf, .docx, .txt, .png, or .jpg.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not extract text from this file. Try a clearer scan or .docx.'
      );
      setStatus('');
      setProgress(0);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full sm:max-w-4xl max-h-[92vh] overflow-y-auto bg-[#F7F5F0] dark:bg-[#141416] text-[#181615] dark:text-[#F4F1EA] border-t sm:border border-black/15 dark:border-white/15 rounded-t-2xl sm:rounded-none p-5 sm:p-8 shadow-2xl">
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1 bg-black/20 dark:bg-white/20 rounded-full mx-auto mb-4"
        />
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-black/10 dark:border-white/10">
          <div>
            <p className="text-xs uppercase tracking-[0.16em] text-[#8E6B10] dark:text-[#D4AF37] font-semibold">
              Document Intelligence
            </p>
            <h2 id="import-modal-title" className="font-display text-xl sm:text-2xl font-semibold mt-1">
              Import Document, BOQ, or Scan
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-black/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileRef.current?.click()}
          className={`mt-6 border border-dashed p-8 text-center transition-colors cursor-pointer ${
            dragOver
              ? 'border-[#C9A227] bg-[#C9A227]/10'
              : 'border-black/20 dark:border-white/20 bg-white dark:bg-[#1C1C1F] hover:border-[#C9A227]'
          }`}
        >
          <Upload className="w-7 h-7 mx-auto text-[#8E6B10] dark:text-[#D4AF37]" />
          <p className="font-semibold text-sm mt-3">
            Drop a Word file, PDF, BOQ sheet, or scanned image
          </p>
          <p className="text-xs text-[#6B655E] dark:text-[#9E978E] mt-1">
            Supports .docx, .pdf, .txt, .png, .jpg · Maximum 20 MB · Automatically structures BOQ tables and paragraphs
          </p>
          <span className="inline-block mt-4 px-4 py-2 bg-[#C9A227] text-[#111111] text-xs font-semibold">
            Select File
          </span>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.csv,.md,.pdf,.docx,.doc,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => void handleFiles(e.target.files)}
          />
        </div>

        {errorMsg && (
          <div className="mt-4 p-3.5 border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {status && (
          <div className="mt-4 p-4 border border-black/10 dark:border-white/10 bg-white dark:bg-[#1C1C1F]">
            <div className="flex items-center justify-between text-xs mb-2">
              <div className="flex items-center gap-2 font-medium">
                <FileText className="w-3.5 h-3.5 text-[#8E6B10] dark:text-[#D4AF37]" />
                <span>{status}</span>
                {boqResult?.isBOQ && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#8E6B10] dark:text-[#D4AF37] font-semibold">
                      BOQ Detected
                    </span>
                  </>
                )}
                {!boqResult?.isBOQ && hasTables && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#8E6B10] dark:text-[#D4AF37] font-semibold">
                      Tables Repaired
                    </span>
                  </>
                )}
              </div>
              <span className="font-mono-tabular font-semibold">{progress}%</span>
            </div>
            <div className="h-1.5 bg-black/8 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#C9A227] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            {stats && (
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-[#6B655E] dark:text-[#9E978E] font-mono-tabular">
                <span>Tables: {stats.tables}</span>
                <span aria-hidden="true">·</span>
                <span>Rows: {stats.rows}</span>
                {stats.fixes.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans">{stats.fixes[0]}</span>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {formattedHtml && (
          <div className="mt-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-2">
                  Extracted Raw Text
                </div>
                <pre className="h-60 overflow-y-auto p-3.5 text-xs bg-white dark:bg-[#1C1C1F] border border-black/10 dark:border-white/10 whitespace-pre-wrap font-mono-tabular">
                  {rawText.slice(0, 4000)}
                </pre>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-2">
                  Formatted Letterhead Structure
                </div>
                <div
                  className="h-60 overflow-y-auto p-4 bg-white text-[#181615] border border-black/10 text-xs leading-relaxed a4-content"
                  dangerouslySetInnerHTML={{ __html: formattedHtml.slice(0, 25000) }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={reset}
                className="px-4 py-2 text-xs font-medium border border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => {
                  onExtracted(formattedHtml, rawText);
                  onClose();
                }}
                className="px-5 py-2.5 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Insert onto Letterhead</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
