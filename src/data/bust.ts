/**
 * Reference figures for the chest models, in centimetres.
 *
 * Under-bust is measured around the ribcage at the fold under the breasts;
 * bust is measured around the fullest part. Good sources that report both,
 * with the spread between women, are scarce: most published "average bra
 * size" figures come from retailers' sales, not from measuring anyone.
 *
 * The Australian figures are from the full text of Coltman 2022 (Table 4),
 * which sets its own 97 soldiers beside the Army's earlier survey.
 */

import { t } from '../i18n';
import type { Measure, Method, Resolved } from './studies';

export interface BustStudy {
  id: string;
  label: string;
  region: string;
  cite: string;
  title: string;
  population: string;
  method: Method;
  url: string;
  caveat?: string;
  under?: Measure;
  bust?: Measure;
  /** Volume of one breast in mL, where it was measured, with the smallest and largest seen. */
  volume?: { mean: number; sd: number; n: number; min: number; max: number };
}

const SOLDIERS = t(
  'Soldiers are younger and leaner than the population at large, so everyday averages are likely to be a little higher.',
);

export const BUST_STUDIES: BustStudy[] = [
  {
    id: 'coltman2022',
    label: 'Coltman 2022',
    region: t('Australian Army, scanned'),
    cite: 'Coltman CE, Brisbine BR, Molloy RH, Steele JR. Front Sports Act Living. 2022;4:821210.',
    title: 'Effect of torso and breast characteristics on the perceived fit of body armour systems among female soldiers',
    population:
      t('97 women serving in the Australian Army (average age 25.6), taped by trained staff in a bra, then scanned in 3D in a fitted sports bra to measure each breast.'),
    method: 'clinician',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8959632/',
    caveat: SOLDIERS,
    under: { mean: 76.9, sd: 5.6, n: 97 },
    bust: { mean: 89.7, sd: 8.6, n: 97 },
    volume: { mean: 365.2, sd: 167.7, n: 97, min: 103.6, max: 885.8 },
  },
  {
    id: 'awas2014',
    label: 'AWAS 2014',
    region: t('Australian Army survey'),
    cite: 'Edwards M, Furnell A, Coleman J, Davis S. A preliminary anthropometry standard for Australian Army equipment evaluation. Defence Science and Technology Organisation; 2014.',
    title: t('Australian Warfighter Anthropometry Survey: the figures for women, as tabulated in Coltman 2022'),
    population:
      t('Women serving in the Australian Army, measured for the Army’s own body-size survey. The figures are quoted from Coltman 2022, which does not give the number of women.'),
    method: 'clinician',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8959632/',
    caveat: SOLDIERS,
    under: { mean: 76.5, sd: 5.9 },
    bust: { mean: 90.7, sd: 7.5 },
  },
  {
    id: 'ansur2012',
    label: 'ANSUR II 2012',
    region: t('US Army'),
    cite: 'Gordon CC, et al. 2012 Anthropometric Survey of U.S. Army Personnel. Natick TR-15/007; 2014.',
    title: '2012 Anthropometric Survey of U.S. Army Personnel: methods and summary statistics',
    population: t('1,986 women serving in the US Army, measured by trained anthropometrists.'),
    method: 'clinician',
    url: 'https://apps.dtic.mil/sti/pdfs/ADA611869.pdf',
    caveat: SOLDIERS,
    bust: { mean: 94.7, sd: 8.3, n: 1986 },
  },
];

export const DEFAULT_BUST_STUDY = 'coltman2022';

/** The one sample here whose breast volumes were measured, not estimated. */
export const VOLUME_SAMPLE = BUST_STUDIES[0] as BustStudy & { volume: NonNullable<BustStudy['volume']> };

/** Published breast volumes, for scale beside the model's own estimate. */
export const VOLUME_CONTEXT = [
  {
    cite: 'Avşar DK, et al. Aesthet Surg J. 2010;30(1):44–50.',
    title: 'Anthropometric breast measurement: a study of 385 Turkish female students',
    url: 'https://academic.oup.com/asj/article-abstract/30/1/44/199652',
  },
  {
    cite: 'Coltman CE, Steele JR, McGhee DE. Ergonomics. 2017;60(11):1576–1585.',
    title: 'Breast volume is affected by body mass index but not age',
    url: 'https://ro.uow.edu.au/smhpapers/4998',
  },
];

