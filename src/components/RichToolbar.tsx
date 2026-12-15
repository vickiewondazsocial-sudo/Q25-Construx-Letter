import React, { useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Table2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Heading2,
  RemoveFormatting,
  Plus,
  Minus,
  Trash2,
  Sigma,
} from 'lucide-react';

interface RichToolbarProps {
  editorRef: React.RefObject<HTMLDivElement | null>;
  disabled?: boolean;
  activeCell: HTMLTableCellElement | null;
  onBodyChange?: () => void;
}

export const RichToolbar: React.FC<RichToolbarProps> = ({
  editorRef,
  disabled = false,
  activeCell,
  onBodyChange,
}) => {
  const [align, setAlign] = useState<'left' | 'center' | 'right' | 'justify'>('left');
  const [showTableBuilder, setShowTableBuilder] = useState(false);
  const [rowsCount, setRowsCount] = useState(3);
  const [colsCount, setColsCount] = useState(3);
  const savedRangeRef = React.useRef<Range | null>(null);

  const captureSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const exec = (cmd: string, val: string | null = null) => {
    if (disabled) return;
    editorRef.current?.focus();
    document.execCommand(cmd, false, val ?? undefined);
    onBodyChange?.();
  };

  const insertHtmlAtCursor = (html: string) => {
    if (disabled || !editorRef.current) return;
    editorRef.current.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && editorRef.current.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel?.removeAllRanges();
      sel?.addRange(savedRangeRef.current);
      savedRangeRef.current = null;
    }
    if (sel && sel.rangeCount > 0 && editorRef.current.contains(sel.anchorNode)) {
      document.execCommand('insertHTML', false, html);
    } else {
      editorRef.current.innerHTML = (editorRef.current.innerHTML || '') + html;
    }
    onBodyChange?.();
  };

  const insertCustomTable = (rows: number, cols: number, preset?: 'boq' | 'summary' | 'standard') => {
    let headers: string[] = [];
    let bodyRowsHtml = '';

    if (preset === 'boq') {
      headers = ['Description', 'Unit', 'Qty', 'Rate (₦)', 'Amount (₦)'];
      const rCount = Math.max(2, rows);
      for (let r = 0; r < rCount; r++) {
        bodyRowsHtml += `<tr><td>Scope Item ${r + 1}</td><td>LS</td><td class="num">1</td><td class="num">0.00</td><td class="num">0.00</td></tr>`;
      }
      bodyRowsHtml += `<tr class="total-row"><td colspan="4" style="text-align:right;font-weight:700">Total</td><td class="num">₦0.00</td></tr>`;
    } else if (preset === 'summary') {
      headers = ['Item / Specification', 'Details'];
      for (let r = 0; r < Math.max(2, rows); r++) {
        bodyRowsHtml += `<tr><td>Specification ${r + 1}</td><td>Enter details...</td></tr>`;
      }
    } else {
      headers = Array.from({ length: cols }, (_, i) => `Column ${i + 1}`);
      for (let r = 0; r < rows; r++) {
        const tds = Array.from({ length: cols }, () => `<td><br/></td>`).join('');
        bodyRowsHtml += `<tr>${tds}</tr>`;
      }
    }

    const ths = headers
      .map((h, idx) => {
        const isNum = preset === 'boq' && idx >= 2;
        return `<th${isNum ? ' class="num"' : ''}>${h}</th>`;
      })
      .join('');

    const tableHtml = `<table class="letter-table"><thead><tr>${ths}</tr></thead><tbody>${bodyRowsHtml}</tbody></table><p><br/></p>`;
    insertHtmlAtCursor(tableHtml);
    setShowTableBuilder(false);
  };

  // Contextual Table Cell/Row/Column Operations
  const getTableContext = () => {
    if (!activeCell) return null;
    const tr = activeCell.closest('tr') as HTMLTableRowElement | null;
    const table = activeCell.closest('table') as HTMLTableElement | null;
    if (!tr || !table) return null;
    return { cell: activeCell, tr, table };
  };

  const addRowBelow = () => {
    const ctx = getTableContext();
    if (!ctx) return;
    const tbody = ctx.table.querySelector('tbody') || ctx.table;
    const colCount = ctx.table.querySelector('tr')?.children.length || ctx.tr.children.length;
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement('td');
      if (ctx.tr.children[i]?.classList.contains('num')) td.classList.add('num');
      td.innerHTML = '<br/>';
      newRow.appendChild(td);
    }
    if (ctx.tr.parentElement === ctx.table.querySelector('thead')) {
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      ctx.tr.insertAdjacentElement('afterend', newRow);
    }
    onBodyChange?.();
  };

  const removeCurrentRow = () => {
    const ctx = getTableContext();
    if (!ctx) return;
    if (ctx.tr.parentElement?.tagName.toLowerCase() === 'thead') return;
    const tbody = ctx.table.querySelector('tbody');
    if (tbody && tbody.rows.length <= 1) return;
    ctx.tr.remove();
    onBodyChange?.();
  };

  const addColumnRight = () => {
    const ctx = getTableContext();
    if (!ctx) return;
    const colIdx = Array.from(ctx.tr.children).indexOf(ctx.cell);
    const allRows = Array.from(ctx.table.querySelectorAll('tr'));
    allRows.forEach((row) => {
      const isHeader = row.parentElement?.tagName.toLowerCase() === 'thead' || Boolean(row.querySelector('th'));
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.textContent = isHeader ? 'New Column' : '';
      const refCell = row.children[colIdx];
      if (refCell) {
        refCell.insertAdjacentElement('afterend', newCell);
      } else {
        row.appendChild(newCell);
      }
    });
    onBodyChange?.();
  };

  const removeCurrentColumn = () => {
    const ctx = getTableContext();
    if (!ctx) return;
    const colIdx = Array.from(ctx.tr.children).indexOf(ctx.cell);
    const firstRow = ctx.table.querySelector('tr');
    if (!firstRow || firstRow.children.length <= 1) return;
    Array.from(ctx.table.querySelectorAll('tr')).forEach((row) => {
      const target = row.children[colIdx];
      if (target) target.remove();
    });
    onBodyChange?.();
  };

  const toggleTotalRow = () => {
    const ctx = getTableContext();
    if (!ctx) return;
    if (ctx.tr.parentElement?.tagName.toLowerCase() === 'thead') return;
    ctx.tr.classList.toggle('total-row');
    onBodyChange?.();
  };

  const toggleNumericAlignColumn = () => {
    const ctx = getTableContext();
    if (!ctx) return;
    const colIdx = Array.from(ctx.tr.children).indexOf(ctx.cell);
    const willBeNum = !ctx.cell.classList.contains('num');
    Array.from(ctx.table.querySelectorAll('tr')).forEach((row) => {
      const target = row.children[colIdx];
      if (target) {
        if (willBeNum) target.classList.add('num');
        else target.classList.remove('num');
      }
    });
    onBodyChange?.();
  };

  const deleteCurrentTable = () => {
    const ctx = getTableContext();
    if (!ctx) return;
    ctx.table.remove();
    onBodyChange?.();
  };

  const btnBase =
    'min-w-[38px] min-h-[38px] sm:min-w-[32px] sm:min-h-[32px] flex items-center justify-center border border-transparent text-[#57524C] dark:text-[#A8A29A] hover:text-[#181615] dark:hover:text-[#F4F1EA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors disabled:opacity-40 cursor-pointer';

  return (
    <div className="space-y-1.5">
      <div
        className="flex flex-wrap items-center gap-1 p-1.5 bg-[#EFECE5]/75 dark:bg-[#1C1C1F] border border-black/10 dark:border-white/10"
        role="toolbar"
        aria-label="Letter formatting tools"
      >
        <button
          type="button"
          disabled={disabled}
          className={btnBase}
          onMouseDown={(e) => {
            e.preventDefault();
            exec('formatBlock', '<h3>');
          }}
          title="Section heading"
          aria-label="Section heading"
        >
          <Heading2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled}
          className={btnBase}
          onMouseDown={(e) => {
            e.preventDefault();
            exec('bold');
          }}
          title="Bold"
          aria-label="Bold"
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled}
          className={btnBase}
          onMouseDown={(e) => {
            e.preventDefault();
            exec('italic');
          }}
          title="Italic"
          aria-label="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled}
          className={btnBase}
          onMouseDown={(e) => {
            e.preventDefault();
            exec('underline');
          }}
          title="Underline"
          aria-label="Underline"
        >
          <Underline className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-5 bg-black/10 dark:bg-white/10 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          disabled={disabled}
          className={btnBase}
          onMouseDown={(e) => {
            e.preventDefault();
            exec('insertUnorderedList');
          }}
          title="Bulleted list"
          aria-label="Bulleted list"
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled}
          className={btnBase}
          onMouseDown={(e) => {
            e.preventDefault();
            exec('insertOrderedList');
          }}
          title="Numbered list"
          aria-label="Numbered list"
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-5 bg-black/10 dark:bg-white/10 mx-0.5" aria-hidden="true" />

        {(
          [
            { key: 'left', cmd: 'justifyLeft', label: 'Align left', icon: AlignLeft },
            { key: 'center', cmd: 'justifyCenter', label: 'Align center', icon: AlignCenter },
            { key: 'right', cmd: 'justifyRight', label: 'Align right', icon: AlignRight },
            { key: 'justify', cmd: 'justifyFull', label: 'Justify', icon: AlignJustify },
          ] as const
        ).map(({ key, cmd, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            className={`${btnBase} ${
              align === key ? 'bg-[#C9A227] !text-[#111111] border-[#A68A1F]' : ''
            }`}
            onMouseDown={(e) => {
              e.preventDefault();
              exec(cmd);
              setAlign(key);
            }}
            title={label}
            aria-label={label}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        ))}

        <button
          type="button"
          disabled={disabled}
          className={btnBase}
          onMouseDown={(e) => {
            e.preventDefault();
            exec('removeFormat');
          }}
          title="Clean formatting"
          aria-label="Clean formatting"
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </button>

        <div className="w-px h-5 bg-black/10 dark:bg-white/10 mx-0.5" aria-hidden="true" />

        <button
          type="button"
          disabled={disabled}
          onMouseDown={captureSelection}
          onClick={() => setShowTableBuilder((v) => !v)}
          className={`min-h-[38px] sm:min-h-[32px] px-2.5 text-xs font-semibold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
            showTableBuilder
              ? 'bg-[#C9A227] text-[#111111] border-[#A68A1F]'
              : 'border-black/12 dark:border-white/12 bg-white dark:bg-[#141416] text-[#181615] dark:text-[#F4F1EA] hover:border-[#C9A227]'
          }`}
          title="Create & insert table"
        >
          <Table2 className="w-3.5 h-3.5" />
          <span>Table</span>
        </button>
      </div>

      {/* Interactive Table Builder Panel */}
      {showTableBuilder && !disabled && (
        <div className="p-3 bg-white dark:bg-[#1C1C1F] border border-[#C9A227]/60 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#181615] dark:text-[#F4F1EA]">
              Create Table &amp; Insert at Cursor
            </span>
            <span className="text-[11px] text-[#6B655E] dark:text-[#9E978E]">
              Click any cell after inserting to type or press Tab
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => insertCustomTable(3, 3, 'standard')}
              className="min-h-[38px] px-2.5 border border-black/12 dark:border-white/12 hover:border-[#C9A227] font-medium text-left cursor-pointer"
            >
              3×3 Standard
            </button>
            <button
              type="button"
              onClick={() => insertCustomTable(3, 5, 'boq')}
              className="min-h-[38px] px-2.5 border border-black/12 dark:border-white/12 hover:border-[#C9A227] font-medium text-left cursor-pointer"
            >
              5-Col BOQ Schedule
            </button>
            <button
              type="button"
              onClick={() => insertCustomTable(4, 2, 'summary')}
              className="col-span-2 sm:col-span-1 min-h-[38px] px-2.5 border border-black/12 dark:border-white/12 hover:border-[#C9A227] font-medium text-left cursor-pointer"
            >
              2-Col Key / Value
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-black/8 dark:border-white/8">
            <div className="w-20">
              <label className="block text-[10px] uppercase tracking-wider text-[#6B655E] dark:text-[#9E978E] mb-1">
                Rows
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={rowsCount}
                onChange={(e) => setRowsCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="w-full h-9 px-2 font-mono-tabular bg-[#F7F5F0] dark:bg-[#141416] border border-black/12 dark:border-white/12"
              />
            </div>
            <div className="w-20">
              <label className="block text-[10px] uppercase tracking-wider text-[#6B655E] dark:text-[#9E978E] mb-1">
                Columns
              </label>
              <input
                type="number"
                min={1}
                max={8}
                value={colsCount}
                onChange={(e) => setColsCount(Math.max(1, Math.min(8, Number(e.target.value) || 1)))}
                className="w-full h-9 px-2 font-mono-tabular bg-[#F7F5F0] dark:bg-[#141416] border border-black/12 dark:border-white/12"
              />
            </div>
            <button
              type="button"
              onClick={() => insertCustomTable(rowsCount, colsCount, 'standard')}
              className="flex-1 min-h-[36px] px-3 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] font-semibold cursor-pointer whitespace-nowrap"
            >
              Insert {rowsCount} × {colsCount} Table
            </button>
          </div>
        </div>
      )}

      {/* Contextual Table Row/Column Editor (Visible when cursor is inside a table) */}
      {activeCell && !disabled && (
        <div className="flex flex-wrap items-center gap-1.5 p-2 bg-[#181615] text-white text-[11px]">
          <span className="font-semibold text-[#D4AF37] mr-1">Table Cell:</span>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              addRowBelow();
            }}
            className="px-2 py-1 border border-white/15 hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Row</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              removeCurrentRow();
            }}
            className="px-2 py-1 border border-white/15 hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer"
          >
            <Minus className="w-3 h-3" />
            <span>Row</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              addColumnRight();
            }}
            className="px-2 py-1 border border-white/15 hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>Col</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              removeCurrentColumn();
            }}
            className="px-2 py-1 border border-white/15 hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer"
          >
            <Minus className="w-3 h-3" />
            <span>Col</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              toggleNumericAlignColumn();
            }}
            className="px-2 py-1 border border-white/15 hover:border-[#D4AF37] cursor-pointer"
            title="Right-align numeric column"
          >
            Right-Align Col
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              toggleTotalRow();
            }}
            className="px-2 py-1 border border-white/15 hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer"
            title="Style current row as Total row"
          >
            <Sigma className="w-3 h-3" />
            <span>Total Row</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              deleteCurrentTable();
            }}
            className="ml-auto px-2 py-1 border border-red-400/40 text-red-300 hover:bg-red-900/40 flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Remove Table</span>
          </button>
        </div>
      )}
    </div>
  );
};
