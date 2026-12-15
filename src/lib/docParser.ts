import { escapeHtml } from './letterBlocks';

export interface BoqRow {
  description: string;
  unit: string;
  qty: string;
  rate: string;
  amount: string;
}

export interface BoqSection {
  number: string;
  title: string;
  rows: BoqRow[];
  subtotal: string | null;
}

export interface BoqResult {
  isBOQ: boolean;
  recipient?: string;
  sections: BoqSection[];
  grandTotal: string | null;
}

export interface TableParseStats {
  tables: number;
  rows: number;
  fixes: string[];
}

function cleanCell(c: string): string {
  return (c || '')
    .toString()
    .replace(/\s+/g, ' ')
    .replace(/[|¦]/g, '')
    .replace(/^\s*[-_.]+\s*$/, '')
    .trim();
}

function isNumericCell(c: string): boolean {
  const t = (c || '').toString().replace(/[₦$,\s]/g, '').trim();
  return /^-?\d+(\.\d+)?%?$/.test(t) || /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t);
}

function isHeaderRow(cells: string[]): boolean {
  const joined = cells.join(' ').toLowerCase();
  const keywords = [
    'item',
    'description',
    'desc',
    'unit',
    'qty',
    'quantity',
    'rate',
    'amount',
    'price',
    'total',
    'no',
    's/n',
    'sn',
    'specification',
    'work',
    'material',
    'cost',
    'date',
    'name',
  ];
  const matches = keywords.filter((k) => joined.includes(k)).length;
  return matches >= 2 && !cells.some((c) => /^\d{4,}$/.test(c.replace(/[,₦]/g, '')));
}

function splitLineToCells(line: string): string[] {
  const trimmed = (line || '').trim();
  if (!trimmed) return [];
  if (trimmed.includes('|')) {
    return trimmed
      .split('|')
      .map(cleanCell)
      .filter((_, i, arr) => !((i === 0 || i === arr.length - 1) && arr[i] === ''));
  }
  if (trimmed.includes('\t')) return trimmed.split('\t').map(cleanCell);
  if (/\s{2,}/.test(trimmed)) return trimmed.split(/\s{2,}/).map(cleanCell);
  if (trimmed.includes(',') && (trimmed.match(/,/g) || []).length >= 2) {
    return trimmed.split(',').map(cleanCell);
  }
  return [trimmed];
}

function scoreTableLine(line: string): number {
  const trimmed = (line || '').trim();
  if (!trimmed || trimmed.length < 3) return 0;
  let score = 0;
  if (trimmed.includes('|')) score += 0.5;
  if (trimmed.includes('\t')) score += 0.4;
  if ((trimmed.match(/\s{2,}/g) || []).length >= 2) score += 0.4;
  const cells = splitLineToCells(trimmed);
  if (cells.length >= 3) score += 0.3;
  else if (cells.length === 2) score += 0.15;
  if (cells.some(isNumericCell)) score += 0.2;
  if (/₦|LS|m²|m³|sqm|tonne|kg|No\.?/i.test(trimmed)) score += 0.15;
  if (cells.length === 1 && cells[0].length > 120) score -= 0.3;
  return Math.min(Math.max(score, 0), 1);
}

interface RawTableLine {
  raw: string;
  cells: string[];
  score: number;
  lineIndex: number;
}

type DocBlock =
  | { type: 'text'; content: string }
  | { type: 'table'; rows: RawTableLine[] };

