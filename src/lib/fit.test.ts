import { describe, expect, it } from 'vitest';
import { checkFit, condomFit, fitAdvice, sisterSizes } from './fit';

describe('condom fit', () => {
  it('puts an average girth in the regular range that standard condoms are made in', () => {
    const f = condomFit(11.9);
    expect(f.label).toBe('Regular');
    expect(f.low).toBeLessThanOrEqual(53);
    expect(f.high).toBeGreaterThanOrEqual(53);
  });

  it('moves through the named ranges as girth grows', () => {
    expect(condomFit(10.2).label).toBe('Snug fit');
    expect(condomFit(13.2).label).toBe('Large');
    expect(condomFit(15).label).toBe('Extra large');
  });

  it('always gives a range, low to high', () => {
    for (let g = 8; g <= 20; g += 0.5) expect(condomFit(g).high).toBeGreaterThan(condomFit(g).low);
  });
});

describe('sister sizes', () => {
  it('trades a band step for a cup step', () => {
    // 34C: cup index 3
    expect(sisterSizes({ band: 34, cup: 3 })).toEqual(['32D', '36B']);
  });

  it('drops any that fall off the chart', () => {
    expect(sisterSizes({ band: 28, cup: 0 })).toEqual([]);
    expect(sisterSizes({ band: 48, cup: 15 })).toEqual([]);
  });
});

describe('fit check', () => {
  const measured = { band: 34, cup: 4 }; // 34D

  it('agrees when the sizes match', () => {
    expect(checkFit(measured, measured)).toEqual({ band: 'right', cups: 'right' });
    expect(fitAdvice(measured, measured)).toMatch(/matches/);
  });

  it('spots the common mistake: band too big, cups too small', () => {
    // A 36B holds two cup volumes less than a 34D.
    expect(checkFit(measured, { band: 36, cup: 2 })).toEqual({ band: 'loose', cups: 'small' });
    expect(fitAdvice(measured, { band: 36, cup: 2 })).toMatch(/too loose.*too small.*Try a 34D/);
  });

  it('treats a sister size as the right cup on the wrong band', () => {
    expect(checkFit(measured, { band: 36, cup: 3 })).toEqual({ band: 'loose', cups: 'right' });
    expect(checkFit(measured, { band: 32, cup: 5 })).toEqual({ band: 'tight', cups: 'right' });
  });
});
