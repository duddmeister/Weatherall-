import { describe, expect, it } from 'vitest';
import { wrap } from './summary';

// Every character as wide as every other, so widths can be counted.
const measure = (s: string) => s.length;

describe('wrapping text for the summary page', () => {
  it('leaves a short line alone', () => {
    expect(wrap(measure, 'short', 20)).toEqual(['short']);
  });

  it('breaks between words, never inside one', () => {
    expect(wrap(measure, 'the quick brown fox jumps', 10)).toEqual(['the quick', 'brown fox', 'jumps']);
  });

  it('gives a word that is too long a line to itself', () => {
    expect(wrap(measure, 'a supercalifragilistic word', 8)).toEqual(['a', 'supercalifragilistic', 'word']);
  });

  it('gives nothing for nothing', () => {
    expect(wrap(measure, '   ', 10)).toEqual([]);
  });
});