function detectTableBlocks(text: string): DocBlock[] {
  const lines = (text || '').slice(0, 80000).split('\n').slice(0, 2000);
  const blocks: DocBlock[] = [];
  let currentTable: RawTableLine[] = [];
  let currentText: string[] = [];

  const flushText = () => {
    if (currentText.length) {
      const txt = currentText.join('\n').trim();
      if (txt) blocks.push({ type: 'text', content: txt });
      currentText = [];
    }
  };

  const flushTable = () => {
    if (currentTable.length >= 2) {
      const colCounts = currentTable.map((r) => r.cells.length);
      const avgCols = colCounts.reduce((a, b) => a + b, 0) / colCounts.length;
      const consistent =
        colCounts.filter((c) => Math.abs(c - avgCols) <= 1).length >= currentTable.length * 0.7;
      if (consistent && avgCols >= 2) {
        blocks.push({ type: 'table', rows: [...currentTable] });
      } else {
        blocks.push({ type: 'text', content: currentTable.map((r) => r.raw).join('\n') });
      }
    } else if (currentTable.length === 1) {
      if (currentTable[0].score > 0.8) {
        blocks.push({ type: 'table', rows: [...currentTable] });
      } else {
        blocks.push({ type: 'text', content: currentTable[0].raw });
      }
    }
    currentTable = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] || '';
    if (!line.trim()) {
      if (currentTable.length) flushTable();
      currentText.push(line);
      continue;
    }
    const score = scoreTableLine(line);
    const cells = splitLineToCells(line);
    const nextScores: number[] = [];
    for (let j = 1; j <= 2; j++) {
      if (i + j < lines.length) nextScores.push(scoreTableLine(lines[i + j] || ''));
    }
    const avgNext = nextScores.length
      ? nextScores.reduce((a, b) => a + b, 0) / nextScores.length
      : 0;
    const isTable =
      (score >= 0.5 && cells.length >= 2) || (score >= 0.4 && avgNext >= 0.5 && cells.length >= 2);
    if (isTable) {
      if (currentText.length) flushText();
      currentTable.push({ raw: line, cells, score, lineIndex: i });
    } else {
      if (currentTable.length) flushTable();
      currentText.push(line);
    }
  }

  if (currentTable.length) flushTable();
  if (currentText.length) flushText();
  return blocks;
}

function fixTableErrors(rowsInput: RawTableLine[]): {
  headers: string[];
  rows: string[][];
  fixed: string[];
} {
  let rows = rowsInput.map((r) => [...r.cells]);
  if (rows.length === 0) return { headers: [], rows: [], fixed: [] };

  const freq: Record<number, number> = {};
  rows.forEach((r) => {
    freq[r.length] = (freq[r.length] || 0) + 1;
  });
  const targetCols = parseInt(Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0], 10);
  if (targetCols < 2) return { headers: [], rows: [], fixed: ['Not a table'] };

  const fixes: string[] = [];
  const fixedRows: string[][] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || [];
    if (row.length === targetCols) {
      fixedRows.push(row);
    } else if (row.length < targetCols) {
      if (i + 1 < rows.length && rows[i + 1].length === 1) {
        const merged = [...row];
        merged[0] = `${merged[0] || ''} ${rows[i + 1][0] || ''}`.trim();
        while (merged.length < targetCols) merged.push('');
        fixedRows.push(merged);
        fixes.push(`Merged wrapped row at line ${i + 1}`);
        i++;
      } else if (row.length === targetCols - 1) {
        const last = row[row.length - 1] || '';
        const twoNums = last.match(/([0-9,]+\.?\d*)\s+([0-9,]+\.?\d*)$/);
        if (twoNums) {
          const newRow = [...row];
          newRow[newRow.length - 1] = twoNums[1];
          newRow.push(twoNums[2]);
          fixedRows.push(newRow);
          fixes.push(`Split combined numeric columns at row ${i + 1}`);
        } else {
          const padded = [...row];
          while (padded.length < targetCols) padded.push('');
          fixedRows.push(padded);
        }
      } else {
        const padded = [...row];
        while (padded.length < targetCols) padded.push('');
        fixedRows.push(padded);
      }
    } else {
      if (targetCols >= 3) {
        const extra = row.length - targetCols;
        fixedRows.push([row.slice(0, extra + 1).join(' '), ...row.slice(extra + 1)]);
        fixes.push(`Merged split description at row ${i + 1}`);
      } else {
        fixedRows.push(row.slice(0, targetCols));
      }
    }
  }

  rows = fixedRows;
  let headers: string[] = [];
  let dataRows = rows;
  let hasHeader = false;

  if (rows.length >= 2) {
    const first = rows[0];
    if (isHeaderRow(first) || (!first.some(isNumericCell) && rows[1].some(isNumericCell))) {
      headers = first;
      dataRows = rows.slice(1);
      hasHeader = true;
      fixes.push('Detected table header row');
    }
  }

  if (!hasHeader) {
    const hasUnits = rows.some((r) =>
      r.some((c) => /^(LS|m²|m³|m\b|tonne|No\.?)$/i.test((c || '').trim()))
    );
    if (hasUnits && targetCols === 5) {
      headers = ['Description', 'Unit', 'Qty', 'Rate (₦)', 'Amount (₦)'];
    } else if (hasUnits && targetCols === 4) {
      headers = ['Description', 'Qty', 'Rate (₦)', 'Amount (₦)'];
    } else if (targetCols === 3 && rows.some((r) => r.some(isNumericCell))) {
      headers = ['Item', 'Description', 'Amount'];
    } else {
      headers = Array.from({ length: targetCols }, (_, i) => `Column ${i + 1}`);
    }
    fixes.push('Generated missing column headers');
  }

  const cleanedData = dataRows
    .map((r) => r.map(cleanCell))
    .filter((r) => r.some((c) => c.length > 0));
  const cleanedHeaders = headers.map(cleanCell);

  return { headers: cleanedHeaders, rows: cleanedData, fixed: fixes };
}

