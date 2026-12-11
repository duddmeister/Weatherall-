import { UK_BANDS, UK_CUPS } from '../data/bust';
import { CANAL } from '../data/vagina';
import { t } from '../i18n';
import { percentile } from './stats';

/**
 * Rules of thumb that turn measurements into something to shop with.
 * They are guidance, not standards: brands cut differently.
 */

export interface CondomFit {
  /** The name packs use for this range. */
  label: string;
  /** Nominal width to look for, in mm: the condom's width laid flat, as printed on the pack. */
  low: number;
  high: number;
}

/**
 * A condom should be a little smaller round than the erect penis, so it
 * grips without squeezing: its circumference about 85 to 90% of the girth.
 * Nominal width is half its circumference, hence girth ÷ 2.35 to ÷ 2.2.
 */
export function condomFit(erectGirthCm: number): CondomFit {
  const low = Math.round((erectGirthCm * 10) / 2.35);
  const high = Math.round((erectGirthCm * 10) / 2.2);
  const mid = (low + high) / 2;
  const label = mid < 49.5 ? t('Snug fit') : mid < 55.5 ? t('Regular') : mid < 60.5 ? t('Large') : t('Extra large');
  return { label, low, high };
}

export interface Bra {
  band: number;
  cup: number;
}

const name = (b: Bra) => `${b.band}${UK_CUPS[b.cup]}`;
const onChart = (b: Bra) => UK_BANDS.includes(b.band) && b.cup >= 0 && b.cup < UK_CUPS.length;

/**
 * Sizes that hold the same cup volume on a different band: one band down
 * takes one cup letter up, and the other way round.
 */
export function sisterSizes(size: Bra): string[] {
  return [
    { band: size.band - 2, cup: size.cup + 1 },
    { band: size.band + 2, cup: size.cup - 1 },
  ]
    .filter(onChart)
    .map(name);
}

export interface FitCheck {
  band: 'right' | 'loose' | 'tight';
  cups: 'right' | 'small' | 'big';
}

/**
 * How the size someone wears compares with the size their measurements point to.
 * Cup letters only mean something with their band, so cups are compared by
 * volume: a 36C cup is one step bigger than a 34C cup.
 */
export function checkFit(measured: Bra, worn: Bra): FitCheck {
  const volume = (b: Bra) => b.cup + b.band / 2;
  const dv = volume(worn) - volume(measured);
  return {
    band: worn.band > measured.band ? 'loose' : worn.band < measured.band ? 'tight' : 'right',
    cups: dv <= -1 ? 'small' : dv >= 1 ? 'big' : 'right',
  };
}

/** The check in plain words. */
export function fitAdvice(measured: Bra, worn: Bra): string {
  const c = checkFit(measured, worn);
  const w = name(worn);
  const m = name(measured);
  // Each case is a whole sentence, so that it can be put into another language as one.
  switch (`${c.band}-${c.cups}`) {
    case 'loose-small':
      return t`Against your measurements, in the ${w} you wear the band is probably too loose, which lets it ride up at the back and leaves the straps doing the work, and the cups are probably too small. Try a ${m}.`;
    case 'loose-big':
      return t`Against your measurements, in the ${w} you wear the band is probably too loose, which lets it ride up at the back and leaves the straps doing the work, and the cups are probably too big. Try a ${m}.`;
    case 'loose-right':
      return t`Against your measurements, in the ${w} you wear the band is probably too loose, which lets it ride up at the back and leaves the straps doing the work. Try a ${m}.`;
    case 'tight-small':
      return t`Against your measurements, in the ${w} you wear the band is probably too tight, and the cups are probably too small. Try a ${m}.`;
    case 'tight-big':
      return t`Against your measurements, in the ${w} you wear the band is probably too tight, and the cups are probably too big. Try a ${m}.`;
    case 'tight-right':
      return t`Against your measurements, in the ${w} you wear the band is probably too tight. Try a ${m}.`;
    case 'right-small':
      return t`Against your measurements, in the ${w} you wear the cups are probably too small. Try a ${m}.`;
    case 'right-big':
      return t`Against your measurements, in the ${w} you wear the cups are probably too big. Try a ${m}.`;
    default:
      return t`The ${w} you wear matches what your measurements point to.`;
  }
}

export interface InsideFit {
  /** How far past the average vagina's deepest point at rest an erect length would reach, or how far short of it. */
  spare: number;
  short: number;
  /**
   * Out of 100 women, how many have a resting depth this length covers: all the way to the
   * deepest point, and as far as the cervix.
   */
  coversDepth: number;
  coversCervix: number;
}

/**
 * An erect length set against the resting depth of the vagina, as measured on MRI.
 * The shares assume a bell-shaped spread around each average. Resting depth is the
 * least it is: it lengthens with arousal, so these are the cautious figures.
 */
export function insideFit(erectLengthCm: number, depthCm = CANAL.back.mean): InsideFit {
  const over = erectLengthCm - depthCm;
  return {
    spare: Math.max(0, over),
    short: Math.max(0, -over),
    coversDepth: percentile(erectLengthCm, CANAL.back.mean, CANAL.back.sd),
    coversCervix: percentile(erectLengthCm, CANAL.front.mean, CANAL.front.sd),
  };
}

/** Out of 100 women, how many have a resting depth shallower than a given one. */
export const depthShare = (depthCm: number): number => percentile(depthCm, CANAL.back.mean, CANAL.back.sd);

export type WidthFit = 'under' | 'rest' | 'between' | 'filled' | 'over';

/**
 * Where a girth sits against the two measured ranges of width: across the vagina at rest,
 * and across casts taken with it filled. A penis is close to round, so its width is its
 * girth divided by pi. Only side-to-side widths are compared, because that is what was measured.
 */
export function widthFit(girthCm: number): { across: number; where: WidthFit } {
  const across = girthCm / Math.PI;
  const [r0, r1] = CANAL.restWidth;
  const [f0, f1] = CANAL.filledWidth;
  const where: WidthFit = across < r0 ? 'under' : across <= r1 ? 'rest' : across < f0 ? 'between' : across <= f1 ? 'filled' : 'over';
  return { across, where };
}

/**
 * "Grower" or "shower", by the one published cut-off: a penis that gains 4 cm or more in length
 * from flaccid to erect is a grower (Yafi 2018, 274 men seen at a clinic, of whom 26% were).
 */
export const GROWER_GAIN_CM = 4;

export function growth(flaccidLengthCm: number, erectLengthCm: number): { gain: number; grower: boolean } {
  const gain = erectLengthCm - flaccidLengthCm;
  // Compared as it is shown, to one decimal, so that "gains 4.0 cm" never reads as short of 4.
  return { gain, grower: Math.round(gain * 10) >= GROWER_GAIN_CM * 10 };
}
