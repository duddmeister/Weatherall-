import { describe, expect, it } from 'vitest';
import { comma, lang, t } from './i18n';
import { ordinal, percentileLabel } from './lib/stats';
import { len, num, raw, signedLen, vol } from './lib/units';

// The tests run in English, where a sentence is its own translation.
describe('t', () => {
  it('gives the English back when that is the language', () => {
    expect(lang).toBe('en');
    expect(t('Save')).toBe('Save');
  });

  it('fills the gaps of a tagged sentence', () => {
    const n = 3;
    expect(t`Step ${n} of ${4}`).toBe('Step 3 of 4');
    expect(t`${'Veale 2015'} average`).toBe('Veale 2015 average');
  });

  it('leaves braces in the values alone', () => {
    expect(t`Share “${'{1}'}”`).toBe('Share “{1}”');
  });
});

describe('numbers in English', () => {
  it('uses a decimal point', () => {
    expect(comma).toBe(false);
    expect(num(14, 'cm')).toBe('14.0');
    expect(len(14, 'in')).toBe('5.51 in');
    expect(signedLen(-0.9, 'cm')).toBe('−0.9 cm');
    expect(vol(100, 'in')).toBe('6.1 in³');
  });

  it('always gives a number field a decimal point', () => {
    expect(raw(14.25, 'cm')).toBe('14.3');
  });

  it('says percentiles the English way', () => {
    expect(ordinal(22)).toBe('22nd');
    expect(percentileLabel(0.2)).toBe('Below 1st');
    expect(percentileLabel(99.7)).toBe('Above 99th');
  });
});
