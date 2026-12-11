// Checks a translation table against the text the app shows.
//
//   node scripts/i18n-check.mjs es
//
// A table must have every key and nothing else, keep each key's placeholders ({0}, {1}) and
// markup (<b>), and leave nothing empty. Exits with 1 and a list when it does not.

import { allKeys, table } from './i18n.mjs';

const marks = (s) => [...s.matchAll(/\{\d+\}|<\/?[a-z]+>/g)].map((m) => m[0]).sort().join(' ');

export function problems(lang) {
  const keys = allKeys();
  let have;
  try {
    have = table(lang);
  } catch (e) {
    return [`${lang}.json is not valid JSON: ${e.message}`];
  }
  const out = [];
  for (const k of keys) {
    const v = have[k];
    if (v === undefined) out.push(`missing: ${JSON.stringify(k)}`);
    else if (typeof v !== 'string' || !v.trim()) out.push(`empty: ${JSON.stringify(k)}`);
    else if (marks(k) !== marks(v)) out.push(`placeholders or tags differ: ${JSON.stringify(k)} -> ${JSON.stringify(v)}`);
  }
  const wanted = new Set(keys);
  for (const k of Object.keys(have)) if (!wanted.has(k)) out.push(`not a key the app uses: ${JSON.stringify(k)}`);
  return out;
}

if (process.argv[2]) {
  const found = problems(process.argv[2]);
  console.log(found.length ? found.slice(0, 60).join('\n') + `\n${found.length} problem(s)` : `${process.argv[2]}: all ${allKeys().length} keys present and well formed`);
  process.exit(found.length ? 1 : 0);
}