export function parseBOQ(text: string): BoqResult {
  const lines = (text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 1000);

  const recipientMatch = (text || '').match(
    /(?:Prepared For|Client|For)[:\s]+([A-Z][a-z]+\s+[A-Z][a-z]+)/i
  );

  const sections: BoqSection[] = [];
  let currentSec: BoqSection | null = null;
  let grandTotal: string | null = null;

  for (const line of lines) {
    const sectionMatch = line.match(
      /^(\d+(?:\.\d+)*)\s*[—–\-:\.]\s*(.+?)(?:\s+Total\s*[:\s]*(?:₦|NGN)?\s*([\d,\.]+))?$/i
    );
    const sectionAltMatch = line.match(/^(Section\s+\d+|Part\s+[A-Z0-9]+)\s*[:\-—]?\s*(.+)$/i);

    if (sectionMatch || sectionAltMatch) {
      const num = sectionMatch ? sectionMatch[1] : sectionAltMatch![1];
      const title = (sectionMatch ? sectionMatch[2] : sectionAltMatch![2])
        .replace(/Total$/i, '')
        .trim();
      currentSec = { number: num, title, rows: [], subtotal: null };
      sections.push(currentSec);
      continue;
    }

    const totalMatch = line.match(
      /(?:Grand\s+Total|Total\s+Estimate|Total\s+Cost|Sub\s*Total|Section\s+Total)[:\s]*(?:₦|NGN)?\s*([\d,\.]+)/i
    );
    if (totalMatch) {
      if (/grand|estimate/i.test(line)) grandTotal = totalMatch[1];
      else if (currentSec) currentSec.subtotal = totalMatch[1];
      continue;
    }

    const rowMatch = line.match(
      /^(.+?)\s+(LS|m²|m³|m\b|sqm|cbm|tonne|kg|No\.?|Lot|Pcs|Set)\s+([\d,\.]+)\s+([\d,\.]+)\s+(?:₦|NGN)?\s*([\d,\.]+)/i
    );
    if (rowMatch) {
      if (!currentSec) {
        currentSec = { number: '1', title: 'General Works', rows: [], subtotal: null };
        sections.push(currentSec);
      }
      currentSec.rows.push({
        description: rowMatch[1].trim(),
        unit: rowMatch[2],
        qty: rowMatch[3],
        rate: rowMatch[4],
        amount: rowMatch[5],
      });
    }
  }

  return {
    isBOQ: sections.length > 0 && sections.some((s) => s.rows.length > 0),
    recipient: recipientMatch ? recipientMatch[1] : undefined,
    sections,
    grandTotal,
  };
}

