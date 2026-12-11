/**
 * Reference figures, all in centimetres, taken from the published abstracts,
 * or from the full text where a paper is open access (the regional figures).
 * Length is bone-pressed along the top unless a study says otherwise.
 */

import { t } from '../i18n';

export type Firmness = 'erect' | 'flaccid' | 'stretched';
export type Method = 'clinician' | 'self' | 'pooled';

export interface Measure {
  mean: number;
  /** Population standard deviation. Absent when a source reports a pooled mean only. */
  sd?: number;
  n?: number;
  /** 95% interval of a pooled average, where a review gives one: how sure the average itself is. */
  ci?: [number, number];
}

export interface StudyState {
  length: Measure;
  girth?: Measure;
}

export interface Study {
  id: string;
  /** Short name for menus and the legend. */
  label: string;
  region: string;
  cite: string;
  title: string;
  population: string;
  method: Method;
  url: string;
  caveat?: string;
  states: Partial<Record<Firmness, StudyState>>;
  /** For one region out of a review: the review's name, used in notes, and the heading it is listed under. */
  source?: string;
  group?: string;
  /** Its name under that heading, where the review is already named. */
  short?: string;
}

export const METHOD_LABEL: Record<Method, string> = {
  clinician: t('Measured by clinicians'),
  self: t('Self-measured'),
  pooled: t('Pooled meta-analysis'),
};

