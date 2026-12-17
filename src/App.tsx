import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Archive as ArchiveIcon,
  ChevronDown,
  ChevronUp,
  Download,
  FileUp,
  Image as ImageIcon,
  LayoutTemplate,
  LogOut,
  Moon,
  PenSquare,
  Printer,
  Send,
  SlidersHorizontal,
  Sun,
  Trash2 as TrashIcon,
} from 'lucide-react';
import { ArchiveView } from './components/ArchiveView';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImportDocModal } from './components/ImportDocModal';
import { LetterPreview } from './components/LetterPreview';
import { PwaInstallPrompt } from './components/PwaInstallPrompt';
import { RichToolbar } from './components/RichToolbar';
import { SendLetterModal } from './components/SendLetterModal';
import { TemplatesView } from './components/TemplatesView';
import { TopBar } from './components/TopBar';
import { TrashView } from './components/TrashView';
import {
  auth,
  createTemplateInFirestore,
  deleteTemplateInFirestore,
  fetchLetters,
  fetchTemplates,
  generateNextReferenceNo,
  makeSafeDocId,
  permanentlyDeleteLetterInFirestore,
  restoreLetterInFirestore,
  saveLetterToFirestore,
  signOutUser,
  syncUserProfile,
  trashLetterInFirestore,
} from './lib/firebase';
import {
  exportArchiveCsv,
  exportArchiveZip,
  exportLetterPdfAsJpg,
  exportLetterPdfVector,
  exportPagesAsJpgs,
} from './lib/pdfExport';
import {
  DEFAULT_MARGINS,
  type AppView,
  type Letter,
  type LetterStatus,
  type PageMargins,
  type TemplateItem,
  type UserProfile,
} from './types/letter';

function readInitialDark(): boolean {
  try {
    const saved = localStorage.getItem('q25_theme_dark');
    if (saved !== null) return saved === 'true';
  } catch {
    // ignore storage access issues
  }
  return false;
}

function readInitialMargins(): PageMargins {
  try {
    const raw = localStorage.getItem('q25_margins_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as PageMargins;
      if (parsed?.p1 && parsed?.p2) return parsed;
    }
  } catch {
    // ignore
  }
  return DEFAULT_MARGINS;
}

function letterFingerprint(l: Letter): string {
  return JSON.stringify({
    referenceNo: l.referenceNo,
    status: l.status,
    recipientName: l.recipientName,
    recipientTitle: l.recipientTitle,
    recipientAddress: l.recipientAddress,
    subject: l.subject,
    salutation: l.salutation,
    body: l.body,
    letterDate: l.letterDate,
    closingLine: l.closingLine,
    signatureApplied: l.signatureApplied,
  });
}

