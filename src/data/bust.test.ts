import { describe, expect, it } from 'vitest';
import { braSize, fromBraSize, resolveBust, UK_BANDS, UK_CUPS } from './bust';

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
    expect(r.under.mean).toBe(76.5);
    expect(r.bust.mean).toBe(90.7);
    expect(r.under.note).toBeUndefined();
  });

  it('borrows the missing one and says so', () => {
    const r = resolveBust('ansur2012');
    expect(r.bust.mean).toBe(94.7);
    expect(r.under.mean).toBe(76.5);
    expect(r.under.note).toMatch(/Coltman 2022/);
  });
});
