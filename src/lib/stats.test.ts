import { describe, expect, it } from 'vitest';
import { cylinderVolume, lineup, logNormalPercentile, normalCdf, normalPdf, normalQuantile, ordinal, percentDiff, percentile, percentileLabel, smallerThan } from './stats';
import { len, signedLen, signedPct, toCm, vol } from './units';
import { resolveReference, STUDIES, supports } from '../data/studies';

describe('normalCdf', () => {
  it('matches reference values', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 12);
    expect(normalCdf(1)).toBeCloseTo(0.8413447460685429, 10);
    expect(normalCdf(1.96)).toBeCloseTo(0.9750021048517795, 10);
    expect(normalCdf(-2)).toBeCloseTo(0.022750131948179195, 10);
    expect(normalCdf(3)).toBeCloseTo(0.9986501019683699, 10);
    expect(normalCdf(-8)).toBeCloseTo(6.220960574271785e-16, 20);
  });

  it('is symmetric and monotonic', () => {
    for (let z = -6; z <= 6; z += 0.25) {
      expect(normalCdf(z) + normalCdf(-z)).toBeCloseTo(1, 12);
      expect(normalCdf(z + 0.25)).toBeGreaterThan(normalCdf(z));
    }
  });
});

describe('percentile', () => {
  it('puts the mean at the 50th', () => {
    expect(percentile(13.12, 13.12, 1.66)).toBeCloseTo(50, 10);
  });

  it('agrees with the Veale nomogram: 16 cm erect is about the 95th percentile', () => {
    expect(percentile(16, 13.12, 1.66)).toBeGreaterThan(94.5);
    expect(percentile(16, 13.12, 1.66)).toBeLessThan(96.5);
  });

  it('labels the extremes without claiming 0 or 100', () => {
    expect(percentileLabel(0.2)).toBe('Below 1st');
    expect(percentileLabel(99.7)).toBe('Above 99th');
    expect(percentileLabel(72.4)).toBe('72nd');
  });
});

describe('ordinal', () => {
  it('handles the teens', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 50].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '50th',
    ]);
  });
});

describe('volume', () => {
  it('is L·C²/4π', () => {
    // radius 2 cm → circumference 4π; length 10 → π·4·10
    expect(cylinderVolume(10, 4 * Math.PI)).toBeCloseTo(40 * Math.PI, 10);
  });

  it('scales with the square of girth', () => {
    expect(cylinderVolume(10, 12) / cylinderVolume(10, 6)).toBeCloseTo(4, 12);
  });
});

describe('formatting', () => {
  it('converts and signs', () => {
    expect(len(12.7, 'in')).toBe('5.00 in');
    expect(toCm(5, 'in')).toBeCloseTo(12.7, 12);
    expect(signedLen(-0.88, 'cm')).toBe('−0.9 cm');
    expect(signedLen(0.01, 'cm')).toBe('±0.0 cm');
    expect(signedPct(percentDiff(14, 13.12))).toBe('+6.7%');
    expect(vol(163.87064, 'in')).toBe('10.0 in³');
  });
});

describe('logNormalPercentile', () => {
  it('puts the median below the average, as a skewed curve should', () => {
    // Average 365, spread 168: the middle of the curve is about 332.
    expect(logNormalPercentile(331.6, 365.2, 167.7)).toBeCloseTo(50, 0);
    expect(logNormalPercentile(365.2, 365.2, 167.7)).toBeGreaterThan(55);
  });

  it('rises with the value and never leaves 0–100', () => {
    let last = -1;
    for (const x of [0, 1, 50, 200, 365, 600, 1200, 5000]) {
      const p = logNormalPercentile(x, 365.2, 167.7);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(100);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
    expect(logNormalPercentile(-5, 365.2, 167.7)).toBe(0);
  });
});

describe('reference data', () => {
  it('has a positive pdf and plausible figures everywhere', () => {
    for (const s of STUDIES) {
      for (const f of ['erect', 'flaccid', 'stretched'] as const) {
        const st = s.states[f];
        if (!st) continue;
        expect(st.length.mean).toBeGreaterThan(5);
        expect(st.length.mean).toBeLessThan(16);
        if (st.girth) {
          expect(st.girth.mean).toBeGreaterThan(7);
          expect(st.girth.mean).toBeLessThan(13);
        }
      }
    }
    expect(normalPdf(13.12, 13.12, 1.66)).toBeGreaterThan(0);
  });

  it('fills gaps from Veale 2015 and says so', () => {
    const b = resolveReference('belladelli2023', 'erect');
    expect(b.length.mean).toBe(13.93);
    expect(b.length.sdBorrowed).toBe(true);
    expect(b.length.sd).toBe(1.66);
    expect(b.girth.mean).toBe(11.66);
    expect(b.girth.note).toMatch(/Veale/);

    const v = resolveReference('veale2015', 'stretched');
    expect(v.girth.mean).toBe(9.31);
    expect(v.girth.note).toMatch(/flaccid/);
    expect(v.length.sdBorrowed).toBe(false);
  });

  it('falls back to Veale when a study lacks the state', () => {
    const herbenick = STUDIES.find((s) => s.id === 'herbenick2014')!;
    expect(supports(herbenick, 'flaccid')).toBe(false);
    expect(resolveReference('herbenick2014', 'flaccid').study.id).toBe('veale2015');
  });
});

describe('a line-up of a hundred', () => {
  it('finds the z for a share of the curve, the inverse of the curve itself', () => {
    expect(normalQuantile(0.5)).toBeCloseTo(0, 12);
    expect(normalQuantile(0.975)).toBeCloseTo(1.959963984540054, 10);
    expect(normalQuantile(0.05)).toBeCloseTo(-1.6448536269514722, 10);
    for (const p of [0.001, 0.005, 0.02, 0.2, 0.37, 0.63, 0.9, 0.995, 0.9999]) {
      expect(normalCdf(normalQuantile(p))).toBeCloseTo(p, 12);
    }
    expect(normalQuantile(0)).toBe(-Infinity);
    expect(normalQuantile(1)).toBe(Infinity);
  });

  it('stands a hundred in order, evenly through the curve and balanced about the average', () => {
    const row = lineup(13.12, 1.66);
    expect(row).toHaveLength(100);
    for (let i = 1; i < 100; i++) expect(row[i]).toBeGreaterThan(row[i - 1]);
    // The two in the middle straddle the average, and the row is the same from either end.
    expect((row[49] + row[50]) / 2).toBeCloseTo(13.12, 9);
    for (let i = 0; i < 50; i++) expect(row[i] + row[99 - i]).toBeCloseTo(2 * 13.12, 9);
    // Each stands in the middle of their hundredth.
    expect(percentile(row[0], 13.12, 1.66)).toBeCloseTo(0.5, 9);
    expect(percentile(row[62], 13.12, 1.66)).toBeCloseTo(62.5, 9);
  });

  it('puts a value where the percentile says it belongs', () => {
    const row = lineup(13.12, 1.66);
    // Exactly average: fifty are smaller.
    expect(smallerThan(row, 13.12)).toBe(50);
    for (const value of [9, 11.3, 12.7, 13.5, 14, 15.9, 18]) {
      const p = percentile(value, 13.12, 1.66);
      expect(smallerThan(row, value)).toBe(Math.round(p));
    }
    // Beyond either end it stands at that end.
    expect(smallerThan(row, 2)).toBe(0);
    expect(smallerThan(row, 30)).toBe(100);
  });

  it('never gives anyone a size below nothing', () => {
    expect(Math.min(...lineup(1, 2))).toBe(0);
  });
});
