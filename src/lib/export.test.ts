import { describe, expect, it } from 'vitest';
import { CSV_COLUMNS, toCsv } from './export';
import type { Saved } from '../state';

const sets: Saved[] = [
  { id: 'b', name: 'June', at: Date.UTC(2026, 11, 2), mode: 'bust', bust: { size: { under: 78.5, bust: 96 }, form: { skew: 0, spread: 0 } } },
  {
    id: 'a',
    name: 'Me, "March"',
    at: Date.UTC(2026, 2, 9),
    mode: 'penis',
    penis: {
      sizes: { erect: { length: 14.25, girth: 12 }, flaccid: { length: 9.4, girth: 9.8 }, stretched: { length: 13.6, girth: 9.8 } },
      cut: true,
      shape: { curve: 0, side: 0, taper: 0 },
    },
  },
];

describe('spreadsheet export', () => {
  it('writes a header and one row for each set, oldest first', () => {
    const lines = toCsv(sets, false).trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines[1]).toBe('"Me, ""March""",2026-03-09,penis,14.3,12.0,9.4,9.8,13.6,9.8,,');
    expect(lines[2]).toBe('"June",2026-12-02,breasts,,,,,,,78.5,96.0');
  });

  it('uses semicolons and decimal commas where the language does', () => {
    const lines = toCsv(sets, true).trim().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(';'));
    expect(lines[2]).toBe('"June";2026-12-02;breasts;;;;;;;78,5;96,0');
  });

  it('does not let a name start a formula', () => {
    const csv = toCsv([{ ...sets[0], name: '=HYPERLINK("x")' }], false);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('gives just the header for nothing saved', () => {
    expect(toCsv([], false)).toBe(CSV_COLUMNS.join(',') + '\r\n');
  });
});
