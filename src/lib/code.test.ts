import { describe, expect, it } from 'vitest';
import { CodeError, decode, encodeAll, encodeSet } from './code';
import { defaults, type Saved } from '../state';

const mine: Saved = {
  id: 'abc',
  name: 'Me, März',
  at: 1_765_000_000_000,
  mode: 'penis',
  penis: {
    sizes: { erect: { length: 14.25, girth: 12.1 }, flaccid: { length: 9.4, girth: 9.8 }, stretched: { length: 13.6, girth: 9.8 } },
    cut: false,
    shape: { curve: 12, side: -4, taper: 0.3 },
  },
};
const hers: Saved = { id: 'def', name: 'June', at: 1_765_000_500_000, mode: 'bust', bust: { size: { under: 78.5, bust: 96 }, form: { skew: 0.08, spread: -0.4, sag: 0.5 } } };

describe('share codes', () => {
  it('carries a set of measurements there and back', () => {
    const d = decode(encodeSet(mine));
    expect(d.kind).toBe('set');
    if (d.kind !== 'set') return;
    expect(d.saved.name).toBe('Me, März');
    expect(d.saved.at).toBe(1_765_000_000_000);
    expect(d.saved.penis).toEqual(mine.penis);
    // It is a new entry on the phone that receives it.
    expect(d.saved.id).not.toBe('abc');
  });

  it('does the same for the other mode', () => {
    const d = decode(encodeSet(hers));
    expect(d.kind === 'set' && d.saved.bust).toEqual(hers.bust);
  });

  it('stays short enough for a QR code', () => {
    expect(encodeSet(mine).length).toBeLessThan(260);
    expect(encodeSet(hers).length).toBeLessThan(180);
  });

  it('survives being wrapped onto several lines, as chat apps do', () => {
    const code = encodeSet(hers);
    const wrapped = `  ${code.slice(0, 40)}\n${code.slice(40, 90)} \n${code.slice(90)}\n`;
    expect(decode(wrapped).kind).toBe('set');
  });

  it('refuses a code that was cut short or changed', () => {
    const code = encodeSet(mine);
    expect(() => decode(code.slice(0, -9))).toThrow(CodeError);
    const i = 30;
    const swapped = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
    expect(() => decode(swapped)).toThrow(/incomplete or has been changed/);
  });

  it('refuses things that are not codes', () => {
    expect(() => decode('hello')).toThrow(/not a Calibre code/);
    expect(() => decode('')).toThrow(CodeError);
  });

  it('keeps numbers within what the sliders allow, whatever the code says', () => {
    const wild = structuredClone(mine);
    wild.penis!.sizes.erect = { length: 900, girth: -3 };
    wild.penis!.shape.curve = 500;
    const d = decode(encodeSet(wild));
    if (d.kind !== 'set') throw new Error('expected a set');
    expect(d.saved.penis!.sizes.erect.length).toBeLessThan(36);
    expect(d.saved.penis!.sizes.erect.girth).toBeGreaterThan(0);
    expect(d.saved.penis!.shape.curve).toBe(40);
  });
});

describe('backup codes', () => {
  it('carries the whole app, except the PIN', () => {
    const s = defaults();
    s.unit = 'in';
    s.penis.sizes.erect = { length: 15.5, girth: 12.5 };
    s.bust.whatIf = 300;
    s.saved = [mine, hers];
    s.lock = { salt: 'x', hash: 'y' };
    const d = decode(encodeAll(s));
    expect(d.kind).toBe('all');
    if (d.kind !== 'all') return;
    expect(d.state.unit).toBe('in');
    expect(d.state.penis.sizes.erect).toEqual({ length: 15.5, girth: 12.5 });
    expect(d.state.bust.whatIf).toBe(300);
    expect(d.state.saved.map((e) => e.name)).toEqual(['Me, März', 'June']);
    expect(d.state.lock).toBeNull();
  });
});