export const STUDIES: Study[] = [
  {
    id: 'veale2015',
    label: 'Veale 2015',
    region: t('Global review'),
    cite: 'Veale D, Miles S, Bramley S, Muir G, Hodsoll J. BJU Int. 2015;115(6):978–986.',
    title:
      'Am I normal? A systematic review and construction of nomograms for flaccid and erect penis length and circumference in up to 15,521 men',
    population: t('17 studies, up to 15,521 men, each measured by a health professional.'),
    method: 'clinician',
    url: 'https://pubmed.ncbi.nlm.nih.gov/25487360/',
    caveat:
      t('The erect figures rest on far fewer men (692 for length, 381 for girth) than the flaccid ones.'),
    states: {
      erect: { length: { mean: 13.12, sd: 1.66, n: 692 }, girth: { mean: 11.66, sd: 1.1, n: 381 } },
      flaccid: { length: { mean: 9.16, sd: 1.57, n: 10704 }, girth: { mean: 9.31, sd: 0.9, n: 9407 } },
      stretched: { length: { mean: 13.24, sd: 1.89, n: 14160 } },
    },
  },
  {
    id: 'herbenick2014',
    label: 'Herbenick 2014',
    region: t('United States'),
    cite: 'Herbenick D, Reece M, Schick V, Sanders SA. J Sex Med. 2014;11(1):93–101.',
    title:
      'Erect penile length and circumference dimensions of 1,661 sexually active men in the United States',
    population: t('1,661 sexually active men in the US who measured themselves for a condom-fit study.'),
    method: 'self',
    url: 'https://pubmed.ncbi.nlm.nih.gov/23841855/',
    caveat:
      t('Self-measured figures run higher and spread wider than clinic measurements, so percentiles here are more forgiving.'),
    states: {
      erect: { length: { mean: 14.15, sd: 2.66, n: 1661 }, girth: { mean: 12.23, sd: 2.23, n: 1661 } },
    },
  },
  {
    id: 'habous2015',
    label: 'Habous 2015',
    region: t('Saudi Arabia'),
    cite: 'Habous M, et al. J Sex Med. 2015;12(6):1402–1406.',
    title: 'Erect penile dimensions in a cohort of 778 Middle Eastern men: establishment of a nomogram',
    population:
      t('778 men (mean age 43.7) at urology clinics in Saudi Arabia, measured after an injection-induced erection.'),
    method: 'clinician',
    url: 'https://pubmed.ncbi.nlm.nih.gov/25904106/',
    caveat:
      t('Length here is pressed to the pubic bone. Measured from the skin instead, the same men averaged 12.53 cm.'),
    states: {
      erect: { length: { mean: 14.34, sd: 1.86, n: 778 }, girth: { mean: 11.5, sd: 1.74, n: 778 } },
    },
  },
  {
    id: 'promodu2007',
    label: 'Promodu 2007',
    region: t('India'),
    cite: 'Promodu K, et al. Int J Impot Res. 2007;19(6):558–563.',
    title: 'Penile length and circumference: an Indian study',
    population: t('301 physically normal men in India; erect measurements on 93 of them.'),
    method: 'clinician',
    url: 'https://www.nature.com/articles/3901569',
    caveat: t('Means are from the abstract; the spread is as tabulated in the Veale 2015 review.'),
    states: {
      erect: { length: { mean: 13.01, sd: 1.63, n: 93 }, girth: { mean: 11.46, sd: 1.04, n: 93 } },
      flaccid: { length: { mean: 8.21, sd: 1.44, n: 301 }, girth: { mean: 9.14, sd: 1.02, n: 301 } },
      stretched: { length: { mean: 10.88, sd: 1.42, n: 301 } },
    },
  },
  {
    id: 'chen2014',
    label: 'Chen 2014',
    region: t('China'),
    cite: 'Chen XB, et al. Int J Impot Res. 2014;26:172–176.',
    title: 'A comprehensive, prospective study of penile dimensions in Chinese men of multiple ethnicities',
    population: t('5,196 healthy men at a urology clinic in China; erect measurements on 311 of them.'),
    method: 'clinician',
    url: 'https://www.nature.com/articles/ijir20149',
    states: {
      erect: { length: { mean: 12.9, sd: 1.3, n: 311 }, girth: { mean: 10.5, sd: 0.9, n: 311 } },
      flaccid: { length: { mean: 6.5, sd: 0.7, n: 5196 }, girth: { mean: 8.0, sd: 0.8, n: 5196 } },
      stretched: { length: { mean: 12.9, sd: 1.2, n: 5196 } },
    },
  },
  {
    id: 'belladelli2023',
    label: 'Belladelli 2023',
    region: t('World, 1942–2021'),
    cite: 'Belladelli F, et al. World J Mens Health. 2023;41(4):848–860.',
    title: 'Worldwide temporal trends in penile length: a systematic review and meta-analysis',
    population: t('75 studies published 1942–2021, 55,761 men, measured by investigators.'),
    method: 'pooled',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10523114/',
    caveat: t('Reports pooled mean lengths only: no girth and no population spread.'),
    states: {
      erect: { length: { mean: 13.93, n: 18481 } },
      flaccid: { length: { mean: 8.7, n: 40251 } },
      stretched: { length: { mean: 12.93, n: 44300 } },
    },
  },
  {
    id: 'mostafaei2025',
    label: 'Mostafaei 2025',
    region: t('World, by WHO region'),
    cite: 'Mostafaei H, et al. Urol Res Pract. 2025;50(5):291–301.',
    title:
      'A systematic review and meta-analysis of penis length and circumference according to WHO regions: who has the biggest one?',
    population: t('33 studies, 36,883 men, measured by health professionals.'),
    method: 'pooled',
    url: 'https://pubmed.ncbi.nlm.nih.gov/40248849/',
    caveat: t('Reports pooled means with standard errors, not the spread between individual men.'),
    states: {
      erect: { length: { mean: 13.84, n: 5669 }, girth: { mean: 11.91, n: 5168 } },
      flaccid: { length: { mean: 9.22, n: 28201 }, girth: { mean: 9.1, n: 30117 } },
      stretched: { length: { mean: 12.84, n: 20814 } },
    },
  },
];

// ── By region ────────────────────────────────────────────────────────────────
//
// Two reviews pool their studies by where the men lived. These are averages of
// study averages: no spread between men, and for some regions very few studies,
// so each carries the interval the review gives for the average itself.

type Pooled = [mean: number, low: number, high: number] | null;

