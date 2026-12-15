import { CEO_INFO, type Letter, type LetterBlock } from '../types/letter';

function formatHumanDate(dateStr?: string): string {
  try {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T12:00:00');
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateStr || '';
  }
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Strips layout-breaking inline styles (heights, giant margins, page-breaks, foreign fonts/colors)
 * while preserving clean inline typography & table alignment so letters flow naturally in Q25 styling.
 */
function sanitizeElementForLetter(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('script, style, meta, link, iframe, object').forEach((n) => n.remove());

  const all = [clone, ...Array.from(clone.querySelectorAll('*'))] as HTMLElement[];

  for (const node of all) {
    const tag = node.tagName.toUpperCase();
    const prevClasses = (node.getAttribute('class') || '').split(/\s+/).filter(Boolean);

    if (tag === 'TABLE') {
      node.className = 'letter-table';
    } else if (tag === 'TR') {
      node.className = prevClasses.includes('total-row') ? 'total-row' : '';
    } else if (tag === 'TD' || tag === 'TH') {
      node.className = prevClasses.includes('num') ? 'num' : '';
    } else {
      node.removeAttribute('class');
    }

    if (node.style) {
      const textAlign = node.style.textAlign;
      const fontWeight = node.style.fontWeight;
      const fontStyle = node.style.fontStyle;
      const textDecoration = node.style.textDecoration;

      node.removeAttribute('style');

      if (textAlign && ['left', 'center', 'right', 'justify'].includes(textAlign)) {
        node.style.textAlign = textAlign;
      }
      if (fontWeight && ['bold', '600', '700', '800'].includes(fontWeight)) {
        node.style.fontWeight = fontWeight;
      }
      if (fontStyle === 'italic') {
        node.style.fontStyle = 'italic';
      }
      if (textDecoration && textDecoration.includes('underline')) {
        node.style.textDecoration = 'underline';
      }
    }

    if (tag !== 'TD' && tag !== 'TH') {
      node.removeAttribute('width');
      node.removeAttribute('height');
    } else {
      node.removeAttribute('height');
    }
  }
  return clone.outerHTML;
}

function cleanPlainText(raw: string): string {
  return (raw || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

const BLOCK_CHILD_SELECTOR =
  'p, div, ul, ol, table, h1, h2, h3, h4, h5, h6, section, article, blockquote, main, aside, header, footer, hr';

export function buildLetterBlocks(letter: Letter, showSignature: boolean): LetterBlock[] {
  try {
    const blocks: LetterBlock[] = [];
    const ref = (letter.referenceNo || '').slice(0, 50);
    const dateText = formatHumanDate(letter.letterDate);

    blocks.push({
      id: 'refdate',
      type: 'refdate',
      html: `<div class="letter-block lb-ref" style="display:flex;justify-content:space-between;align-items:baseline;font-size:10pt;margin-bottom:20px;padding-bottom:9px;border-bottom:1px solid rgba(0,0,0,0.12);color:#333">
        <div><strong style="color:#111;letter-spacing:0.3px">Ref:</strong> <span style="font-family:'JetBrains Mono',monospace">${escapeHtml(ref)}</span></div>
        <div style="font-weight:500">${escapeHtml(dateText)}</div>
      </div>`,
      text: `Ref: ${ref} ${dateText}`,
      keepTogether: true,
      heightEstimate: 36,
    });

    if (letter.recipientName || letter.recipientTitle || letter.recipientAddress) {
      const addrLines = (letter.recipientAddress || '')
        .slice(0, 500)
        .split('\n')
        .filter((l) => l.trim().length > 0)
        .map((l) => `<div>${escapeHtml(l)}</div>`)
        .join('');

      blocks.push({
        id: 'recipient',
        type: 'recipient',
        html: `<div class="letter-block lb-recipient" style="margin-bottom:20px;line-height:1.48;font-size:10.5pt;color:#111">
          ${letter.recipientName ? `<div style="font-weight:700;font-size:11pt">${escapeHtml(letter.recipientName.slice(0, 200))}</div>` : ''}
          ${letter.recipientTitle ? `<div style="color:#333;font-weight:500">${escapeHtml(letter.recipientTitle.slice(0, 200))}</div>` : ''}
          ${addrLines ? `<div style="color:#444;margin-top:2px">${addrLines}</div>` : ''}
        </div>`,
        text: `${letter.recipientName} ${letter.recipientTitle}`,
        keepTogether: true,
        heightEstimate: 68,
      });
    }

    if (letter.subject) {
      blocks.push({
        id: 'subject',
        type: 'subject',
        html: `<div class="letter-block lb-subject" style="font-weight:700;text-transform:uppercase;text-decoration:underline;text-underline-offset:4px;margin:10px 0 18px 0;font-size:11pt;letter-spacing:0.4px;color:#111">${escapeHtml(
          letter.subject.slice(0, 300)
        )}</div>`,
        text: letter.subject,
        keepTogether: true,
        heightEstimate: 40,
      });
    }

    if (letter.salutation) {
      blocks.push({
        id: 'salutation',
        type: 'salutation',
        html: `<div class="letter-block lb-salutation" style="margin-bottom:12px;font-weight:500;color:#111">${escapeHtml(
          letter.salutation.slice(0, 150)
        )}</div>`,
        text: letter.salutation,
        keepTogether: true,
        heightEstimate: 26,
      });
    }

    const rawBody = (letter.body || '<p style="color:#888">Start composing your letter...</p>').slice(
      0,
      150000
    );
    const parsedDoc = new DOMParser().parseFromString(rawBody, 'text/html');
    let count = 0;

    const pushPlainParagraphs = (rawText: string, idPrefix: string) => {
      const normalized = rawText.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      if (!normalized) return;
      const chunks = normalized.split(/\n\s*\n+/).map((c) => c.trim()).filter(Boolean);
      chunks.forEach((chunk, cIdx) => {
        if (count >= 300) return;
        blocks.push({
          id: `${idPrefix}-${cIdx}`,
          type: 'para',
          html: `<div class="letter-block lb-para" style="margin:8px 0"><p>${escapeHtml(chunk)}</p></div>`,
          text: chunk.slice(0, 500),
          keepTogether: false,
          heightEstimate: 36,
        });
        count++;
      });
    };

    const pushElementBlock = (el: HTMLElement, idxKey: string) => {
      if (count >= 300) return;
      const tag = el.tagName.toLowerCase();

      if (['script', 'style', 'meta', 'link', 'hr'].includes(tag)) return;

      if (tag === 'table') {
        const cleanTable = sanitizeElementForLetter(el);
        blocks.push({
          id: `body-table-${idxKey}`,
          type: 'table',
          html: `<div class="letter-block lb-table" style="margin:14px 0">${cleanTable}</div>`,
          text: 'TABLE',
          keepTogether: false,
          isTable: true,
          heightEstimate: 120,
        });
        count++;
        return;
      }

      if (tag === 'ul' || tag === 'ol') {
        const cleanList = sanitizeElementForLetter(el);
        blocks.push({
          id: `body-list-${idxKey}`,
          type: 'list',
          html: `<div class="letter-block lb-list" style="margin:10px 0">${cleanList}</div>`,
          text: cleanPlainText(el.textContent || '').slice(0, 300),
          keepTogether: false,
          heightEstimate: 60,
        });
        count++;
        return;
      }

      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
        const txt = cleanPlainText(el.textContent || '');
        if (!txt) return;
        const cleanHeading = sanitizeElementForLetter(el);
        blocks.push({
          id: `body-heading-${idxKey}`,
          type: 'heading',
          html: `<div class="letter-block lb-heading" style="break-inside:avoid;margin:16px 0 8px 0;font-weight:700;font-size:11.2pt;color:#111;letter-spacing:0.2px">${cleanHeading}</div>`,
          text: txt,
          keepTogether: true,
          heightEstimate: 32,
        });
        count++;
        return;
      }

      // Recursively unwrap ANY container (div, section, article, blockquote, span, or even p)
      // that contains block-level children like p, ul, ol, table, headings, or nested divs
      const canUnwrap =
        ['div', 'section', 'article', 'main', 'aside', 'header', 'footer', 'blockquote', 'p', 'span', 'font', 'b', 'strong', 'i', 'em'].includes(
          tag
        ) && Boolean(el.querySelector(BLOCK_CHILD_SELECTOR));

      if (canUnwrap) {
        let inlineBuffer = '';
        const flushInlineBuffer = (bufIdx: number) => {
          const cleaned = cleanPlainText(inlineBuffer.replace(/<[^>]+>/g, ''));
          if (cleaned) {
            const temp = document.createElement('p');
            temp.innerHTML = inlineBuffer;
            const cleanPara = sanitizeElementForLetter(temp);
            blocks.push({
              id: `body-inl-${idxKey}-${bufIdx}`,
              type: 'para',
              html: `<div class="letter-block lb-para" style="margin:8px 0">${cleanPara}</div>`,
              text: cleaned.slice(0, 500),
              keepTogether: false,
              heightEstimate: 36,
            });
            count++;
          }
          inlineBuffer = '';
        };

        Array.from(el.childNodes).forEach((child, cIdx) => {
          if (count >= 300) return;
          if (child.nodeType === Node.TEXT_NODE) {
            const t = child.textContent || '';
            if (cleanPlainText(t)) {
              inlineBuffer += escapeHtml(t);
            }
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            const childEl = child as HTMLElement;
            const childTag = childEl.tagName.toLowerCase();
            const isBlockEl =
              ['p', 'div', 'ul', 'ol', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'blockquote', 'main', 'aside', 'header', 'footer', 'hr'].includes(
                childTag
              ) || Boolean(childEl.querySelector(BLOCK_CHILD_SELECTOR));
            if (isBlockEl) {
              flushInlineBuffer(cIdx);
              pushElementBlock(childEl, `${idxKey}-${cIdx}`);
            } else if (childTag === 'br') {
              flushInlineBuffer(cIdx);
            } else {
              inlineBuffer += childEl.outerHTML;
            }
          }
        });
        flushInlineBuffer(999);
        return;
      }

      const txtContent = cleanPlainText(el.textContent || '');
      if (!txtContent && !el.querySelector('table, img')) return;

      // Split explicit <br> line breaks inside <p> / <div> into separate splittable paragraphs
      const innerHtml = el.innerHTML || '';
      if ((tag === 'p' || tag === 'div') && /<br\s*\/?>/i.test(innerHtml)) {
        const segments = innerHtml
          .split(/<br\s*\/?>/i)
          .map((s) => s.trim())
          .filter(Boolean);
        if (segments.length > 1) {
          segments.forEach((seg, sIdx) => {
            const temp = document.createElement('p');
            temp.innerHTML = seg;
            const segTxt = cleanPlainText(temp.textContent || '');
            if (!segTxt) return;
            const cleanSeg = sanitizeElementForLetter(temp);
            blocks.push({
              id: `body-br-${idxKey}-${sIdx}`,
              type: 'para',
              html: `<div class="letter-block lb-para" style="margin:8px 0">${cleanSeg}</div>`,
              text: segTxt.slice(0, 500),
              keepTogether: false,
              heightEstimate: 36,
            });
            count++;
          });
          return;
        }
      }

      // Only classify a paragraph as an implicit heading when it is clearly a short title or all-caps header
      const isAllCaps =
        txtContent.length > 4 &&
        txtContent.length < 75 &&
        /[A-Z]/.test(txtContent) &&
        txtContent.toUpperCase() === txtContent;
      const isShortColonLabel =
        txtContent.length > 2 &&
        txtContent.length < 56 &&
        txtContent.endsWith(':') &&
        !/[.,;!?]/.test(txtContent.slice(0, -1));
      const isHeading = isAllCaps || isShortColonLabel;

      const cleanPara = sanitizeElementForLetter(el);
      const margin = isHeading ? '16px 0 8px 0' : '8px 0';
      blocks.push({
        id: `body-${idxKey}`,
        type: isHeading ? 'heading' : 'para',
        html: `<div class="letter-block ${isHeading ? 'lb-heading' : 'lb-para'}" style="margin:${margin}">${cleanPara}</div>`,
        text: txtContent.slice(0, 500),
        keepTogether: isHeading,
        heightEstimate: isHeading ? 30 : 42,
      });
      count++;
    };

    Array.from(parsedDoc.body.childNodes).forEach((node, idx) => {
      if (count >= 300) return;
      if (node.nodeType === Node.TEXT_NODE) {
        pushPlainParagraphs((node.textContent || '').slice(0, 12000), `body-text-${idx}`);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        pushElementBlock(node as HTMLElement, String(idx));
      }
    });

    const signOffHtml = `
      <div class="letter-block lb-signoff" style="break-inside:avoid;margin-top:28px;line-height:1.5">
        <div style="font-size:10.5pt;margin-bottom:6px;color:#111">${escapeHtml(
          (letter.closingLine || 'Yours sincerely,').slice(0, 150)
        )}</div>
        ${
          showSignature
            ? `<img src="/sign.png" alt="CEO Signature" style="height:60px;margin:8px 0 6px 0;object-fit:contain;display:block" onerror="this.style.display='none'" />`
            : `<div style="height:40px"></div>`
        }
        <div style="font-weight:700;font-size:11pt;letter-spacing:0.2px;margin-top:4px;color:#111">${CEO_INFO.name}</div>
        <div style="font-weight:600;font-size:9.5pt;color:#333">${CEO_INFO.position}</div>
      </div>`;

    blocks.push({
      id: 'signoff',
      type: 'signoff',
      html: signOffHtml,
      text: `${letter.closingLine || ''} ${CEO_INFO.name}`,
      keepTogether: true,
      heightEstimate: 135,
    });

    return blocks.slice(0, 350);
  } catch (err) {
    console.error('buildLetterBlocks failed', err);
    return [
      {
        id: 'refdate',
        type: 'refdate',
        html: `<div>Ref: ${escapeHtml(letter.referenceNo || '')} · ${escapeHtml(letter.letterDate || '')}</div>`,
        text: 'ref',
        keepTogether: true,
        heightEstimate: 24,
      },
      {
        id: 'body-fallback',
        type: 'para',
        html: `<div>${(letter.body || '').slice(0, 5000)}</div>`,
        text: 'body',
        keepTogether: false,
        heightEstimate: 100,
      },
    ];
  }
}

export function parseTableForSplit(tableHtml: string): {
  headerHtml: string;
  bodyRows: string[];
  tableClass: string;
} | null {
  try {
    const doc = new DOMParser().parseFromString(tableHtml, 'text/html');
    const table = doc.querySelector('table');
    if (!table) return null;
    const thead = table.querySelector('thead');
    const allRows = Array.from(table.querySelectorAll('tr'));
    if (allRows.length === 0) return null;

    let headerHtml = '';
    let bodyRows: string[] = [];

    if (thead) {
      headerHtml = thead.outerHTML;
      bodyRows = allRows.filter((tr) => !thead.contains(tr)).map((r) => r.outerHTML);
    } else {
      const firstRow = allRows[0];
      const hasTh = Boolean(firstRow.querySelector('th'));
      if (hasTh || allRows.length >= 2) {
        headerHtml = `<thead>${firstRow.outerHTML}</thead>`;
        bodyRows = allRows.slice(1).map((r) => r.outerHTML);
      } else {
        headerHtml = '';
        bodyRows = allRows.map((r) => r.outerHTML);
      }
    }

    return {
      headerHtml,
      bodyRows,
      tableClass: table.className || 'letter-table',
    };
  } catch {
    return null;
  }
}

export function parseListForSplit(listHtml: string): {
  tag: 'ul' | 'ol';
  start: number;
  items: string[];
} | null {
  try {
    const doc = new DOMParser().parseFromString(listHtml, 'text/html');
    const list = doc.querySelector('ul, ol');
    if (!list) return null;
    const tag = list.tagName.toLowerCase() === 'ol' ? 'ol' : 'ul';
    const startAttr = parseInt(list.getAttribute('start') || '1', 10);

    // Gather direct <li> items, or fall back to top-level <li> elements inside stray wrappers
    let items = Array.from(list.children)
      .filter((c) => c.tagName.toLowerCase() === 'li')
      .map((li) => li.outerHTML);

    if (items.length === 0) {
      items = Array.from(list.querySelectorAll('li'))
        .filter((li) => li.closest('ul, ol') === list)
        .map((li) => li.outerHTML);
    }

    if (items.length === 0) return null;
    return {
      tag,
      start: Number.isNaN(startAttr) ? 1 : startAttr,
      items,
    };
  } catch {
    return null;
  }
}
