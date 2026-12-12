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
