import { describe, expect, it } from 'vitest';
import { checkFit, condomFit, fitAdvice, growth, insideFit, sisterSizes, widthFit } from './fit';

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

describe('inside view', () => {
  it('finds the average erect penis longer than the average vagina is deep at rest', () => {
    const f = insideFit(13.12);
    expect(f.spare).toBeCloseTo(3.32, 2);
    expect(f.short).toBe(0);
    expect(f.coversDepth).toBeGreaterThan(95);
    expect(f.coversCervix).toBeGreaterThan(99.9);
  });

  it('sits at the middle when the length equals an average', () => {
    expect(insideFit(9.8).coversDepth).toBeCloseTo(50, 6);
    expect(insideFit(9.8).spare).toBe(0);
    expect(insideFit(9.8).short).toBe(0);
    expect(insideFit(6.3).coversCervix).toBeCloseTo(50, 6);
  });

  it('says how far short a shorter one stops, and still reaches the cervix for most', () => {
    const f = insideFit(8);
    expect(f.short).toBeCloseTo(1.8, 6);
    expect(f.spare).toBe(0);
    expect(f.coversDepth).toBeGreaterThan(10);
    expect(f.coversDepth).toBeLessThan(25);
    expect(f.coversCervix).toBeGreaterThan(95);
  });

  it('never goes down as the length goes up', () => {
    let last = -1;
    for (let l = 3; l <= 30; l += 0.5) {
      const p = insideFit(l).coversDepth;
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
  });
});

describe('width against the measured ranges', () => {
  it('turns a girth into a width: a circle of that circumference', () => {
    expect(widthFit(12).across).toBeCloseTo(12 / Math.PI, 9);
  });

  it('places it against the vagina at rest and filled', () => {
    expect(widthFit(7).where).toBe('under'); // 2.2 cm across
    expect(widthFit(9.5).where).toBe('rest'); // 3.0 cm
    expect(widthFit(12).where).toBe('between'); // 3.8 cm
    expect(widthFit(16.5).where).toBe('filled'); // 5.3 cm
    expect(widthFit(22).where).toBe('over'); // 7.0 cm
  });
});

describe('grower or shower', () => {
  it('calls a gain of 4 cm or more a grower', () => {
    expect(growth(9.2, 13.1).grower).toBe(false);
    expect(growth(8, 13.5).grower).toBe(true);
    expect(growth(9, 13).grower).toBe(true);
    expect(growth(9.04, 13).gain).toBeCloseTo(3.96, 9);
    // 3.96 is shown as 4.0, so it counts as 4.0.
    expect(growth(9.04, 13).grower).toBe(true);
    expect(growth(9.06, 13).grower).toBe(false);
  });
});