export function formatBOQToHtml(boq: BoqResult): string {
  const sectionsHtml = boq.sections
    .map((sec) => {
      const rowsHtml = sec.rows
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.description)}</td><td>${escapeHtml(r.unit)}</td><td class="num">${escapeHtml(
              r.qty
            )}</td><td class="num">${escapeHtml(r.rate)}</td><td class="num">${escapeHtml(r.amount)}</td></tr>`
        )
        .join('');
      const subRow = sec.subtotal
        ? `<tr style="background:#f3efe6;font-weight:700"><td colspan="4" style="text-align:right">${escapeHtml(
            sec.title
          )} Subtotal</td><td class="num">₦${escapeHtml(sec.subtotal)}</td></tr>`
        : '';

      return `<p><strong>${escapeHtml(sec.number)} — ${escapeHtml(
        sec.title
      )}</strong></p><table class="letter-table"><thead><tr><th>Description</th><th>Unit</th><th class="num">Qty</th><th class="num">Rate (₦)</th><th class="num">Amount (₦)</th></tr></thead><tbody>${rowsHtml}${subRow}</tbody></table>`;
    })
    .join('<p><br/></p>');

  const grandHtml = boq.grandTotal
    ? `<p style="font-weight:700;margin-top:12px">GRAND TOTAL ESTIMATE: ₦${escapeHtml(
        boq.grandTotal
      )}</p>`
    : '';

  return sectionsHtml + grandHtml;
}

export function analyzeAndFormatText(
  rawText: string,
  extractedHtml?: string
): {
  html: string;
  hasTables: boolean;
  stats: TableParseStats;
} {
  if (extractedHtml && extractedHtml.includes('<table')) {
    return {
      html: extractedHtml,
      hasTables: true,
      stats: { tables: (extractedHtml.match(/<table/g) || []).length, rows: 0, fixes: ['Preserved native Word tables'] },
    };
  }

  const blocks = detectTableBlocks(rawText);
  const htmlParts: string[] = [];
  let totalTables = 0;
  let totalRows = 0;
  const allFixes: string[] = [];

  for (const block of blocks) {
    if (block.type === 'text') {
      const paras = block.content
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      for (const para of paras) {
        const lines = para
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        const bulletLines = lines.filter((l) => /^([-•*]|\d+[.)])\s+/.test(l));
        if (bulletLines.length >= 2 && bulletLines.length === lines.length) {
          const isOrdered = /^\d+[.)]/.test(bulletLines[0]);
          const tag = isOrdered ? 'ol' : 'ul';
          const items = bulletLines
            .map((l) => `<li>${escapeHtml(l.replace(/^([-•*]|\d+[.)])\s+/, ''))}</li>`)
            .join('');
          htmlParts.push(`<${tag}>${items}</${tag}>`);
        } else {
          htmlParts.push(`<p>${escapeHtml(lines.join(' '))}</p>`);
        }
      }
    } else {
      const fixed = fixTableErrors(block.rows);
      if (fixed.rows.length > 0) {
        totalTables++;
        totalRows += fixed.rows.length;
        allFixes.push(...fixed.fixed);
        const ths = fixed.headers
          .map((h) => {
            const isNum = /amount|rate|qty|price|total|cost/i.test(h);
            return `<th${isNum ? ' class="num"' : ''}>${escapeHtml(h)}</th>`;
          })
          .join('');
        const trs = fixed.rows
          .map((row) => {
            const tds = row
              .map((cell) => {
                const isNum = isNumericCell(cell);
                return `<td${isNum ? ' class="num"' : ''}>${escapeHtml(cell)}</td>`;
              })
              .join('');
            return `<tr>${tds}</tr>`;
          })
          .join('');
        htmlParts.push(`<table class="letter-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`);
      }
    }
  }

  return {
    html: htmlParts.join('\n') || `<p>${escapeHtml(rawText.slice(0, 5000))}</p>`,
    hasTables: totalTables > 0,
    stats: { tables: totalTables, rows: totalRows, fixes: allFixes },
  };
}
