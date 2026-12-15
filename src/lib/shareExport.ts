import { CEO_INFO, COMPANY_INFO, type Letter } from '../types/letter';

/**
 * Converts HTML letter body into clean, readable plain text suitable for
 * WhatsApp messages and Email bodies, preserving paragraphs, lists, and tables.
 */
export function htmlBodyToPlainText(html: string): string {
  try {
    const doc = new DOMParser().parseFromString(html || '', 'text/html');
    const lines: string[] = [];

    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const txt = (node.textContent || '').replace(/\s+/g, ' ').trim();
        if (txt) lines.push(txt);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'table') {
        const rows = Array.from(el.querySelectorAll('tr'));
        if (rows.length > 0) {
          lines.push('');
          rows.forEach((tr, rIdx) => {
            const cells = Array.from(tr.querySelectorAll('th, td'))
              .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim())
              .filter(Boolean);
            if (cells.length > 0) {
              lines.push(cells.join('  |  '));
              if (rIdx === 0 && tr.querySelector('th')) {
                lines.push('----------------------------------------');
              }
            }
          });
          lines.push('');
        }
        return;
      }

      if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(el.querySelectorAll('li'));
        items.forEach((li, idx) => {
          const txt = (li.textContent || '').replace(/\s+/g, ' ').trim();
          if (txt) {
            lines.push(tag === 'ol' ? `${idx + 1}. ${txt}` : `• ${txt}`);
          }
        });
        lines.push('');
        return;
      }

      if (['p', 'div', 'h1', 'h2', 'h3', 'h4', 'br'].includes(tag)) {
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (el.querySelector('table, ul, ol')) {
          Array.from(el.childNodes).forEach(walk);
        } else if (txt) {
          lines.push(txt);
          lines.push('');
        }
        return;
      }

      Array.from(el.childNodes).forEach(walk);
    };

    Array.from(doc.body.childNodes).forEach(walk);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return (html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

export function formatLetterPlainText(letter: Letter, includeCompanyHeader = true): string {
  const parts: string[] = [];

  if (includeCompanyHeader) {
    parts.push(`${COMPANY_INFO.name} (${COMPANY_INFO.rc})`);
    parts.push(`Ref: ${letter.referenceNo || 'Q25'} | Date: ${letter.letterDate || ''}`);
    parts.push('');
  }

  const recipientLines = [
    letter.recipientName,
    letter.recipientTitle,
    ...(letter.recipientAddress || '').split('\n').map((s) => s.trim()),
  ].filter(Boolean);

  if (recipientLines.length > 0) {
    parts.push(recipientLines.join('\n'));
    parts.push('');
  }

  if (letter.subject) {
    parts.push(`SUBJECT: ${letter.subject.toUpperCase()}`);
    parts.push('');
  }

  if (letter.salutation) {
    parts.push(letter.salutation);
    parts.push('');
  }

  const bodyText = htmlBodyToPlainText(letter.body);
  if (bodyText) {
    parts.push(bodyText);
    parts.push('');
  }

  parts.push(letter.closingLine || 'Yours sincerely,');
  parts.push('');
  parts.push(CEO_INFO.name);
  parts.push(CEO_INFO.position);
  parts.push(`${COMPANY_INFO.name} · ${COMPANY_INFO.phone}`);

  return parts.join('\n');
}

export function buildWhatsAppUrl(phoneRaw: string, message: string): string {
  const digits = (phoneRaw || '').replace(/[^\d]/g, '');
  // WhatsApp URLs reliably accept up to ~3500 chars
  const trimmedMsg = message.slice(0, 3200);
  const encoded = encodeURIComponent(trimmedMsg);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildMailtoUrl(toEmail: string, subject: string, body: string): string {
  const cleanEmail = (toEmail || '').trim();
  // Keep mailto URI safe under ~1900 chars for broad client compatibility
  const safeSubject = encodeURIComponent(subject.slice(0, 180));
  const safeBody = encodeURIComponent(body.slice(0, 1500));
  return `mailto:${encodeURIComponent(cleanEmail)}?subject=${safeSubject}&body=${safeBody}`;
}