const pooled = (v: Pooled): Measure | undefined => (v ? { mean: v[0], ci: [v[1], v[2]] } : undefined);

function states(flaccid: Pooled, stretched: Pooled, erect: Pooled, girth: Pooled = null): Study['states'] {
  const out: Study['states'] = {};
  const f = pooled(flaccid);
  const s = pooled(stretched);
  const e = pooled(erect);
  if (f) out.flaccid = { length: f, girth: pooled(girth) };
  if (s) out.stretched = { length: s };
  if (e) out.erect = { length: e };
  return out;
}

/** Subgroup table of Belladelli 2023 (Table 2): pooled mean and 95% CI by continent. */
const BELLADELLI_REGIONS: [id: string, label: string, flaccid: Pooled, stretched: Pooled, erect: Pooled][] = [
  ['africa', t('Africa'), [8.09, 7.12, 9.06], [12.53, 11.66, 13.41], [14.88, 12.5, 17.26]],
  ['asia', t('Asia'), [7.23, 6.31, 8.14], [11.6, 11.02, 12.17], [11.74, 10.18, 13.29]],
  ['europe', t('Europe'), [9.44, 8.65, 10.22], [13.4, 12.45, 14.35], [14.12, 12.53, 15.72]],
  ['namerica', t('North America'), [9.82, 8.78, 10.86], [13.75, 12.79, 14.7], [14.58, 13.68, 15.48]],
  ['samerica', t('South America'), [11.0, 7.72, 14.28], [15.6, 14.34, 16.86], [14.5, 11.4, 17.6]],
  ['oceania', t('Oceania'), null, null, [15.71, 12.73, 18.69]],
];

/** A review's mean and standard error, as the interval they imply. */
const se = (mean: number, error: number): Pooled => [mean, round2(mean - 1.96 * error), round2(mean + 1.96 * error)];
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Results text of Mostafaei 2025: pooled mean (standard error) by WHO region. No erect figures by region. */
const WHO_REGIONS: [id: string, place: string, flaccid: Pooled, stretched: Pooled, girth: Pooled, extra?: string][] = [
  ['afro', t('Africa'), se(9.22, 1.07), se(12.59, 1.1), se(8.78, 0.06)],
  [
    'amro',
    t('Americas'),
    se(9.86, 0.9),
    se(14.47, 0.9),
    se(9.74, 0.25),
    t('The paper’s summary quotes 10.98 cm for flaccid length and 10.00 cm for flaccid girth in this region; the figures used here are the ones in its results.'),
  ],
  ['emro', t('Eastern Mediterranean'), se(9.3, 0.12), se(12.95, 0.66), se(8.96, 0.18)],
  ['euro', t('Europe'), se(9.71, 0.46), se(12.61, 0.59), se(9.36, 0.24)],
  [
    'searo',
    t('South-East Asia'),
    se(8.21, 0.08),
    se(10.88, 0.08),
    se(9.14, 0.06),
    t('These match Promodu 2007 to the decimal, so this region appears to rest on that one Indian study.'),
  ],
  ['wpro', t('Western Pacific'), se(8.0, 0.67), se(11.57, 1.66), se(8.4, 0.03)],
];

