import { saveAs } from 'file-saver';
import { buildLetterBlocks } from './letterBlocks';
import { CEO_INFO, DEFAULT_MARGINS, type Letter, type PageMargins } from '../types/letter';

/**
 * Captures one .a4-page at full 794x1123 size.
 *
 * The live preview sits inside a CSS `transform: scale(...)` ancestor
 * (fit-to-width), and html2canvas mis-renders content inside transformed
 * ancestors — text comes out squashed/clipped while the letterhead image
 * survives. Cloning the page into an unscaled offscreen holder captures
 * pixel-perfect content (verified against the scaled capture).
 */
async function captureA4Page(el: HTMLElement): Promise<HTMLCanvasElement> {
  const html2canvas = (await import('html2canvas')).default;

  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:794px;';
  const clone = el.cloneNode(true) as HTMLElement;
  clone.style.margin = '0';
  holder.appendChild(clone);
  document.body.appendChild(holder);

  try {
    await Promise.all(
      Array.from(clone.querySelectorAll('img')).map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) {
              resolve();
            } else {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            }
          })
      )
    );
    try {
      await document.fonts.ready;
    } catch {
      // Font readiness is best-effort; capture proceeds regardless.
    }
    return await html2canvas(clone, {
      scale: 2.5,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      logging: false,
      width: 794,
      height: 1123,
      windowWidth: 794,
      windowHeight: 1123,
    });
  } finally {
    holder.remove();
  }
}

/**
 * Exact 1:1 visual match: renders each .a4-page DOM sheet to high-resolution JPEG
 * via html2canvas and embeds into an A4 PDF (595.28 x 841.89 pt) via pdf-lib.
 */
export async function exportLetterPdfAsJpg(pageElements?: NodeListOf<Element>): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');

  const pages = pageElements ?? document.querySelectorAll('.a4-page');
  if (!pages.length) {
    throw new Error('No rendered A4 pages found in the preview workspace.');
  }

  const pdfDoc = await PDFDocument.create();

  for (let i = 0; i < pages.length; i++) {
    const el = pages[i] as HTMLElement;
    const canvas = await captureA4Page(el);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const jpgBytes = new Uint8Array(binary.length);
    for (let j = 0; j < binary.length; j++) {
      jpgBytes[j] = binary.charCodeAt(j);
    }

    const jpgImage = await pdfDoc.embedJpg(jpgBytes);
    const pdfPage = pdfDoc.addPage([595.28, 841.89]);
    pdfPage.drawImage(jpgImage, {
      x: 0,
      y: 0,
      width: 595.28,
      height: 841.89,
    });
  }

  return pdfDoc.save();
}

/**
 * Vector PDF fallback (works even from Archive without mounting preview DOM).
 */
