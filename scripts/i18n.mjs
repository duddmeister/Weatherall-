// Finds every piece of text the app can show, so the translation tables can be checked against it.
//
//   node scripts/i18n.mjs            lists the keys as JSON
//   node scripts/i18n.mjs missing    lists, per language, the keys with no translation
//
// Text reaches the page two ways. Sentences made in code go through t('…') or t`…`, and are
// found here by reading the source. Text written straight into markup is found by running the
// app (see scripts/i18n-dom.mjs), which writes src/i18n/dom-keys.json.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
  });
}

/** Read past a `${ … }` that starts at `i` (just after the brace); returns the index after its closing brace. */
function skipExpression(src, i) {
  let depth = 1;
  while (i < src.length && depth > 0) {
    const c = src[i];
    if (c === "'" || c === '"') {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1;
    } else if (c === '`') {
      i = skipTemplate(src, i + 1) - 1;
    } else if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  return i;
}

/** Read past a template literal whose opening backtick is before `i`; returns the index after the closing one. */
function skipTemplate(src, i) {
  while (i < src.length && src[i] !== '`') {
    if (src[i] === '\\') i += 2;
    else if (src[i] === '$' && src[i + 1] === '{') i = skipExpression(src, i + 2);
    else i++;
  }
  return i + 1;
}

/** The keys of every t('…') and t`…` in a piece of source. */
export function keysIn(src) {
  const keys = [];
  const start = /(?<![\w$.])t(`|\(\s*(['"]))/g;
  let m;
  while ((m = start.exec(src))) {
    if (m[1] === '`') {
      let i = m.index + 2;
      let raw = '';
      let n = 0;
      while (i < src.length && src[i] !== '`') {
        if (src[i] === '\\') {
          raw += src.slice(i, i + 2);
          i += 2;
        } else if (src[i] === '$' && src[i + 1] === '{') {
          i = skipExpression(src, i + 2);
          raw += `{${n++}}`;
        } else raw += src[i++];
      }
      keys.push(new Function('return `' + raw + '`')());
    } else {
      const quote = m[2];
      let i = m.index + m[0].length;
      let raw = '';
      while (i < src.length && src[i] !== quote) {
        raw += src[i] === '\\' ? src.slice(i, i + 2) : src[i];
        i += src[i] === '\\' ? 2 : 1;
      }
      // Only a plain literal: t('a' + b) or t(cond ? 'a' : 'b') is a mistake this would hide.
      const after = src.slice(i + 1).match(/^\s*(.)/)?.[1];
      if (after === ')' || after === ',') keys.push(new Function(`return ${quote}${raw}${quote}`)());
    }
  }
  return keys;
}

export function sourceKeys() {
  const out = new Set();
  for (const f of files(join(root, 'src'))) {
    if (f.endsWith(join('src', 'i18n.ts'))) continue;
    for (const k of keysIn(readFileSync(f, 'utf8'))) out.add(k);
  }
  return out;
}

export const domKeys = () => new Set(JSON.parse(readFileSync(join(root, 'src/i18n/dom-keys.json'), 'utf8')));

export const allKeys = () => [...new Set([...sourceKeys(), ...domKeys()])].sort();

export const table = (lang) => JSON.parse(readFileSync(join(root, `src/i18n/${lang}.json`), 'utf8'));

export const LANGS = ['es', 'fr', 'de', 'pt'];

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const keys = allKeys();
  if (process.argv[2] === 'missing') {
    for (const lang of LANGS) {
      const have = table(lang);
      const gone = keys.filter((k) => !(k in have));
      console.log(`${lang}: ${gone.length} missing of ${keys.length}`);
      for (const k of gone.slice(0, 40)) console.log('  ' + JSON.stringify(k));
    }
  } else console.log(JSON.stringify(keys, null, 1));
}
