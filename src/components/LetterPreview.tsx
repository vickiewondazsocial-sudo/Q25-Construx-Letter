import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import {
  buildLetterBlocks,
  parseListForSplit,
  parseTableForSplit,
} from '../lib/letterBlocks';
import { DEFAULT_MARGINS, type Letter, type LetterBlock, type PageMargins } from '../types/letter';

interface LetterPreviewProps {
  letter: Letter;
  margins?: PageMargins;
  showSignature?: boolean;
}

const HEADER_BLOCK_TYPES = new Set<LetterBlock['type']>([
  'refdate',
  'recipient',
  'subject',
  'salutation',
]);

function countWordsInNode(node: Node): number {
  if (node.nodeType === Node.TEXT_NODE) {
    const matches = (node.textContent || '').match(/\S+/g);
    return matches ? matches.length : 0;
  }
  let sum = 0;
  node.childNodes.forEach((c) => {
    sum += countWordsInNode(c);
  });
  return sum;
}

/**
 * Clones a DOM subtree keeping only words whose global 0-based index falls in [fromWord, toWord),
 * preserving all inline formatting tags (<strong>, <em>, <u>, <span>) cleanly.
 */
function sliceNodeByWords(
  node: Node,
  fromWord: number,
  toWord: number,
  cursor: { idx: number }
): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent || '';
    const tokens = text.split(/(\s+)/);
    let out = '';
    for (const tok of tokens) {
      if (!tok) continue;
      if (/^\s+$/.test(tok)) {
        if (out.length > 0 && cursor.idx < toWord) {
          out += tok;
        }
      } else {
        const wordIdx = cursor.idx++;
        if (wordIdx >= fromWord && wordIdx < toWord) {
          out += tok;
        }
      }
    }
    const trimmed = fromWord === 0 ? out.replace(/\s+$/, '') : out.trimStart();
    if (!trimmed) return null;
    return document.createTextNode(trimmed);
  }

  if (node.nodeType === Node.ELEMENT_NODE) {
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') {
      return cursor.idx > fromWord && cursor.idx < toWord ? el.cloneNode(false) : null;
    }
    const clone = el.cloneNode(false) as HTMLElement;
    el.childNodes.forEach((child) => {
      const sliced = sliceNodeByWords(child, fromWord, toWord, cursor);
      if (sliced) clone.appendChild(sliced);
    });
    if (clone.childNodes.length === 0) return null;
    return clone;
  }

  return null;
}

/**
 * Splits a rich paragraph (<p> / <div>) or list item (<li>) at exact word boundaries
 * while preserving inline bold/italic/underline/alignment styling.
 */
function splitRichContainerHtml(
  wrapperHtml: string,
  buildCandidate: (innerElHtml: string) => string,
  fitsPredicate: (candidateHtml: string) => boolean,
  targetSelector: 'para' | 'li'
): [string, string] | null {
  try {
    const doc = new DOMParser().parseFromString(wrapperHtml, 'text/html');
    const root = doc.body.firstElementChild as HTMLElement | null;
    if (!root) return null;

    let target: HTMLElement = root;
    if (targetSelector === 'li') {
      const li = root.tagName.toLowerCase() === 'li' ? root : (root.querySelector('li') as HTMLElement | null);
      if (!li) return null;
      target = li;
    } else {
      const inner = root.querySelector('p, div, blockquote') as HTMLElement | null;
      target = inner || root;
    }

    const totalWords = countWordsInNode(target);
    if (totalWords < 6) return null;

    let lo = 1;
    let hi = totalWords - 1;
    let best = 0;

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const sliced = sliceNodeByWords(target, 0, mid, { idx: 0 }) as HTMLElement | null;
      if (!sliced) {
        lo = mid + 1;
        continue;
      }
      const candidate = buildCandidate(sliced.outerHTML);
      if (fitsPredicate(candidate)) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    if (best < 3 || totalWords - best < 2) return null;

    const firstNode = sliceNodeByWords(target, 0, best, { idx: 0 }) as HTMLElement | null;
    const restNode = sliceNodeByWords(target, best, totalWords, { idx: 0 }) as HTMLElement | null;
    if (!firstNode || !restNode) return null;

    return [buildCandidate(firstNode.outerHTML), buildCandidate(restNode.outerHTML)];
  } catch {
    return null;
  }
}