export async function exportLetterPdfVector(
  letter: Letter,
  margins: PageMargins = DEFAULT_MARGINS,
  showSignature = true
): Promise<Uint8Array> {
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();

  const loadBytes = async (url: string): Promise<ArrayBuffer | null> => {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.arrayBuffer();
    } catch {
      return null;
    }
  };

  let fontMed = await pdfDoc.embedFont(StandardFonts.Helvetica);
  let fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  let fontExtra = fontBold;

  try {
    const [medBytes, boldBytes, extraBytes] = await Promise.all([
      loadBytes('/fonts/NunitoSans-Medium.ttf'),
      loadBytes('/fonts/NunitoSans-Bold.ttf'),
      loadBytes('/fonts/NunitoSans-ExtraBold.ttf'),
    ]);
    if (medBytes) fontMed = await pdfDoc.embedFont(medBytes);
    if (boldBytes) fontBold = await pdfDoc.embedFont(boldBytes);
    if (extraBytes) fontExtra = await pdfDoc.embedFont(extraBytes);
  } catch {
    // Fallback to StandardFonts
  }

  const [l1Bytes, l2Bytes, signBytes] = await Promise.all([
    loadBytes('/letter1.png'),
    loadBytes('/letter2.png'),
    loadBytes('/sign.png'),
  ]);

  const l1Img = l1Bytes ? await pdfDoc.embedPng(l1Bytes) : null;
  const l2Img = l2Bytes ? await pdfDoc.embedPng(l2Bytes) : null;
  const signImg = signBytes ? await pdfDoc.embedPng(signBytes) : null;

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const pxToPt = (px: number) => px * (pageWidth / 794);

  const addPage = (idx: number) => {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    const bg = idx === 0 ? l1Img : l2Img || l1Img;
    if (bg) {
      page.drawImage(bg, { x: 0, y: 0, width: pageWidth, height: pageHeight });
    }
    const m = idx === 0 ? margins.p1 : margins.p2;
    return {
      page,
      left: pxToPt(m.left),
      right: pageWidth - pxToPt(m.right),
      top: pageHeight - pxToPt(m.top),
      bottom: pxToPt(m.bottom),
      width: pageWidth - pxToPt(m.left) - pxToPt(m.right),
    };
  };

  let pageIndex = 0;
  let ctx = addPage(pageIndex);
  let cursorY = ctx.top - 12;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < ctx.bottom) {
      pageIndex++;
      ctx = addPage(pageIndex);
      cursorY = ctx.top - 14;
    }
  };

  const drawWrapped = (
    text: string,
    font: typeof fontMed,
    size: number,
    lineH: number,
    color = rgb(0.08, 0.08, 0.08),
    indent = 0
  ) => {
    const maxW = ctx.width - indent;
    const words = text.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > maxW && line) {
        ensureSpace(lineH);
        ctx.page.drawText(line, { x: ctx.left + indent, y: cursorY, size, font, color });
        cursorY -= lineH;
        line = w;
      } else {
        line = test;
      }
    }
    if (line) {
      ensureSpace(lineH);
      ctx.page.drawText(line, { x: ctx.left + indent, y: cursorY, size, font, color });
      cursorY -= lineH;
    }
  };

  // Ref & Date header
  ctx.page.drawText(`Ref: ${letter.referenceNo || ''}`, {
    x: ctx.left,
    y: cursorY,
    size: 10,
    font: fontBold,
    color: rgb(0.1, 0.1, 0.1),
  });
  const dateW = fontMed.widthOfTextAtSize(letter.letterDate || '', 10);
  ctx.page.drawText(letter.letterDate || '', {
    x: ctx.right - dateW,
    y: cursorY,
    size: 10,
    font: fontMed,
    color: rgb(0.25, 0.25, 0.25),
  });
  cursorY -= 24;

  // Recipient
  if (letter.recipientName) {
    drawWrapped(letter.recipientName, fontBold, 11.5, 16);
  }
  if (letter.recipientTitle) {
    drawWrapped(letter.recipientTitle, fontMed, 10.5, 15, rgb(0.25, 0.25, 0.25));
  }
  if (letter.recipientAddress) {
    for (const line of letter.recipientAddress.split('\n').slice(0, 5)) {
      if (line.trim()) drawWrapped(line.trim(), fontMed, 10.5, 15, rgb(0.3, 0.3, 0.3));
    }
  }
  cursorY -= 12;

  // Subject
  if (letter.subject) {
    drawWrapped(letter.subject.toUpperCase(), fontExtra, 11.5, 17);
    cursorY -= 8;
  }

  // Salutation
  if (letter.salutation) {
    drawWrapped(letter.salutation, fontMed, 11, 16);
    cursorY -= 6;
  }

  // Body blocks
  const blocks = buildLetterBlocks(letter, showSignature);
  for (const blk of blocks) {
    if (['refdate', 'recipient', 'subject', 'salutation', 'signoff'].includes(blk.type)) continue;
    if (blk.isSpacer) {
      // Blank line authored in the composer: advance one line height.
      ensureSpace(16);
      cursorY -= 16;
      continue;
    }
    const doc = new DOMParser().parseFromString(blk.html, 'text/html');
    if (blk.type === 'list') {
      const isOrdered = Boolean(doc.querySelector('ol'));
      const lis = Array.from(doc.querySelectorAll('li'));
      lis.forEach((li, liIdx) => {
        const lines = li.innerHTML
          .split(/<br\s*\/?>/i)
          .map((seg) => {
            const segDoc = new DOMParser().parseFromString(seg, 'text/html');
            return (segDoc.body.textContent || '').trim();
          })
          .filter(Boolean);
        if (!lines.length) return;
        ensureSpace(16);
        const marker = isOrdered ? `${liIdx + 1}.` : '•';
        ctx.page.drawText(marker, { x: ctx.left + 4, y: cursorY, size: 10.5, font: fontBold });
        lines.forEach((line) => drawWrapped(line, fontMed, 10.5, 15.5, rgb(0.08, 0.08, 0.08), 18));
        cursorY -= 3;
      });
      cursorY -= 4;
    } else if (blk.isTable) {
      const rows = Array.from(doc.querySelectorAll('tr'));
      for (let r = 0; r < rows.length; r++) {
        const cells = Array.from(rows[r].querySelectorAll('th, td')).map((c) =>
          (c.textContent || '').trim()
        );
        if (cells.length === 0) continue;
        ensureSpace(18);
        const colW = ctx.width / cells.length;
        const isHeader = r === 0 && Boolean(rows[r].querySelector('th'));
        if (isHeader) {
          ctx.page.drawRectangle({
            x: ctx.left,
            y: cursorY - 4,
            width: ctx.width,
            height: 18,
            color: rgb(0.08, 0.08, 0.08),
          });
        }
        cells.forEach((cellText, ci) => {
          const textVal = cellText.slice(0, 32);
          ctx.page.drawText(textVal, {
            x: ctx.left + ci * colW + 4,
            y: cursorY,
            size: 9,
            font: isHeader ? fontBold : fontMed,
            color: isHeader ? rgb(1, 1, 1) : rgb(0.1, 0.1, 0.1),
          });
        });
        cursorY -= 19;
      }
      cursorY -= 8;
    } else {
      const txt = (doc.body.textContent || '').trim();
      if (!txt && !blk.html.includes('<br')) continue;
      const isHeading = blk.type === 'heading';
      // Honor authored <br> breaks: each segment starts a new line, and
      // consecutive breaks (empty segment) leave a blank line — matching
      // the composed letter's spacing instead of collapsing to spaces.
      const segments = blk.html.split(/<br\s*\/?>/i);
      for (const seg of segments) {
        const segDoc = new DOMParser().parseFromString(seg, 'text/html');
        const segText = (segDoc.body.textContent || '').trim();
        if (!segText) {
          ensureSpace(16);
          cursorY -= 16;
          continue;
        }
        drawWrapped(segText, isHeading ? fontBold : fontMed, isHeading ? 11.5 : 10.5, 16);
      }
      cursorY -= isHeading ? 4 : 6;
    }
  }

  // Sign-off lockup
  ensureSpace(showSignature ? 115 : 70);
  cursorY -= 10;
  ctx.page.drawText(letter.closingLine || 'Yours sincerely,', {
    x: ctx.left,
    y: cursorY,
    size: 11,
    font: fontMed,
  });
  cursorY -= 16;
  if (showSignature && signImg) {
    ctx.page.drawImage(signImg, {
      x: ctx.left,
      y: cursorY - 44,
      width: 105,
      height: 48,
    });
    cursorY -= 56;
  } else {
    cursorY -= 26;
  }
  ctx.page.drawText(CEO_INFO.name, { x: ctx.left, y: cursorY, size: 11.5, font: fontExtra });
  cursorY -= 14;
  ctx.page.drawText(CEO_INFO.position, {
    x: ctx.left,
    y: cursorY,
    size: 10,
    font: fontBold,
    color: rgb(0.25, 0.25, 0.25),
  });

  return pdfDoc.save();
}

