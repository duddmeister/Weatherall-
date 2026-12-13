import { describe, expect, it } from 'vitest';
import { defaults, parseState, readSaved } from './state';

describe('how far the foreskin is drawn back', () => {
  it('starts out covering the head', () => {
    expect(defaults().penis.fore).toBe(0);
    expect(parseState({}).penis.fore).toBe(0);
    expect(parseState(null).penis.fore).toBe(0);
  });

  it('is kept when it is a sensible number', () => {
    expect(parseState({ penis: { fore: 0.35 } }).penis.fore).toBe(0.35);
    expect(parseState({ penis: { fore: 1 } }).penis.fore).toBe(1);
  });

  it('is held between covering and right back', () => {
    expect(parseState({ penis: { fore: 7 } }).penis.fore).toBe(1);
    expect(parseState({ penis: { fore: -2 } }).penis.fore).toBe(0);
  });

  it('is left alone by anything that is not a number', () => {
    for (const fore of ['0.5', null, NaN, Infinity, {}, true]) {
      expect(parseState({ penis: { fore } }).penis.fore).toBe(0);
    }
  });

  it('does not disturb what was stored before it existed', () => {
    const old = { mode: 'penis', penis: { cut: false, firmness: 'flaccid', sizes: { flaccid: { length: 8, girth: 9 } } } };
    const s = parseState(old);
    expect(s.penis.cut).toBe(false);
    expect(s.penis.firmness).toBe('flaccid');
    expect(s.penis.sizes.flaccid).toEqual({ length: 8, girth: 9 });
    expect(s.penis.fore).toBe(0);
  });

  it('is not part of a saved set, so old sets and share codes read as before', () => {
    const set = readSaved({ id: 'a', name: 'Mine', at: 1, mode: 'penis', penis: { sizes: {}, cut: false, shape: {} } });
    expect(set?.penis).toBeDefined();
    expect(Object.keys(set!.penis!).sort()).toEqual(['cut', 'shape', 'sizes']);
  });
});

describe('whether each model is circumcised', () => {
  it('starts the comparison off the same as the person’s own, as it was when one setting covered both', () => {
    expect(parseState({ penis: { cut: false } }).penis.refCut).toBe(false);
    expect(parseState({ penis: { cut: true } }).penis.refCut).toBe(true);
    expect(parseState({}).penis.refCut).toBe(true);
  });

  it('lets the two differ once they have been set apart', () => {
    const s = parseState({ penis: { cut: false, refCut: true } }).penis;
    expect(s.cut).toBe(false);
    expect(s.refCut).toBe(true);
  });
});

describe('further comparisons', () => {
  const study = (id: string) => ({ id, kind: 'study', study: 'herbenick2014', sizes: {}, label: null, cut: false });

  it('are none to begin with', () => {
    expect(defaults().penis.extras).toEqual([]);
    expect(defaults().bust.extras).toEqual([]);
    expect(parseState({ penis: { extras: 'nonsense' } }).penis.extras).toEqual([]);
  });

  it('are kept, each with its own circumcision', () => {
    const [a, b] = parseState({ penis: { extras: [study('a'), { ...study('b'), cut: true }] } }).penis.extras;
    expect(a).toMatchObject({ id: 'a', kind: 'study', study: 'herbenick2014', cut: false });
    expect(b.cut).toBe(true);
  });

  it('stop at five, which with the main one makes six', () => {
    const many = Array.from({ length: 9 }, (_, i) => study(`e${i}`));
    expect(parseState({ penis: { extras: many } }).penis.extras).toHaveLength(5);
  });

  it('drop what is not a comparison and mend what is half of one', () => {
    const extras = parseState({
      penis: { extras: [null, 7, { id: 'x' }, { id: 'y', kind: 'custom', study: 'no-such-study', sizes: { erect: { length: 999, girth: 1 } }, label: 'A'.repeat(60) }] },
    }).penis.extras;
    expect(extras).toHaveLength(1);
    expect(extras[0].study).toBe(defaults().penis.study);
    // A size out of range is brought back inside it, and a name is cut to length.
    expect(extras[0].sizes.erect.length).toBeLessThan(40);
    expect(extras[0].sizes.erect.girth).toBeGreaterThan(5);
    expect(extras[0].label).toHaveLength(24);
    expect(extras[0].sizes.flaccid.length).toBeGreaterThan(0);
  });

  it('work the same way for breasts', () => {
    const extras = parseState({
      bust: { extras: [{ id: 'a', kind: 'custom', study: 'nope', size: { under: 20, bust: 900 }, label: null }, { kind: 'study' }] },
    }).bust.extras;
    expect(extras).toHaveLength(1);
    expect(extras[0].size.under).toBe(55);
    expect(extras[0].size.bust).toBe(170);
    expect(extras[0].study).toBe(defaults().bust.study);
  });
});