function WorkspaceApp() {
  const [dark, setDark] = useState<boolean>(readInitialDark);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [view, setView] = useState<AppView>('editor');
  const [letters, setLetters] = useState<Letter[]>([]);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [current, setCurrent] = useState<Letter | null>(null);
  const [margins, setMargins] = useState<PageMargins>(readInitialMargins);
  const [showMargins, setShowMargins] = useState(false);
  const [mobileTab, setMobileTab] = useState<'compose' | 'preview'>('compose');
  const [showImport, setShowImport] = useState(false);
  const [sendModalLetter, setSendModalLetter] = useState<Letter | null>(null);
  const [activeTableCell, setActiveTableCell] = useState<HTMLTableCellElement | null>(null);

  const [saveState, setSaveState] = useState<'Saved' | 'Unsaved' | 'Saving...' | 'Error'>('Saved');
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const editorRef = useRef<HTMLDivElement | null>(null);
  const persistedIdsRef = useRef<Set<string>>(new Set());
  const lastSavedMapRef = useRef<Map<string, string>>(new Map());
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isAdmin = profile?.role === 'admin';

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    try {
      localStorage.setItem('q25_theme_dark', String(dark));
    } catch {
      // ignore
    }
  }, [dark]);

  useEffect(() => {
    try {
      localStorage.setItem('q25_margins_v2', JSON.stringify(margins));
    } catch {
      // ignore
    }
  }, [margins]);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ text, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setLetters([]);
        setTemplates([]);
        setCurrent(null);
        persistedIdsRef.current.clear();
        lastSavedMapRef.current.clear();
        setAuthReady(true);
        return;
      }

      try {
        const userProf = await syncUserProfile(user);
        setProfile(userProf);
      } catch (err) {
        console.error(err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const buildBlankLetter = useCallback(
    (uid: string, refNo: string, adminUser: boolean): Letter => {
      const now = new Date().toISOString();
      return {
        id: makeSafeDocId('ltr'),
        userId: uid,
        referenceNo: refNo,
        status: 'draft',
        recipientName: '',
        recipientTitle: '',
        recipientAddress: '',
        subject: '',
        salutation: 'Dear Sir/Madam,',
        body: '<p></p>',
        letterDate: now.slice(0, 10),
        closingLine: 'Yours sincerely,',
        signatureApplied: adminUser,
        isDeleted: false,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
    },
    []
  );

  // Load initial Firestore letters & templates once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile) return;
    let cancelled = false;

    const loadWorkspace = async () => {
      setLoadingData(true);
      try {
        const [loadedLetters, loadedTemplates] = await Promise.all([
          fetchLetters(firebaseUser.uid, profile.role === 'admin'),
          fetchTemplates(firebaseUser.uid, profile.role === 'admin'),
        ]);
        if (cancelled) return;

        persistedIdsRef.current.clear();
        lastSavedMapRef.current.clear();
        loadedLetters.forEach((l) => {
          persistedIdsRef.current.add(l.id);
          lastSavedMapRef.current.set(l.id, letterFingerprint(l));
        });

        setLetters(loadedLetters);
        setTemplates(loadedTemplates);

        const activeDraft = loadedLetters.find((l) => !l.isDeleted && l.status === 'draft');
        if (activeDraft) {
          setCurrent(activeDraft);
          setSaveState('Saved');
        } else {
          const refNo = await generateNextReferenceNo(loadedLetters);
          if (cancelled) return;
          setCurrent(buildBlankLetter(firebaseUser.uid, refNo, profile.role === 'admin'));
          setSaveState('Saved');
        }
      } catch (err) {
        if (!cancelled) {
          showToast(
            err instanceof Error ? err.message : 'Could not load correspondence archive.',
            'error'
          );
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    };

    void loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser, profile, buildBlankLetter, showToast]);

  // Sync contentEditable DOM only when switching letters or applying external import/template
  const currentId = current?.id;
  useEffect(() => {
    if (editorRef.current && current) {
      if (editorRef.current.innerHTML !== current.body) {
        editorRef.current.innerHTML = current.body || '<p></p>';
      }
    }
  }, [currentId]);

  // Debounced auto-save to Firestore (never writes on every keystroke)
  useEffect(() => {
    if (!current || !firebaseUser || !profile) return;
    if (current.isDeleted) return;

    const fp = letterFingerprint(current);
    const lastFp = lastSavedMapRef.current.get(current.id);
    const isBrandNewUntouched =
      !persistedIdsRef.current.has(current.id) &&
      !current.recipientName.trim() &&
      !current.subject.trim() &&
      (!current.body || current.body === '<p></p>' || current.body.replace(/<[^>]+>/g, '').trim() === '');

    if (isBrandNewUntouched || fp === lastFp) {
      return;
    }

    setSaveState('Unsaved');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    const snapshot = { ...current };
    saveTimerRef.current = setTimeout(async () => {
      setSaveState('Saving...');
      try {
        const isNew = !persistedIdsRef.current.has(snapshot.id);
        await saveLetterToFirestore(snapshot, firebaseUser.uid, profile.role === 'admin', isNew);
        persistedIdsRef.current.add(snapshot.id);
        lastSavedMapRef.current.set(snapshot.id, letterFingerprint(snapshot));

        const nowIso = new Date().toISOString();
        const savedLetter = { ...snapshot, updatedAt: nowIso };
        setLetters((prev) => {
          const exists = prev.some((x) => x.id === savedLetter.id);
          return exists
            ? prev.map((x) => (x.id === savedLetter.id ? savedLetter : x))
            : [savedLetter, ...prev];
        });
        setSaveState('Saved');
      } catch (err) {
        console.error(err);
        setSaveState('Error');
        showToast('Could not save draft to Firestore.', 'error');
      }
    }, 1400);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [current, firebaseUser, profile, showToast]);

  const handleNewLetter = async () => {
    if (!firebaseUser || !profile) return;
    const refNo = await generateNextReferenceNo(letters);
    const blank = buildBlankLetter(firebaseUser.uid, refNo, isAdmin);
    setCurrent(blank);
    setView('editor');
    setMobileTab('compose');
    if (editorRef.current) editorRef.current.innerHTML = blank.body;
    setSaveState('Saved');
  };

  const handleOpenLetter = (letter: Letter) => {
    setCurrent(letter);
    setView('editor');
    setMobileTab('compose');
    if (editorRef.current) editorRef.current.innerHTML = letter.body || '<p></p>';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDuplicateLetter = async (letter: Letter) => {
    if (!firebaseUser) return;
    const refNo = await generateNextReferenceNo(letters);
    const now = new Date().toISOString();
    const dup: Letter = {
      ...letter,
      id: makeSafeDocId('ltr'),
      userId: firebaseUser.uid,
      referenceNo: refNo,
      status: 'draft',
      signatureApplied: isAdmin ? letter.signatureApplied : false,
      isDeleted: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    setCurrent(dup);
    setView('editor');
    if (editorRef.current) editorRef.current.innerHTML = dup.body;
    showToast(`Duplicated as ${refNo}`);
  };

  const handleTrashLetter = async (letter: Letter) => {
    try {
      if (persistedIdsRef.current.has(letter.id)) {
        await trashLetterInFirestore(letter.id);
      }
      const now = new Date().toISOString();
      setLetters((prev) =>
        prev.map((x) => (x.id === letter.id ? { ...x, isDeleted: true, deletedAt: now } : x))
      );
      if (current?.id === letter.id) {
        await handleNewLetter();
      }
      showToast(`Moved ${letter.referenceNo} to Trash`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to move letter to Trash', 'error');
    }
  };

  const handleRestoreLetter = async (letter: Letter) => {
    try {
      await restoreLetterInFirestore(letter.id);
      setLetters((prev) =>
        prev.map((x) => (x.id === letter.id ? { ...x, isDeleted: false, deletedAt: null } : x))
      );
      showToast(`Restored ${letter.referenceNo}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to restore letter', 'error');
    }
  };

  const handleDeleteForever = async (letter: Letter) => {
    try {
      await permanentlyDeleteLetterInFirestore(letter.id);
      persistedIdsRef.current.delete(letter.id);
      lastSavedMapRef.current.delete(letter.id);
      setLetters((prev) => prev.filter((x) => x.id !== letter.id));
      showToast(`Permanently deleted ${letter.referenceNo}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete letter', 'error');
    }
  };

  const downloadPdfBytes = (bytes: Uint8Array, letter: Letter) => {
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const safeName = `${(letter.referenceNo || 'Q25-Letter').replace(/\//g, '-')}_${(
      letter.recipientName || 'Letter'
    )
      .replace(/[^a-zA-Z0-9]/g, '_')
      .slice(0, 28)}.pdf`;
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleExportPdf = async (overrideLetter?: Letter) => {
    const target = overrideLetter || current;
    if (!target) return;
    showToast('Generating A4 PDF...');
    try {
      let bytes: Uint8Array;
      const previewText = document.querySelector('.a4-page .a4-content')?.textContent?.trim() ?? '';
      const canUseDomPreview =
        !overrideLetter && view === 'editor' && document.querySelectorAll('.a4-page').length > 0 && previewText.length > 0;
      if (canUseDomPreview) {
        try {
          bytes = await exportLetterPdfAsJpg();
        } catch {
          bytes = await exportLetterPdfVector(target, margins, target.signatureApplied);
        }
      } else {
        bytes = await exportLetterPdfVector(target, margins, target.signatureApplied);
      }
      downloadPdfBytes(bytes, target);
      showToast(`Exported ${target.referenceNo}.pdf`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF export failed', 'error');
    }
  };

  const handleExportJpgs = async () => {
    if (!current) return;
    try {
      showToast('Rendering A4 JPEG pages...');
      const count = await exportPagesAsJpgs(current.referenceNo);
      showToast(`Exported ${count} page ${count === 1 ? 'image' : 'images'}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'JPEG export failed', 'error');
    }
  };

  const handleSharePdf = async (overrideLetter?: Letter) => {
    const target = overrideLetter || current;
    if (!target) return;
    try {
      const sharePreviewText = document.querySelector('.a4-page .a4-content')?.textContent?.trim() ?? '';
      const canUseDomPreview =
        !overrideLetter && view === 'editor' && document.querySelectorAll('.a4-page').length > 0 && sharePreviewText.length > 0;
      const bytes = canUseDomPreview
        ? await exportLetterPdfAsJpg()
        : await exportLetterPdfVector(target, margins, target.signatureApplied);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const file = new File(
        [blob],
        `${(target.referenceNo || 'Q25-Letter').replace(/\//g, '-')}.pdf`,
        { type: 'application/pdf' }
      );
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: target.subject || 'Q25 Luxury Construx Letter',
          text: `${target.referenceNo} — ${target.recipientName}`,
          files: [file],
        });
      } else {
        downloadPdfBytes(bytes, target);
        showToast('Direct file sharing unavailable in this browser; downloaded PDF instead.');
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      showToast('Could not share PDF.', 'error');
    }
  };

  const handleSaveTemplate = async (title: string, category: string) => {
    if (!current || !firebaseUser) return;
    const id = makeSafeDocId('tpl');
    const now = new Date().toISOString();
    const item: TemplateItem = {
      id,
      userId: firebaseUser.uid,
      title,
      category,
      subject: current.subject,
      salutation: current.salutation,
      body: current.body,
      createdAt: now,
      updatedAt: now,
    };
    await createTemplateInFirestore(item, firebaseUser.uid);
    setTemplates((prev) => [item, ...prev]);
    showToast(`Saved template "${title}"`);
  };

  const handleApplyTemplate = (tpl: { subject: string; salutation: string; body: string }) => {
    if (!current) return;
    const updated: Letter = {
      ...current,
      subject: tpl.subject || current.subject,
      salutation: tpl.salutation || current.salutation,
      body: tpl.body || current.body,
    };
    setCurrent(updated);
    setView('editor');
    setMobileTab('compose');
    if (editorRef.current) editorRef.current.innerHTML = updated.body;
    showToast('Template applied to composer');
  };

  const handleDeleteTemplate = async (id: string) => {
    await deleteTemplateInFirestore(id);
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    showToast('Template removed');
  };

  const syncSelectionContext = () => {
    const sel = window.getSelection();
    const anchor = sel?.anchorNode;
    if (!anchor || !editorRef.current?.contains(anchor)) {
      setActiveTableCell(null);
      return;
    }
    const el = anchor.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor.parentElement;
    const cell = el?.closest('td, th') as HTMLTableCellElement | null;
    setActiveTableCell(cell && editorRef.current.contains(cell) ? cell : null);
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || isLocked) return;
    const sel = window.getSelection();
    const anchor = sel?.anchorNode;
    const el = anchor?.nodeType === Node.ELEMENT_NODE ? (anchor as HTMLElement) : anchor?.parentElement;
    const cell = el?.closest('td, th') as HTMLTableCellElement | null;
    if (!cell || !editorRef.current?.contains(cell)) return;

    e.preventDefault();
    const table = cell.closest('table');
    if (!table) return;
    const cells = Array.from(table.querySelectorAll('th, td')) as HTMLTableCellElement[];
    const idx = cells.indexOf(cell);
    if (idx === -1) return;

    const nextIdx = e.shiftKey ? idx - 1 : idx + 1;
    let targetCell: HTMLTableCellElement | undefined = cells[nextIdx];

    if (!targetCell && !e.shiftKey) {
      // Append a new body row when pressing Tab on the very last cell
      const tbody = table.querySelector('tbody') || table;
      const colCount = table.querySelector('tr')?.children.length || 1;
      const newRow = document.createElement('tr');
      for (let i = 0; i < colCount; i++) {
        const td = document.createElement('td');
        if (cell.parentElement?.children[i]?.classList.contains('num')) td.classList.add('num');
        newRow.appendChild(td);
      }
      tbody.appendChild(newRow);
      targetCell = newRow.cells[0];
      if (editorRef.current && current) {
        setCurrent({ ...current, body: editorRef.current.innerHTML });
      }
    }

    if (targetCell) {
      const range = document.createRange();
      range.selectNodeContents(targetCell);
      range.collapse(false);
      sel?.removeAllRanges();
      sel?.addRange(range);
      setActiveTableCell(targetCell);
    }
  };

  const handleEditorPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (isLocked || !current) return;
    const htmlData = e.clipboardData.getData('text/html');
    const plainData = e.clipboardData.getData('text/plain');

    // Convert pasted Excel/Sheets tab-delimited blocks into a styled Q25 table
    if (!htmlData && plainData && plainData.includes('\t')) {
      const lines = plainData
        .split(/\r?\n/)
        .map((l) => l.trimEnd())
        .filter(Boolean);
      if (lines.length >= 2 && lines.every((l) => l.includes('\t'))) {
        e.preventDefault();
        const rows = lines.map((l) => l.split('\t').map((c) => c.trim()));
        const ths = rows[0]
          .map((h) => `<th>${h.replace(/</g, '&lt;')}</th>`)
          .join('');
        const bodyRows = rows
          .slice(1)
          .map(
            (r) =>
              `<tr>${r
                .map((c) => {
                  const isNum = /^[₦$]?[\d,]+(\.\d+)?%?$/.test(c);
                  return `<td${isNum ? ' class="num"' : ''}>${c.replace(/</g, '&lt;')}</td>`;
                })
                .join('')}</tr>`
          )
          .join('');
        document.execCommand(
          'insertHTML',
          false,
          `<table class="letter-table"><thead><tr>${ths}</tr></thead><tbody>${bodyRows}</tbody></table><p><br/></p>`
        );
        if (editorRef.current) setCurrent({ ...current, body: editorRef.current.innerHTML });
        return;
      }
    }

    if (htmlData) {
      e.preventDefault();
      const doc = new DOMParser().parseFromString(htmlData, 'text/html');
      doc.querySelectorAll('script, style, meta, link, iframe').forEach((n) => n.remove());
      doc.querySelectorAll('*').forEach((node) => {
        const el = node as HTMLElement;
        const prevCls = (el.getAttribute('class') || '').split(/\s+/);
        el.removeAttribute('class');
        if (el.tagName === 'TABLE') el.className = 'letter-table';
        else if ((el.tagName === 'TD' || el.tagName === 'TH') && prevCls.includes('num')) {
          el.className = 'num';
        } else if (el.tagName === 'TR' && prevCls.includes('total-row')) {
          el.className = 'total-row';
        }
        el.removeAttribute('height');
        if (el.tagName !== 'TD' && el.tagName !== 'TH') {
          el.removeAttribute('width');
        }
        if (el.style) {
          const textAlign = el.style.textAlign;
          const fontWeight = el.style.fontWeight;
          const fontStyle = el.style.fontStyle;
          el.removeAttribute('style');
          if (textAlign && ['left', 'center', 'right', 'justify'].includes(textAlign)) {
            el.style.textAlign = textAlign;
          }
          if (fontWeight && ['bold', '600', '700', '800'].includes(fontWeight)) {
            el.style.fontWeight = fontWeight;
          }
          if (fontStyle === 'italic') {
            el.style.fontStyle = 'italic';
          }
        }
      });
      document.execCommand('insertHTML', false, doc.body.innerHTML);
      if (editorRef.current) setCurrent({ ...current, body: editorRef.current.innerHTML });
      return;
    }

    // Format multi-line / bulleted plain text cleanly into paragraphs & semantic lists
    if (plainData && /[\r\n]/.test(plainData)) {
      e.preventDefault();
      const blocks = plainData
        .replace(/\r\n/g, '\n')
        .split(/\n\s*\n+/)
        .map((b) => b.trim())
        .filter(Boolean);
      const esc = (s: string) =>
        s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const htmlOut = blocks
        .map((blk) => {
          const lines = blk.split('\n').map((l) => l.trim()).filter(Boolean);
          const isBullets = lines.length >= 1 && lines.every((l) => /^([-•*]|\d+[.)])\s+/.test(l));
          if (isBullets) {
            const ordered = /^\d+[.)]\s+/.test(lines[0]);
            const tag = ordered ? 'ol' : 'ul';
            return `<${tag}>${lines
              .map((l) => `<li>${esc(l.replace(/^([-•*]|\d+[.)])\s+/, ''))}</li>`)
              .join('')}</${tag}>`;
          }
          return lines.map((l) => `<p>${esc(l)}</p>`).join('');
        })
        .join('');
      if (htmlOut) {
        document.execCommand('insertHTML', false, htmlOut);
        if (editorRef.current) setCurrent({ ...current, body: editorRef.current.innerHTML });
      }
    }
  };

  const archiveCount = useMemo(() => letters.filter((l) => !l.isDeleted).length, [letters]);
  const trashCount = useMemo(() => letters.filter((l) => l.isDeleted).length, [letters]);
  const isLocked = Boolean(current && !isAdmin && current.status !== 'draft');

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5F0] dark:bg-[#0B0B0C] text-[#181615] dark:text-[#F4F1EA]">
        <PwaInstallPrompt />
        <div className="text-center space-y-3">
          <div className="font-display text-2xl font-semibold">Q25 Construx Letter</div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#6B655E] dark:text-[#9E978E]">
            Initializing Studio
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <AuthGate dark={dark} onToggleDark={() => setDark((d) => !d)} />
        <PwaInstallPrompt />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5F0] dark:bg-[#0B0B0C] text-[#181615] dark:text-[#F4F1EA]">
      <PwaInstallPrompt />
      {/* Strict 3-Zone Top Bar */}
      <TopBar
        activeView={view}
        onSelectView={(v) => setView(v)}
        onNewLetter={() => void handleNewLetter()}
        archiveCount={archiveCount}
        trashCount={trashCount}
      />

      {/* Workspace Utility Strip (Role, Save State, Theme, Sign Out) */}
      <div className="no-print bg-[#EFECE5]/65 dark:bg-[#141416] border-b border-black/8 dark:border-white/8">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-10 flex items-center justify-between gap-4 text-xs text-[#6B655E] dark:text-[#9E978E]">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-medium text-[#181615] dark:text-[#F4F1EA] truncate">
              {profile?.displayName || firebaseUser.email}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#8E6B10] dark:text-[#D4AF37] font-semibold whitespace-nowrap">
              {isAdmin ? 'CEO / Admin' : 'Staff'}
            </span>
            {view === 'editor' && (
              <>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono-tabular whitespace-nowrap ${
                    saveState === 'Error'
                      ? 'text-red-700 dark:text-red-400'
                      : saveState === 'Saved'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-[#8E6B10] dark:text-[#D4AF37]'
                  }`}
                >
                  {saveState}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="flex items-center gap-1.5 hover:text-[#181615] dark:hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{dark ? 'Light' : 'Dark'}</span>
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="flex items-center gap-1.5 hover:text-[#181615] dark:hover:text-[#F4F1EA] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`no-print max-w-[1440px] mx-auto w-full px-4 sm:px-8 pt-3`}
        >
          <div
            className={`px-4 py-2.5 text-xs font-medium border flex items-center justify-between ${
              toast.kind === 'error'
                ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-900/60 text-red-800 dark:text-red-200'
                : 'bg-white dark:bg-[#141416] border-[#C9A227]/60 text-[#181615] dark:text-[#F4F1EA]'
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-4 underline opacity-70 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-20 md:pb-10">
        {view === 'editor' && current && (
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6">
            {/* Mobile Compose / Preview Switcher */}
            <div className="no-print lg:hidden grid grid-cols-2 gap-1 p-1 bg-[#EFECE5] dark:bg-[#1C1C1F] border border-black/10 dark:border-white/10 mb-4">
              <button
                type="button"
                onClick={() => setMobileTab('compose')}
                className={`min-h-[44px] py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mobileTab === 'compose'
                    ? 'bg-white dark:bg-[#141416] text-[#181615] dark:text-[#F4F1EA]'
                    : 'text-[#6B655E] dark:text-[#9E978E]'
                }`}
              >
                Compose Letter
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('preview')}
                className={`min-h-[44px] py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  mobileTab === 'preview'
                    ? 'bg-white dark:bg-[#141416] text-[#181615] dark:text-[#F4F1EA]'
                    : 'text-[#6B655E] dark:text-[#9E978E]'
                }`}
              >
                Live A4 Preview
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
              {/* Left Column: Composer Panel */}
              <section
                className={`no-print lg:col-span-5 bg-white dark:bg-[#141416] border border-black/10 dark:border-white/10 p-4 sm:p-6 space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100vh-100px)] lg:overflow-y-auto scrollbar-thin ${
                  mobileTab === 'preview' ? 'hidden lg:block' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/8 dark:border-white/8">
                  <div>
                    <h1 className="font-display text-xl font-semibold">Compose Letter</h1>
                    {isLocked && (
                      <p className="text-xs text-[#8E6B10] dark:text-[#D4AF37] mt-0.5">
                        Finalized correspondence is locked for staff editing.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowImport(true)}
                    disabled={isLocked}
                    className="min-h-[44px] sm:min-h-[36px] px-3 bg-[#EFECE5] dark:bg-[#1C1C1F] hover:border-[#C9A227] border border-black/12 dark:border-white/12 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FileUp className="w-3.5 h-3.5 text-[#8E6B10] dark:text-[#D4AF37]" />
                    <span>Import Doc / Scan</span>
                  </button>
                </div>

                {/* Date & Reference */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                      Letter Date
                    </label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={current.letterDate}
                      onChange={(e) => setCurrent({ ...current, letterDate: e.target.value })}
                      className="w-full h-10 px-3 text-sm font-mono-tabular bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                      Reference No
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      maxLength={40}
                      value={current.referenceNo}
                      onChange={(e) => setCurrent({ ...current, referenceNo: e.target.value })}
                      className="w-full h-10 px-3 text-sm font-mono-tabular font-semibold bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                    />
                  </div>
                </div>

                {/* Recipient */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                    Recipient Name
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    maxLength={200}
                    placeholder="e.g. The Managing Director"
                    value={current.recipientName}
                    onChange={(e) => setCurrent({ ...current, recipientName: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                      Title / Organization
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      maxLength={200}
                      placeholder="e.g. Zenith Architectural Partners"
                      value={current.recipientTitle}
                      onChange={(e) => setCurrent({ ...current, recipientTitle: e.target.value })}
                      className="w-full h-10 px-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                      Document Status
                    </label>
                    <select
                      value={current.status}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setCurrent({ ...current, status: e.target.value as LetterStatus })
                      }
                      className="w-full h-10 px-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227] disabled:opacity-60"
                    >
                      <option value="draft">Draft</option>
                      <option value="final">Final (Locked)</option>
                      <option value="sent">Sent</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                    Recipient Address
                  </label>
                  <textarea
                    rows={2}
                    disabled={isLocked}
                    maxLength={500}
                    placeholder="Street, District, City"
                    value={current.recipientAddress}
                    onChange={(e) => setCurrent({ ...current, recipientAddress: e.target.value })}
                    className="w-full p-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                    Subject Line
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    maxLength={300}
                    placeholder="Official subject heading"
                    value={current.subject}
                    onChange={(e) => setCurrent({ ...current, subject: e.target.value })}
                    className="w-full h-10 px-3 text-sm font-semibold bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                    Salutation
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    maxLength={150}
                    value={current.salutation}
                    onChange={(e) => setCurrent({ ...current, salutation: e.target.value })}
                    className="w-full h-10 px-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                  />
                </div>

                {/* Rich Body Editor */}
                <div>
                  <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1.5">
                    Letter Body
                  </label>
                  <RichToolbar
                    editorRef={editorRef}
                    disabled={isLocked}
                    activeCell={activeTableCell}
                    onBodyChange={() => {
                      if (editorRef.current) {
                        setCurrent({ ...current, body: editorRef.current.innerHTML });
                      }
                      syncSelectionContext();
                    }}
                  />
                  <div
                    ref={editorRef}
                    contentEditable={!isLocked}
                    suppressContentEditableWarning
                    onMouseUp={syncSelectionContext}
                    onKeyUp={syncSelectionContext}
                    onFocus={syncSelectionContext}
                    onKeyDown={handleEditorKeyDown}
                    onPaste={handleEditorPaste}
                    onInput={(e) => {
                      setCurrent({ ...current, body: e.currentTarget.innerHTML });
                      syncSelectionContext();
                    }}
                    className="rich-editor-surface mt-2 min-h-[220px] max-h-[380px] overflow-y-auto p-3.5 text-sm leading-relaxed bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                  />
                </div>

                {/* Closing & Signature */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1">
                      Closing Line
                    </label>
                    <input
                      type="text"
                      disabled={isLocked}
                      maxLength={150}
                      value={current.closingLine}
                      onChange={(e) => setCurrent({ ...current, closingLine: e.target.value })}
                      className="w-full h-10 px-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
                    />
                  </div>
                  <label
                    className={`h-10 px-3 flex items-center justify-between border border-black/12 dark:border-white/12 bg-[#F7F5F0] dark:bg-[#1C1C1F] text-xs font-medium ${
                      isAdmin ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <span>CEO Signature Seal</span>
                    <input
                      type="checkbox"
                      checked={current.signatureApplied}
                      disabled={!isAdmin}
                      onChange={(e) =>
                        setCurrent({ ...current, signatureApplied: e.target.checked })
                      }
                      className="accent-[#C9A227] w-4 h-4"
                    />
                  </label>
                </div>

                {/* Collapsible Margins Calibration */}
                <div className="border-t border-black/8 dark:border-white/8 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowMargins((m) => !m)}
                    className="w-full flex items-center justify-between text-xs font-medium text-[#57524C] dark:text-[#A8A29A] hover:text-[#181615] dark:hover:text-[#F4F1EA] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Stationery Margins Calibration</span>
                    </span>
                    {showMargins ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showMargins && (
                    <div className="mt-3 space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div>
                          <span className="block text-[10px] text-[#6B655E] dark:text-[#9E978E] mb-1">
                            P1 Top (px)
                          </span>
                          <input
                            type="number"
                            value={margins.p1.top}
                            onChange={(e) =>
                              setMargins({
                                ...margins,
                                p1: { ...margins.p1, top: parseInt(e.target.value, 10) || 0 },
                              })
                            }
                            className="w-full h-8 px-2 font-mono-tabular bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#6B655E] dark:text-[#9E978E] mb-1">
                            P1 Bottom (px)
                          </span>
                          <input
                            type="number"
                            value={margins.p1.bottom}
                            onChange={(e) =>
                              setMargins({
                                ...margins,
                                p1: { ...margins.p1, bottom: parseInt(e.target.value, 10) || 0 },
                              })
                            }
                            className="w-full h-8 px-2 font-mono-tabular bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#6B655E] dark:text-[#9E978E] mb-1">
                            P2+ Top (px)
                          </span>
                          <input
                            type="number"
                            value={margins.p2.top}
                            onChange={(e) =>
                              setMargins({
                                ...margins,
                                p2: { ...margins.p2, top: parseInt(e.target.value, 10) || 0 },
                              })
                            }
                            className="w-full h-8 px-2 font-mono-tabular bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12"
                          />
                        </div>
                        <div>
                          <span className="block text-[10px] text-[#6B655E] dark:text-[#9E978E] mb-1">
                            P2+ Bottom (px)
                          </span>
                          <input
                            type="number"
                            value={margins.p2.bottom}
                            onChange={(e) =>
                              setMargins({
                                ...margins,
                                p2: { ...margins.p2, bottom: parseInt(e.target.value, 10) || 0 },
                              })
                            }
                            className="w-full h-8 px-2 font-mono-tabular bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12"
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMargins(DEFAULT_MARGINS)}
                        className="text-[11px] underline text-[#6B655E] hover:text-[#181615] dark:hover:text-[#F4F1EA] cursor-pointer"
                      >
                        Reset to official Q25 safe zones
                      </button>
                    </div>
                  )}
                </div>

                {/* Export Actions */}
                <div className="pt-3 border-t border-black/8 dark:border-white/8 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportPdf()}
                    className="col-span-2 sm:flex-1 min-h-[44px] sm:min-h-[40px] px-4 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendModalLetter(current)}
                    className="col-span-2 sm:flex-1 min-h-[44px] sm:min-h-[40px] px-4 bg-[#181615] dark:bg-[#F4F1EA] text-white dark:text-[#111111] hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-2 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Email / WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportJpgs()}
                    className="min-h-[44px] sm:min-h-[40px] px-3 text-xs font-medium border border-black/12 dark:border-white/12 hover:border-[#C9A227] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>JPG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="min-h-[44px] sm:min-h-[40px] px-3 text-xs font-medium border border-black/12 dark:border-white/12 hover:border-[#C9A227] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print</span>
                  </button>
                </div>
              </section>

              {/* Right Column: Live A4 Preview */}
              <section
                className={`lg:col-span-7 bg-[#EBE7DE] dark:bg-[#141416] border border-black/10 dark:border-white/10 p-3 sm:p-6 ${
                  mobileTab === 'compose' ? 'hidden lg:block' : ''
                }`}
              >
                <LetterPreview
                  letter={current}
                  margins={margins}
                  showSignature={current.signatureApplied}
                />
                {/* Mobile quick-export strip directly under Live A4 Preview */}
                <div className="no-print lg:hidden mt-4 pt-4 border-t border-black/10 dark:border-white/10 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExportPdf()}
                    className="min-h-[44px] px-3 bg-[#C9A227] text-[#111111] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendModalLetter(current)}
                    className="min-h-[44px] px-3 bg-[#181615] dark:bg-[#F4F1EA] text-white dark:text-[#111111] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Email / WhatsApp</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {view === 'archive' && (
          <ArchiveView
            letters={letters}
            loading={loadingData}
            isAdmin={isAdmin}
            onOpenLetter={handleOpenLetter}
            onDuplicateLetter={(l) => void handleDuplicateLetter(l)}
            onExportPdf={(l) => void handleExportPdf(l)}
            onSendLetter={(l) => setSendModalLetter(l)}
            onTrashLetter={(l) => void handleTrashLetter(l)}
            onExportCsv={(list) => exportArchiveCsv(list)}
            onExportZip={(list) => void exportArchiveZip(list, margins)}
            onNewLetter={() => void handleNewLetter()}
          />
        )}

        {view === 'templates' && (
          <TemplatesView
            templates={templates}
            currentLetter={current}
            onSaveCurrentAsTemplate={handleSaveTemplate}
            onApplyTemplate={handleApplyTemplate}
            onDeleteTemplate={handleDeleteTemplate}
          />
        )}

        {view === 'trash' && (
          <TrashView
            letters={letters}
            onRestore={handleRestoreLetter}
            onDeleteForever={handleDeleteForever}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation (within 15% mobile height cap) */}
      <nav
        aria-label="Mobile workspace navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-[#F7F5F0]/95 dark:bg-[#0B0B0C]/95 backdrop-blur-md border-t border-black/10 dark:border-white/10 grid grid-cols-4"
      >
        {(
          [
            { id: 'editor', label: 'Compose', icon: PenSquare },
            { id: 'archive', label: 'Archive', icon: ArchiveIcon },
            { id: 'templates', label: 'Templates', icon: LayoutTemplate },
            { id: 'trash', label: 'Trash', icon: TrashIcon },
          ] as const
        ).map((tab) => {
          const active = view === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-[#8E6B10] dark:text-[#D4AF37] border-t-2 border-[#C9A227]'
                  : 'text-[#6B655E] dark:text-[#9E978E]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Import Document Modal */}
      <ImportDocModal
        open={showImport}
        onClose={() => setShowImport(false)}
        onExtracted={(html) => {
          if (!current) return;
          const existingBody =
            current.body && current.body !== '<p></p>' ? `<p><br/></p>${current.body}` : '';
          const nextBody = html + existingBody;
          setCurrent({ ...current, body: nextBody });
          if (editorRef.current) editorRef.current.innerHTML = nextBody;
          showToast('Imported content placed onto letterhead');
        }}
      />

      {/* Send via Email & WhatsApp Sheet */}
      <SendLetterModal
        open={Boolean(sendModalLetter)}
        letter={sendModalLetter}
        onClose={() => setSendModalLetter(null)}
        onDownloadPdf={(l) => handleExportPdf(l)}
        onNativeSharePdf={(l) => handleSharePdf(l)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
