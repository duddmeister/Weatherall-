import { describe, expect, it } from 'vitest';
import { logNormalPercentile } from '../lib/stats';
import { braSize, fromBraSize, resolveBust, UK_BANDS, UK_CUPS, VOLUME_SAMPLE } from './bust';

describe('bra sizes', () => {
  it('follows the standard chart: 75C in Europe is a 34C in the UK and US', () => {
    expect(braSize(75, 92)).toMatchObject({ eu: '75C', uk: '34C', us: '34C' });
    expect(braSize(80, 97)).toMatchObject({ eu: '80C', uk: '36C' });
  });

  it('names the larger cups differently in each system', () => {
    // 21 cm of difference: E in Europe, DD in the UK and US.
    expect(braSize(75, 96)).toMatchObject({ eu: '75E', uk: '34DD', us: '34DD' });
    // 23 cm: F in Europe, E in the UK, DDD in the US.
    expect(braSize(75, 98)).toMatchObject({ eu: '75F', uk: '34E', us: '34DDD' });
  });

  it('gives the same size as other countries write it', () => {
    // EU 75C: France adds 15 to the band, Italy calls a 75 band a 3, Australia a 12.
    expect(braSize(75, 92)).toMatchObject({ fr: '90C', it: '3C', au: '12C' });
    expect(braSize(85, 106)).toMatchObject({ eu: '85E', fr: '100E', it: '5E', au: '16DD' });
  });

  it('works the Japanese cup out from the difference itself, in 2.5 cm steps', () => {
    // 10 cm over the under-bust is an A, 15 cm a C, 20 cm an E; the cup is written first.
    expect(braSize(75, 85).jp).toBe('A75');
    expect(braSize(75, 90).jp).toBe('C75');
    expect(braSize(70, 90).jp).toBe('E70');
  });

  it('never runs off either end of the chart', () => {
    expect(braSize(50, 50).eu).toBe('60AA');
    expect(braSize(140, 200).eu).toBe('110O');
  });

  it('turns a size into measurements that give the same size back', () => {
    for (const band of UK_BANDS) {
      for (let cup = 0; cup < UK_CUPS.length; cup++) {
        const m = fromBraSize(band, cup);
        const back = braSize(m.under, m.bust);
        expect(back.band).toBe(band);
        expect(back.cup).toBe(cup);
      }
    }
  });
});

describe('reference figures', () => {
  it('uses a study’s own figures when it has them', () => {
    const r = resolveBust('coltman2022');
    expect(r.under.mean).toBe(76.9);
    expect(r.bust.mean).toBe(89.7);
    expect(r.under.note).toBeUndefined();
  });

  it('keeps the Army survey apart from the study that quotes it', () => {
    const r = resolveBust('awas2014');
    expect(r.under.mean).toBe(76.5);
    expect(r.bust.mean).toBe(90.7);
    expect(r.bust.note).toBeUndefined();
  });

  it('borrows the missing one and says so', () => {
    const r = resolveBust('ansur2012');
    expect(r.bust.mean).toBe(94.7);
    expect(r.under.mean).toBe(76.9);
    expect(r.under.note).toMatch(/Coltman 2022/);
  });

  it('falls back to the first study for an id it does not know', () => {
    expect(resolveBust('gone').study.id).toBe('coltman2022');
  });

  it('has measured volumes whose range fits the skewed curve drawn through them', () => {
    const v = VOLUME_SAMPLE.volume;
    // The smallest and largest of 97 women should sit in the tails, not beyond anything plausible.
    expect(logNormalPercentile(v.min, v.mean, v.sd)).toBeGreaterThan(0.1);
    expect(logNormalPercentile(v.min, v.mean, v.sd)).toBeLessThan(3);
    expect(logNormalPercentile(v.max, v.mean, v.sd)).toBeGreaterThan(97);
    expect(logNormalPercentile(v.max, v.mean, v.sd)).toBeLessThan(99.9);
  });
});
