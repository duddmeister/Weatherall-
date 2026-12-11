import { parseState, readSaved, type AppState, type Saved } from '../state';
import { t } from '../i18n';

/**
 * Codes that carry measurements from one phone to another with nothing in
 * between: a line of text that can be copied, sent or shown as a QR code.
 * One kind holds a single saved set, the other the whole app.
 *
 * A code is `CALIBRE1.<payload>.<check>`: the payload is JSON in URL-safe
 * base64, and the check is a short hash of it, so a code that was cut short
 * or mistyped is refused and not half-read. Reading one goes through the same
 * field-by-field checks as the app's own storage, so nothing in a code can
 * put the app in a state it could not reach by hand.
 */

const PREFIX = 'CALIBRE1';

export type Decoded = { kind: 'set'; saved: Saved } | { kind: 'all'; state: AppState };

/** A message fit to show to the person who pasted the code. */
export class CodeError extends Error {}

const toBase64Url = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (b64: string): string => {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

/** FNV-1a, as six characters: enough to catch a slip, not meant to stop anyone on purpose. */
function check(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36).padStart(7, '0').slice(-6);
}

const wrap = (payload: unknown): string => {
  const body = toBase64Url(JSON.stringify(payload));
  return `${PREFIX}.${body}.${check(body)}`;
};

const round = (v: number) => Math.round(v * 100) / 100;

/** One saved set, small enough to show as a QR code. */
export function encodeSet(e: Saved): string {
  if (e.mode === 'penis' && e.penis) {
    const { sizes: z, shape: h } = e.penis;
    return wrap({
      k: 's',
      m: 'p',
      n: e.name,
      t: Math.round(e.at / 1000),
      s: [z.erect.length, z.erect.girth, z.flaccid.length, z.flaccid.girth, z.stretched.length, z.stretched.girth].map(round),
      c: e.penis.cut ? 1 : 0,
      h: [h.curve, h.side, h.taper].map(round),
    });
  }
  const b = e.bust!;
  return wrap({ k: 's', m: 'b', n: e.name, t: Math.round(e.at / 1000), s: [b.size.under, b.size.bust].map(round), f: [b.form.skew, b.form.spread, b.form.sag ?? 0].map(round) });
}

/** Everything in the app except the PIN, which stays with the phone it was set on. */
export function encodeAll(state: AppState): string {
  return wrap({ k: 'a', s: { ...state, lock: null, trueSize: false } });
}

const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Read a code back. Throws a `CodeError` that says what is wrong with it. */
export function decode(text: string): Decoded {
  const parts = text.replace(/\s+/g, '').split('.');
  if (parts[0] !== PREFIX) throw new CodeError(t('That is not a Calibre code. They start with CALIBRE1.'));
  if (parts.length !== 3 || !parts[1] || check(parts[1]) !== parts[2]) {
    throw new CodeError(t('The code is incomplete or has been changed. Copy all of it and try again.'));
  }
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(fromBase64Url(parts[1])) as Record<string, unknown>;
  } catch {
    throw new CodeError(t('The code could not be read. Copy all of it and try again.'));
  }

  if (o.k === 'a') {
    const state = parseState(o.s);
    state.lock = null;
    return { kind: 'all', state };
  }
  if (o.k === 's') {
    const s = Array.isArray(o.s) ? (o.s as number[]) : [];
    const at = typeof o.t === 'number' ? o.t * 1000 : Date.now();
    const base = { id: newId(), name: typeof o.n === 'string' ? o.n : t('Shared'), at };
    const pair = (i: number) => ({ length: s[i], girth: s[i + 1] });
    const h = Array.isArray(o.h) ? (o.h as number[]) : [];
    const f = Array.isArray(o.f) ? (o.f as number[]) : [];
    const saved = readSaved(
      o.m === 'p'
        ? { ...base, mode: 'penis', penis: { sizes: { erect: pair(0), flaccid: pair(2), stretched: pair(4) }, cut: o.c !== 0, shape: { curve: h[0], side: h[1], taper: h[2] } } }
        : o.m === 'b'
          ? { ...base, mode: 'bust', bust: { size: { under: s[0], bust: s[1] }, form: { skew: f[0], spread: f[1], sag: f[2] } } }
          : null,
    );
    // A set whose numbers were missing comes back as the examples: refuse it instead.
    if (saved && s.length >= 2 && s.every((v) => typeof v === 'number' && Number.isFinite(v))) return { kind: 'set', saved };
  }
  throw new CodeError(t('The code does not hold anything this version of the app understands.'));
}
