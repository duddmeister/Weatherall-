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

/**
 * The z below which a share `p` (0 to 1) of a normal population falls: the inverse of normalCdf.
 * Acklam's rational approximation, then one step of Halley's method against the exact curve,
 * which brings it to about fifteen digits.
 */
export function normalQuantile(p: number): number {
  if (!(p > 0)) return -Infinity;
  if (!(p < 1)) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const tail = (q: number) =>
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  const edge = 0.02425;
  let x: number;
  if (p < edge) x = tail(Math.sqrt(-2 * Math.log(p)));
  else if (p > 1 - edge) x = -tail(Math.sqrt(-2 * Math.log(1 - p)));
  else {
    const q = p - 0.5;
    const r = q * q;
    x =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const u = (normalCdf(x) - p) * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

/**
 * A hundred people standing in order of size, smallest first: the middle of each hundredth of
 * a normal population with this average and spread. They are drawn from the curve, not measured.
 */
export function lineup(mean: number, sd: number): number[] {
  return Array.from({ length: 100 }, (_, i) => Math.max(0, mean + sd * normalQuantile((i + 0.5) / 100)));
}

/** How many of a line-up are smaller than `value`: where in the row it would stand. */
export function smallerThan(row: number[], value: number): number {
  let count = 0;
  while (count < row.length && row[count] < value) count++;
  return count;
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
