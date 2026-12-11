import { lang, t } from '../i18n';

/**
 * Standard normal CDF, Φ(z).
 * Graeme West's double-precision algorithm (Wilmott, 2005); absolute error < 1e-15.
 */
export function normalCdf(z: number): number {
  const a = Math.abs(z);
  let c: number;
  if (a > 37) {
    c = 0;
  } else {
    const e = Math.exp((-a * a) / 2);
    if (a < 7.07106781186547) {
      let n = 3.52624965998911e-2 * a + 0.700383064443688;
      n = n * a + 6.37396220353165;
      n = n * a + 33.912866078383;
      n = n * a + 112.079291497871;
      n = n * a + 221.213596169931;
      n = n * a + 220.206867912376;
      let d = 8.83883476483184e-2 * a + 1.75566716318264;
      d = d * a + 16.064177579207;
      d = d * a + 86.7807322029461;
      d = d * a + 296.564248779674;
      d = d * a + 637.333633378831;
      d = d * a + 793.826512519948;
      d = d * a + 440.413735824752;
      c = (e * n) / d;
    } else {
      let b = a + 0.65;
      b = a + 4 / b;
      b = a + 3 / b;
      b = a + 2 / b;
      b = a + 1 / b;
      c = e / b / 2.506628274631;
    }
  }
  return z > 0 ? 1 - c : c;
}

export function normalPdf(x: number, mean: number, sd: number): number {
  const z = (x - mean) / sd;
  return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
}

export function zScore(x: number, mean: number, sd: number): number {
  return (x - mean) / sd;
}

/** Share of a normal population below x, as 0–100. */
export function percentile(x: number, mean: number, sd: number): number {
  return normalCdf(zScore(x, mean, sd)) * 100;
}

/**
 * Share of a log-normal population below x, as 0–100, for a quantity that cannot be negative
 * and has a long tail of large values (volumes, weights). The curve is the one with the given
 * average and spread.
 */
export function logNormalPercentile(x: number, mean: number, sd: number): number {
  if (x <= 0) return 0;
  const s2 = Math.log(1 + (sd * sd) / (mean * mean));
  const mu = Math.log(mean) - s2 / 2;
  return normalCdf((Math.log(x) - mu) / Math.sqrt(s2)) * 100;
}

/**
 * Volume of a cylinder with the given length and circumference.
 * The usual approximation for this measurement: V = L · C² / 4π.
 */
export function cylinderVolume(length: number, girth: number): number {
  return (length * girth * girth) / (4 * Math.PI);
}

export function percentDiff(value: number, reference: number): number {
  return ((value - reference) / reference) * 100;
}

/** z for the two-sided central 90% of a normal distribution. */
export const Z90 = 1.6448536269514722;

/** 1 → "1st", 22 → "22nd", 73 → "73rd", 11 → "11th", or the same in the language in use. */
export function ordinal(n: number): string {
  if (lang === 'fr') return n === 1 ? '1er' : `${n}e`;
  if (lang === 'de') return `${n}.`;
  if (lang === 'es' || lang === 'pt') return `${n}.º`;
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** Percentile as people say it: whole numbers, never "0th" or "100th". */
export function percentileLabel(p: number): string {
  if (p < 1) return t`Below ${ordinal(1)}`;
  if (p > 99) return t`Above ${ordinal(99)}`;
  return ordinal(Math.round(p));
}
