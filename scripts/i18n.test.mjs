import { describe, expect, it } from 'vitest';
import { problems } from './i18n-check.mjs';
import { allKeys, keysIn, LANGS } from './i18n.mjs';

describe('finding the text in the source', () => {
  it('reads a plain call and a tagged template', () => {
    expect(keysIn("x = t('Save');")).toEqual(['Save']);
    expect(keysIn('x = t`looks ${len(a, u)}`;')).toEqual(['looks {0}']);
  });

  it('numbers the placeholders in order, however involved each expression is', () => {
    const src = 't`${a.b(c, { d: 1 })} from ${`x${y}`} to ${z ? "}" : 2} ${unit}`';
    expect(keysIn(src)).toEqual(['{0} from {1} to {2} {3}']);
  });

  it('keeps quotes and escapes as the app would show them', () => {
    expect(keysIn("t('Veale 2015\\'s is used.')")).toEqual(["Veale 2015's is used."]);
    expect(keysIn('t("the model\'s estimate")')).toEqual(["the model's estimate"]);
  });

  it('is not fooled by other things ending in t', () => {
    expect(keysIn("const x = input('a'); el.t('b'); format`c`; at('d');")).toEqual([]);
  });

  it('ignores a call whose text is not one plain literal, which could not be looked up', () => {
    expect(keysIn("t('a' + b)")).toEqual([]);
  });
});

describe('the translation tables', () => {
  it('has text to translate', () => {
    expect(allKeys().length).toBeGreaterThan(400);
  });

  for (const lang of LANGS) {
    it(`${lang}: has every piece of text, with its placeholders and markup intact`, () => {
      expect(problems(lang)).toEqual([]);
    });
  }
});
