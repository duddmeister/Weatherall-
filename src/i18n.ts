import de from './i18n/de.json';
import es from './i18n/es.json';
import fr from './i18n/fr.json';
import pt from './i18n/pt.json';

/**
 * Languages. The English text in the source is the key: `t('Save')` or
 * t`Looks ${n} long` looks the sentence up in the table for the language in
 * use and falls back to the English itself. A placeholder is written `{0}`,
 * `{1}` in a table, so a translation can put them in a different order.
 *
 * The language is settled once, when the page loads, and stays put until the
 * page is loaded again: choosing another one saves the choice and reloads.
 * That lets constants that hold text (study descriptions, view names) be
 * translated where they are defined.
 */

export type Lang = 'en' | 'es' | 'fr' | 'de' | 'pt';

export const LANGS: { id: Lang; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
  { id: 'fr', name: 'Français' },
  { id: 'de', name: 'Deutsch' },
  { id: 'pt', name: 'Português' },
];

const KEY = 'calibre:lang';
const TABLES: Record<Exclude<Lang, 'en'>, Record<string, string>> = { es, fr, de, pt };
const known = (v: unknown): v is Lang => LANGS.some((l) => l.id === v);

function stored(): Lang | null {
  try {
    const v = localStorage.getItem(KEY);
    return known(v) ? v : null;
  } catch {
    return null;
  }
}

/** The first of the device's languages that the app has. */
function fromDevice(): Lang {
  const wanted = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
  for (const w of wanted) {
    const two = String(w).slice(0, 2).toLowerCase();
    if (known(two)) return two;
  }
  return 'en';
}

/** Whether the person picked the language, or it was taken from the device. */
export const chosen = stored() !== null;
export const lang: Lang = stored() ?? fromDevice();
const table: Record<string, string> | null = lang === 'en' ? null : TABLES[lang];

/** Decimal comma, in every language here but English. */
export const comma = lang !== 'en';

// A way to list every piece of text the page holds, for the translation tables: with
// ?i18n=collect in the address, each key that is looked up is noted on `window.__i18n`.
const seen: Set<string> | null =
  typeof location !== 'undefined' && location.search.includes('i18n=collect') ? new Set<string>() : null;
if (seen) (globalThis as unknown as { __i18n: Set<string> }).__i18n = seen;

/** Translate a sentence. Call it as t('…') or as a tag: t`… ${value} …`. */
export function t(strings: TemplateStringsArray | string, ...values: unknown[]): string {
  const key = typeof strings === 'string' ? strings : strings.reduce((out, s, i) => out + s + (i < values.length ? `{${i}}` : ''), '');
  const found = table?.[key] ?? key;
  return values.length ? found.replace(/\{(\d+)\}/g, (_, i: string) => String(values[Number(i)])) : found;
}

/** Use another language from now on, or `null` to follow the device again. Reloads the page. */
export function setLang(next: Lang | null): void {
  try {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage the choice cannot be kept, and reloading would change nothing.
    return;
  }
  location.reload();
}

const ATTRS = ['aria-label', 'placeholder', 'alt', 'title'];
const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Worth translating: it has words in it, and is not just a number, a size like "DD" or "25th". */
const wordy = (s: string) => /[a-zà-ÿ]{2}/.test(s) && !/^\d+(st|nd|rd|th|e|er)?\.?º?$/.test(s);

/**
 * Translate text that is already in the page: the markup of `index.html` and
 * of the cards, which is written in English. Each run of text is looked up as
 * it stands; an element marked `data-t` is looked up whole, markup included,
 * for sentences that have a bold phrase or a link in the middle.
 *
 * Call it on markup that has just been put in place, before anything is
 * written into it: what the app writes later is translated where it is made.
 */
export function translateDom(root: Element): void {
  if (!table && !seen) return;
  const lookup = (key: string): string | undefined => {
    seen?.add(key);
    return table?.[key];
  };

  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) {
    const found = lookup(norm(el.innerHTML));
    if (found !== undefined) el.innerHTML = found;
    el.removeAttribute('data-t');
    el.setAttribute('data-t-done', '');
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const node of texts) {
    if (node.parentElement?.closest('[data-t-done], [translate="no"], script, style, textarea')) continue;
    const key = norm(node.data);
    if (!wordy(key)) continue;
    const found = lookup(key);
    if (found === undefined) continue;
    // Keep the space the markup had either side of the words.
    node.data = (/^\s/.test(node.data) ? ' ' : '') + found + (/\s$/.test(node.data) ? ' ' : '');
  }

  for (const el of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
    for (const name of ATTRS) {
      const value = el.getAttribute(name);
      if (!value || !wordy(value)) continue;
      const found = lookup(norm(value));
      if (found !== undefined) el.setAttribute(name, found);
    }
  }
}
