import { comma } from '../i18n';
import type { Saved } from '../state';

/**
 * Saved sets as a table a spreadsheet opens: one row for each, oldest first, in centimetres.
 * The column names are fixed, in English, so that a file means the same wherever it was made.
 * Where the decimal mark is a comma, columns are parted with semicolons, which is what
 * spreadsheets set to those languages expect.
 */
export const CSV_COLUMNS = [
  'name',
  'date',
  'kind',
  'erect_length_cm',
  'erect_girth_cm',
  'flaccid_length_cm',
  'flaccid_girth_cm',
  'stretched_length_cm',
  'stretched_girth_cm',
  'under_bust_cm',
  'bust_cm',
];

export function toCsv(saved: Saved[], decimalComma = comma): string {
  const sep = decimalComma ? ';' : ',';
  const n = (v: number | undefined) => (v === undefined ? '' : decimalComma ? v.toFixed(1).replace('.', ',') : v.toFixed(1));
  // A name is free text: quote it, and never let it start a formula in a spreadsheet.
  const text = (s: string) => `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const rows = [...saved]
    .sort((a, b) => a.at - b.at)
    .map((e) => {
      const p = e.penis?.sizes;
      const b = e.bust?.size;
      return [
        text(e.name),
        new Date(e.at).toISOString().slice(0, 10),
        e.mode === 'penis' ? 'penis' : 'breasts',
        n(p?.erect.length),
        n(p?.erect.girth),
        n(p?.flaccid.length),
        n(p?.flaccid.girth),
        n(p?.stretched.length),
        n(p?.stretched.girth),
        n(b?.under),
        n(b?.bust),
      ].join(sep);
    });
  return [CSV_COLUMNS.join(sep), ...rows].join('\r\n') + '\r\n';
}