export interface BustReference {
  study: BustStudy;
  under: Resolved;
  bust: Resolved;
}

export function bustStudyById(id: string): BustStudy {
  return BUST_STUDIES.find((s) => s.id === id) ?? BUST_STUDIES[0];
}

/** A study's pair of figures; one it does not report is borrowed from Coltman 2022 and says so. */
export function resolveBust(studyId: string): BustReference {
  const study = bustStudyById(studyId);
  const base = BUST_STUDIES[0];
  const fill = (own: Measure | undefined, fallback: Measure, what: 'under' | 'bust'): Resolved => ({
    mean: (own ?? fallback).mean,
    sd: (own ?? fallback).sd!,
    n: (own ?? fallback).n,
    sdBorrowed: false,
    note: own ? undefined : what === 'under' ? t`${study.label} did not measure under-bust, so ${base.label}’s figure is used.` : t`${study.label} did not measure bust, so ${base.label}’s figure is used.`,
  });
  return {
    study,
    under: fill(study.under, base.under!, 'under'),
    bust: fill(study.bust, base.bust!, 'bust'),
  };
}

// ── Bra sizes ────────────────────────────────────────────────────────────────

export const UK_CUPS = ['AA', 'A', 'B', 'C', 'D', 'DD', 'E', 'F', 'FF', 'G', 'GG', 'H', 'HH', 'J', 'JJ', 'K'];
const US_CUPS = ['AA', 'A', 'B', 'C', 'D', 'DD', 'DDD', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'];
const EU_CUPS = ['AA', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'];
const JP_CUPS = ['AA', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'];
export const UK_BANDS = [28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48];

const pick = (list: string[], i: number) => list[Math.max(0, Math.min(list.length - 1, i))];

export interface BraSize {
  uk: string;
  us: string;
  eu: string;
  /** France, Belgium and Spain; Italy; Australia and New Zealand; Japan. */
  fr: string;
  it: string;
  au: string;
  jp: string;
  /** The UK band and the cup step the measurements land on. */
  band: number;
  cup: number;
}

/**
 * The nearest label in each system, following the European standard (EN 13402),
 * which defines sizes from the two tape measurements: the band is the under-bust
 * rounded to 5 cm, and cups step every 2 cm of bust over under-bust, from 12 cm
 * for an A. UK and US labels are the usual chart equivalents (EU 75C is a 34C).
 * Brands cut differently, so this is a guide.
 */
export function braSize(underCm: number, bustCm: number): BraSize {
  const eu = Math.max(60, Math.min(110, 5 * Math.round(underCm / 5)));
  const cup = Math.max(0, Math.min(UK_CUPS.length - 1, Math.floor((bustCm - underCm - 10) / 2)));
  const band = eu / 2.5 + 4;
  // Japan measures the cup for itself (JIS L 4006): a letter for every 2.5 cm of bust over
  // under-bust, with A at 10 cm, and writes it before the band.
  const jp = Math.max(0, Math.min(JP_CUPS.length - 1, Math.round((bustCm - underCm - 7.5) / 2.5)));
  return {
    uk: `${band}${pick(UK_CUPS, cup)}`,
    us: `${band}${pick(US_CUPS, cup)}`,
    eu: `${eu}${pick(EU_CUPS, cup)}`,
    // France adds 15 to the European band; Italy counts bands from 1 at 65 cm; Australia uses its
    // dress sizes, 22 under the UK band, with UK cups.
    fr: `${eu + 15}${pick(EU_CUPS, cup)}`,
    it: `${(eu - 60) / 5}${pick(EU_CUPS, cup)}`,
    au: `${band - 22}${pick(UK_CUPS, cup)}`,
    jp: `${pick(JP_CUPS, jp)}${eu}`,
    band,
    cup,
  };
}

/** The middle of the measurements a UK size is cut for: the reverse of the rule above. */
export function fromBraSize(band: number, cup: number): { under: number; bust: number } {
  const under = (band - 4) * 2.5;
  return { under, bust: under + 11 + 2 * cup };
}