export const LetterPreview: React.FC<LetterPreviewProps> = ({
  letter,
  margins = DEFAULT_MARGINS,
  showSignature = true,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const measurerRef = useRef<HTMLDivElement | null>(null);
  const [pagesData, setPagesData] = useState<LetterBlock[][]>([[]]);
  const [scale, setScale] = useState(1);
  const [fitToWidth, setFitToWidth] = useState(true);
  const [layoutRevision, setLayoutRevision] = useState(0);
  const [layoutError, setLayoutError] = useState<string | null>(null);

  const blocks = useMemo(
    () => buildLetterBlocks(letter, showSignature),
    [letter, showSignature]
  );

  // Measure available width & detect hidden->visible transitions (e.g. mobile Preview tab switch)
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    let wasVisible = el.clientWidth > 0;
    const updateScale = () => {
      const w = el.clientWidth;
      if (w > 0) {
        if (!wasVisible) {
          wasVisible = true;
          setLayoutRevision((r) => r + 1);
        }
        if (!fitToWidth) {
          setScale(1);
        } else {
          const available = Math.max(260, w - 16);
          setScale(Math.min(1, available / 794));
        }
      } else {
        wasVisible = false;
      }
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        setLayoutRevision((r) => r + 1);
      });
    }

    return () => ro.disconnect();
  }, [fitToWidth]);

  // Paginate blocks accurately using offscreen A4 content measurer
  useEffect(() => {
    try {
      const measurer = measurerRef.current;
      const wrapper = wrapperRef.current;
      if (!measurer || !wrapper || wrapper.clientWidth === 0) return;

      const safeP1Top = Math.min(Math.max(margins.p1.top, 40), 340);
      const safeP1Bottom = Math.min(Math.max(margins.p1.bottom, 60), 260);
      const safeP2Top = Math.min(Math.max(margins.p2.top, 30), 280);
      const safeP2Bottom = Math.min(Math.max(margins.p2.bottom, 60), 260);

      const p1Width = Math.max(260, 794 - margins.p1.left - margins.p1.right);
      const p2Width = Math.max(260, 794 - margins.p2.left - margins.p2.right);

      const p1Usable = Math.max(300, 1123 - safeP1Top - safeP1Bottom - 6);
      const p2Usable = Math.max(300, 1123 - safeP2Top - safeP2Bottom - 6);

      measurer.style.width = `${p1Width}px`;

      const pages: LetterBlock[][] = [];
      let currentPageBlocks: LetterBlock[] = [];
      let currentHeight = 0;
      let currentUsable = p1Usable;
      let currentPageIdx = 0;

      // Measure cumulative rendered height using exact <div> wrappers matching .a4-content
      const measurePageHeight = (pageBlocks: LetterBlock[]): number => {
        try {
          measurer.innerHTML = pageBlocks.map((b) => `<div>${b.html}</div>`).join('');
          const rectH = Math.ceil(measurer.getBoundingClientRect().height);
          return Math.max(rectH, measurer.scrollHeight || 0);
        } catch {
          return 0;
        }
      };

      const measureHtml = (html: string): number => {
        try {
          measurer.innerHTML = `<div>${html}</div>`;
          const rectH = Math.ceil(measurer.getBoundingClientRect().height);
          return Math.max(rectH, measurer.scrollHeight || 0, 28);
        } catch {
          return 40;
        }
      };

      const pushNewPage = () => {
        pages.push(currentPageBlocks);
        currentPageBlocks = [];
        currentHeight = 0;
        currentPageIdx++;
        currentUsable = p2Usable;
        measurer.style.width = `${p2Width}px`;
      };

      const hasBodyContentOnCurrentPage = () =>
        currentPageBlocks.some((b) => !HEADER_BLOCK_TYPES.has(b.type));

      // Clone blocks so we never mutate useMemo output
      const queue: LetterBlock[] = [...blocks];

      for (let i = 0; i < queue.length; i++) {
        const blk = queue[i];
        const plainTxt = (blk.html || '').replace(/<[^>]+>/g, '').trim();
        if (!plainTxt && !blk.isTable && !blk.isSpacer && blk.type !== 'signoff') continue;

        // 1. Handle List Blocks (<ul> / <ol>) — split item-by-item and even split oversized <li> across pages
        if (blk.type === 'list') {
          const parsedList = parseListForSplit(blk.html);
          if (parsedList && parsedList.items.length > 0) {
            let remainingItems = [...parsedList.items];
            let nextStart = parsedList.start;
            let partIdx = 0;

            while (remainingItems.length > 0) {
              let taken = 0;
              for (let k = 1; k <= remainingItems.length; k++) {
                const startAttr =
                  parsedList.tag === 'ol' && nextStart > 1 ? ` start="${nextStart}"` : '';
                const candidateHtml = `<div class="letter-block lb-list" style="margin:8px 0"><${parsedList.tag}${startAttr}>${remainingItems
                  .slice(0, k)
                  .join('')}</${parsedList.tag}></div>`;
                const testPage = [...currentPageBlocks, { ...blk, html: candidateHtml }];
                if (measurePageHeight(testPage) <= currentUsable) {
                  taken = k;
                } else {
                  break;
                }
              }

              if (taken === 0) {
                // Before jumping to the next page (which would leave a blank gap after salutation),
                // check if the first <li> itself can split cleanly in the remaining space!
                const startAttr =
                  parsedList.tag === 'ol' && nextStart > 1 ? ` start="${nextStart}"` : '';
                const splitItem = splitRichContainerHtml(
                  remainingItems[0],
                  (liHtml) =>
                    `<div class="letter-block lb-list" style="margin:8px 0"><${parsedList.tag}${startAttr}>${liHtml}</${parsedList.tag}></div>`,
                  (candidateHtml) =>
                    measurePageHeight([...currentPageBlocks, { ...blk, html: candidateHtml }]) <=
                    currentUsable,
                  'li'
                );

                if (splitItem) {
                  const [firstCandidateHtml, restCandidateHtml] = splitItem;
                  currentPageBlocks.push({
                    ...blk,
                    id: `${blk.id}-lpart-${partIdx++}`,
                    html: firstCandidateHtml,
                  });
                  const restDoc = new DOMParser().parseFromString(restCandidateHtml, 'text/html');
                  const restLi = restDoc.querySelector('li');
                  if (restLi) {
                    remainingItems = [restLi.outerHTML, ...remainingItems.slice(1)];
                    pushNewPage();
                    continue;
                  }
                }

                if (currentPageBlocks.length > 0 && (hasBodyContentOnCurrentPage() || currentPageIdx > 0)) {
                  pushNewPage();
                  continue;
                }
                // If we're on Page 1 with nothing after salutation yet, keep at least 1 item on Page 1
                taken = 1;
              }

              const startAttr =
                parsedList.tag === 'ol' && nextStart > 1 ? ` start="${nextStart}"` : '';
              const sliceHtml = `<div class="letter-block lb-list" style="margin:8px 0"><${parsedList.tag}${startAttr}>${remainingItems
                .slice(0, taken)
                .join('')}</${parsedList.tag}></div>`;

              currentPageBlocks.push({
                ...blk,
                id: `${blk.id}-lpart-${partIdx++}`,
                html: sliceHtml,
              });
              currentHeight = measurePageHeight(currentPageBlocks);
              remainingItems = remainingItems.slice(taken);
              nextStart += taken;

              if (remainingItems.length > 0) {
                pushNewPage();
              }
            }
            continue;
          }
        }

        // 2. Handle Table Blocks — split row-by-row with repeated header across pages
        if (blk.isTable) {
          const parsed = parseTableForSplit(blk.html);
          if (parsed && parsed.bodyRows.length > 0) {
            const fullTest = [...currentPageBlocks, blk];
            if (measurePageHeight(fullTest) <= currentUsable) {
              currentPageBlocks.push(blk);
              currentHeight = measurePageHeight(currentPageBlocks);
              continue;
            }

            let remainingRows = [...parsed.bodyRows];
            let partIdx = 0;

            while (remainingRows.length > 0) {
              let taken = 0;
              for (let r = 1; r <= remainingRows.length; r++) {
                const candidateHtml = `<div class="letter-block lb-table" style="margin:12px 0"><table class="${parsed.tableClass}">${parsed.headerHtml}<tbody>${remainingRows
                  .slice(0, r)
                  .join('')}</tbody></table></div>`;
                const testPage = [...currentPageBlocks, { ...blk, html: candidateHtml }];
                if (measurePageHeight(testPage) <= currentUsable) {
                  taken = r;
                } else {
                  break;
                }
              }

              if (taken === 0) {
                if (currentPageBlocks.length > 0 && (hasBodyContentOnCurrentPage() || currentPageIdx > 0)) {
                  pushNewPage();
                  continue;
                }
                taken = 1;
              }

              const sliceHtml = `<div class="letter-block lb-table" style="margin:12px 0"><table class="${parsed.tableClass}">${parsed.headerHtml}<tbody>${remainingRows
                .slice(0, taken)
                .join('')}</tbody></table></div>`;

              currentPageBlocks.push({
                ...blk,
                id: `${blk.id}-tpart-${partIdx++}`,
                html: sliceHtml,
              });
              currentHeight = measurePageHeight(currentPageBlocks);
              remainingRows = remainingRows.slice(taken);

              if (remainingRows.length > 0) {
                pushNewPage();
              }
            }
            continue;
          }
        }

        // 3. Keep subheading paired with its following block (only break if page already has body content)
        const nextBlk = i + 1 < queue.length ? queue[i + 1] : null;
        if (blk.type === 'heading' && nextBlk && hasBodyContentOnCurrentPage()) {
          const nextPreviewH =
            nextBlk.isTable || nextBlk.type === 'list' ? 95 : measureHtml(nextBlk.html);
          const headingH = measureHtml(blk.html);
          if (currentHeight + headingH + Math.min(nextPreviewH, 105) > currentUsable) {
            pushNewPage();
          }
        }

        const testPage = [...currentPageBlocks, blk];
        const testHeight = measurePageHeight(testPage);

        if (testHeight <= currentUsable) {
          currentPageBlocks.push(blk);
          currentHeight = testHeight;
          continue;
        }

        // 4. Split oversized paragraphs cleanly at word boundaries while preserving rich inline tags
        if (blk.type === 'para') {
          const remaining = currentUsable - currentHeight;
          if (remaining >= 36 || !hasBodyContentOnCurrentPage()) {
            const split = splitRichContainerHtml(
              blk.html,
              (innerHtml) => `<div class="letter-block lb-para" style="margin:0">${innerHtml}</div>`,
              (candidateHtml) =>
                measurePageHeight([...currentPageBlocks, { ...blk, html: candidateHtml }]) <=
                currentUsable,
              'para'
            );
            if (split) {
              const [firstHtml, restHtml] = split;
              currentPageBlocks.push({
                ...blk,
                id: `${blk.id}-p1`,
                html: firstHtml,
              });
              pushNewPage();
              queue.splice(i + 1, 0, {
                ...blk,
                id: `${blk.id}-p2`,
                html: restHtml,
              });
              continue;
            }
          }
        }

        if (currentPageBlocks.length > 0) {
          pushNewPage();
        }
        currentPageBlocks.push(blk);
        currentHeight = measurePageHeight(currentPageBlocks);
      }

      if (currentPageBlocks.length > 0 || pages.length === 0) {
        pages.push(currentPageBlocks);
      }

      setPagesData(pages);
      setLayoutError(null);
    } catch (err) {
      setLayoutError(err instanceof Error ? err.message : 'Preview pagination error');
      setPagesData([blocks]);
    }
  }, [blocks, margins, layoutRevision]);

  return (
    <div ref={wrapperRef} className="w-full">
      {/* Studio Preview Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-black/10 dark:border-white/10">
        <div className="flex items-center gap-2.5 text-xs text-[#6B655E] dark:text-[#9E978E]">
          <span className="font-semibold text-[#181615] dark:text-[#F4F1EA]">
            Live A4 Stationery Preview
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            {pagesData.length} {pagesData.length === 1 ? 'Page' : 'Pages'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{Math.round(scale * 100)}%</span>
        </div>
        <button
          type="button"
          onClick={() => setFitToWidth((prev) => !prev)}
          className="min-h-[40px] sm:min-h-[32px] px-3 text-xs font-medium border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] text-[#181615] dark:text-[#F4F1EA] hover:border-[#C9A227] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {fitToWidth ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
          <span>{fitToWidth ? 'Actual Size (100%)' : 'Fit Width'}</span>
        </button>
      </div>

      {layoutError && (
        <div className="no-print mb-4 p-3 border border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200">
          Layout notice: {layoutError}
        </div>
      )}

      {/* Hidden offscreen measurer matching A4 content flow exactly */}
      <div
        ref={measurerRef}
        aria-hidden="true"
        className="a4-content"
        style={{
          position: 'absolute',
          left: '-99999px',
          top: 0,
          visibility: 'hidden',
          display: 'flow-root',
          boxSizing: 'border-box',
          padding: 0,
          margin: 0,
          height: 'auto',
          pointerEvents: 'none',
        }}
      />

      {/* Scaled Preview Canvas */}
      <div className={fitToWidth ? 'overflow-hidden w-full flex justify-center' : 'overflow-x-auto pb-4'}>
        <div
          className="print-only-canvas"
          style={
            fitToWidth && scale < 1
              ? {
                  width: `${Math.round(794 * scale)}px`,
                  height: `${Math.round(pagesData.length * 1151 * scale)}px`,
                  overflow: 'hidden',
                }
              : undefined
          }
        >
          <div
            className="flex flex-col items-center"
            style={
              fitToWidth && scale < 1
                ? {
                    width: '794px',
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                  }
                : undefined
            }
          >
            {pagesData.map((pageBlocks, idx) => {
              const m = idx === 0 ? margins.p1 : margins.p2;
              const bgSrc = idx === 0 ? '/letter1.png' : '/letter2.png';

              return (
                <div key={idx} className="a4-page" data-page-index={idx + 1}>
                  <img
                    src={bgSrc}
                    alt={`Q25 Luxury Construx letterhead page ${idx + 1}`}
                    className="a4-bg"
                    referrerPolicy="no-referrer"
                  />
                  <div
                    className="a4-content"
                    style={{
                      paddingTop: `${m.top}px`,
                      paddingRight: `${m.right}px`,
                      paddingBottom: `${m.bottom}px`,
                      paddingLeft: `${m.left}px`,
                    }}
                  >
                    {pageBlocks.map((blk) => (
                      <div key={blk.id} dangerouslySetInnerHTML={{ __html: blk.html }} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
