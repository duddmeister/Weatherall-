import { comma } from '../i18n';

export type Unit = 'cm' | 'in';

/** Numbers for reading take the decimal mark of the language in use. */
const local = (s: string): string => (comma ? s.replace('.', ',') : s);

export const CM_PER_IN = 2.54;
const CM3_PER_IN3 = CM_PER_IN ** 3;

export function fromCm(cm: number, unit: Unit): number {
  return unit === 'cm' ? cm : cm / CM_PER_IN;
}

export function toCm(value: number, unit: Unit): number {
  return unit === 'cm' ? value : value * CM_PER_IN;
}

export function decimals(unit: Unit): number {
  return unit === 'cm' ? 1 : 2;
}

/** "14.0" or "5.51" — the number only, for reading. */
export function num(cm: number, unit: Unit): string {
  return local(raw(cm, unit));
}

/** The same with a decimal point whatever the language: what a number field takes as its value. */
export function raw(cm: number, unit: Unit): string {
  return fromCm(cm, unit).toFixed(decimals(unit));
}

/** Any number to a fixed number of places, for reading. */
export function fixed(v: number, digits: number): string {
  return local(v.toFixed(digits));
}

/** "14.0 cm" or "5.51 in". */
export function len(cm: number, unit: Unit): string {
  return `${num(cm, unit)} ${unit}`;
}

/** "+0.9 cm" / "−0.35 in", with a real minus sign. */
export function signedLen(cm: number, unit: Unit): string {
  return `${sign(fromCm(cm, unit), decimals(unit))} ${unit}`;
}

export function vol(cm3: number, unit: Unit): string {
  return unit === 'cm' ? `${Math.round(cm3)} cm³` : `${fixed(cm3 / CM3_PER_IN3, 1)} in³`;
}

export function signedVol(cm3: number, unit: Unit): string {
  return unit === 'cm'
    ? `${sign(cm3, 0)} cm³`
    : `${sign(cm3 / CM3_PER_IN3, 1)} in³`;
}

export function signedPct(pct: number): string {
  return `${sign(pct, Math.abs(pct) < 10 ? 1 : 0)}%`;
}

function sign(v: number, digits: number): string {
  const s = Math.abs(v).toFixed(digits);
  if (Number(s) === 0) return `±${local(s)}`;
  return `${v < 0 ? '−' : '+'}${local(s)}`;
}