export async function exportPagesAsJpgs(referenceNo: string): Promise<number> {
  const pages = document.querySelectorAll('.a4-page');
  if (!pages.length) throw new Error('No pages rendered in preview.');
  const previewText = pages[0]?.querySelector('.a4-content')?.textContent?.trim() ?? '';
  if (!previewText) {
    throw new Error('Preview has no content yet — open the Live A4 Preview tab, then export JPG.');
  }

  for (let i = 0; i < pages.length; i++) {
    const canvas = await captureA4Page(pages[i] as HTMLElement);
    const url = canvas.toDataURL('image/jpeg', 0.94);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(referenceNo || 'Q25').replace(/\//g, '-')}_Page${i + 1}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
  return pages.length;
}

export function exportArchiveCsv(letters: Letter[]): void {
  const esc = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
  const rows = [
    ['Reference No', 'Date', 'Recipient', 'Title / Company', 'Subject', 'Status', 'Signed'],
    ...letters.map((l) => [
      esc(l.referenceNo),
      esc(l.letterDate),
      esc(l.recipientName),
      esc(l.recipientTitle),
      esc(l.subject),
      esc(l.status),
      l.signatureApplied ? 'Yes' : 'No',
    ]),
  ];
  const csv = rows.map((r) => r.join(',')).join('\n');
  saveAs(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `Q25_Letters_Archive_${new Date().toISOString().slice(0, 10)}.csv`);
}

export async function exportArchiveZip(letters: Letter[], margins: PageMargins): Promise<void> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();

  for (const l of letters.slice(0, 50)) {
    const bytes = await exportLetterPdfVector(l, margins, l.signatureApplied);
    const safeName = `${(l.referenceNo || 'Q25').replace(/\//g, '-')}_${(
      l.recipientName || 'Letter'
    )
      .replace(/[^a-zA-Z0-9]/g, '_')
      .slice(0, 28)}.pdf`;
    zip.file(safeName, bytes);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  saveAs(blob, `Q25_Archive_PDFs_${new Date().toISOString().slice(0, 10)}.zip`);
}