const REGIONAL: Study[] = [
  ...BELLADELLI_REGIONS.map(([id, label, flaccid, stretched, erect]): Study => {
    const parent = STUDIES.find((s) => s.id === 'belladelli2023')!;
    return {
      ...parent,
      id: `belladelli2023-${id}`,
      label,
      short: label,
      region: 'Belladelli 2023',
      source: 'Belladelli 2023',
      group: t('By region · Belladelli 2023'),
      population: t`The studies from ${label} among the 75 in this review (55,761 men in all), measured by investigators.`,
      caveat: t(
        'An average of study averages for a whole continent: it hides the differences between and within countries. Each state is pooled from a different set of studies, so the three do not always line up.',
      ),
      states: states(flaccid, stretched, erect),
    };
  }),
  ...WHO_REGIONS.map(([id, place, flaccid, stretched, girth, extra]): Study => {
    const parent = STUDIES.find((s) => s.id === 'mostafaei2025')!;
    return {
      ...parent,
      id: `mostafaei2025-${id}`,
      // Two reviews have an Africa and a Europe: this one's are marked as the WHO's.
      label: t`${place} (WHO)`,
      short: place,
      region: 'Mostafaei 2025',
      source: 'Mostafaei 2025',
      group: t('By WHO region · Mostafaei 2025'),
      population: t`The studies from the WHO’s ${place} region among the 33 in this review (36,883 men in all), measured by health professionals.`,
      caveat:
        t('An average of study averages by where men lived, not by ancestry, and with no spread between men.') +
        (extra ? ` ${extra}` : ''),
      states: states(flaccid, stretched, null, girth),
    };
  }),
];

STUDIES.push(...REGIONAL);

/** The picker's headings, in order, with the studies under each. */
export function studyGroups(): { heading: string; studies: Study[] }[] {
  const out: { heading: string; studies: Study[] }[] = [];
  for (const s of STUDIES) {
    const heading = s.group ?? t('Studies');
    let g = out.find((o) => o.heading === heading);
    if (!g) out.push((g = { heading, studies: [] }));
    g.studies.push(s);
  }
  return out;
}

/** The paper behind a study entry: itself, or the review a regional figure comes from. */
export const sourceName = (s: Study): string => s.source ?? s.label;

export const DEFAULT_STUDY = 'veale2015';

export interface Resolved {
  mean: number;
  sd: number;
  n?: number;
  /** Spread borrowed from Veale 2015 because this source gives none. */
  sdBorrowed: boolean;
  /** Set when the figure itself comes from somewhere other than the named measure. */
  note?: string;
  /** The review's 95% interval for a pooled average. */
  ci?: [number, number];
}

export interface Reference {
  study: Study;
  firmness: Firmness;
  length: Resolved;
  girth: Resolved;
}

export function studyById(id: string): Study {
  return STUDIES.find((s) => s.id === id) ?? STUDIES[0];
}

export function supports(study: Study, firmness: Firmness): boolean {
  return study.states[firmness] !== undefined;
}

/**
 * The reference pair for a study and state, with every gap filled and labelled:
 * girth is never measured stretched, so the flaccid figure stands in; a source
 * without girth or without a spread borrows Veale 2015's.
 */
export function resolveReference(studyId: string, firmness: Firmness): Reference {
  const veale = STUDIES[0];
  let study = studyById(studyId);
  if (!supports(study, firmness)) study = veale;
  const own = study.states[firmness]!;
  const fallback = veale.states[firmness]!;
  const girthState: Firmness = firmness === 'stretched' ? 'flaccid' : firmness;

  const length: Resolved = {
    mean: own.length.mean,
    n: own.length.n,
    sd: own.length.sd ?? fallback.length.sd!,
    sdBorrowed: own.length.sd === undefined,
    ci: own.length.ci,
  };

  const ownGirth = study.states[girthState]?.girth;
  const vealeGirth = veale.states[girthState]!.girth!;
  const g = ownGirth ?? vealeGirth;
  const notes: string[] = [];
  if (!ownGirth) {
    notes.push(
      study.group
        ? t`${sourceName(study)} reports no girth for this region, so Veale 2015's is used.`
        : t`${sourceName(study)} reports no girth, so Veale 2015's is used.`,
    );
  }
  if (firmness === 'stretched') notes.push(t('Girth is not measured stretched, so the flaccid figure stands in.'));
  const girth: Resolved = {
    mean: g.mean,
    n: g.n,
    sd: g.sd ?? vealeGirth.sd!,
    sdBorrowed: g.sd === undefined,
    note: notes.length ? notes.join(' ') : undefined,
    ci: ownGirth?.ci,
  };

  return { study, firmness, length, girth };
}

