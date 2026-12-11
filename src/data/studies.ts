/**
 * Reference figures, all in centimetres, taken from the published abstracts.
 * Length is bone-pressed along the top unless a study says otherwise.
 */

export type Firmness = 'erect' | 'flaccid' | 'stretched';
export type Method = 'clinician' | 'self' | 'pooled';

export interface Measure {
  mean: number;
  /** Population standard deviation. Absent when a source reports a pooled mean only. */
  sd?: number;
  n?: number;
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
}

export const METHOD_LABEL: Record<Method, string> = {
  clinician: 'Measured by clinicians',
  self: 'Self-measured',
  pooled: 'Pooled meta-analysis',
};

export const STUDIES: Study[] = [
  {
    id: 'veale2015',
    label: 'Veale 2015',
    region: 'Global review',
    cite: 'Veale D, Miles S, Bramley S, Muir G, Hodsoll J. BJU Int. 2015;115(6):978–986.',
    title:
      'Am I normal? A systematic review and construction of nomograms for flaccid and erect penis length and circumference in up to 15,521 men',
    population: '17 studies, up to 15,521 men, each measured by a health professional.',
    method: 'clinician',
    url: 'https://pubmed.ncbi.nlm.nih.gov/25487360/',
    caveat:
      'The erect figures rest on far fewer men (692 for length, 381 for girth) than the flaccid ones.',
    states: {
      erect: { length: { mean: 13.12, sd: 1.66, n: 692 }, girth: { mean: 11.66, sd: 1.1, n: 381 } },
      flaccid: { length: { mean: 9.16, sd: 1.57, n: 10704 }, girth: { mean: 9.31, sd: 0.9, n: 9407 } },
      stretched: { length: { mean: 13.24, sd: 1.89, n: 14160 } },
    },
  },
  {
    id: 'herbenick2014',
    label: 'Herbenick 2014',
    region: 'United States',
    cite: 'Herbenick D, Reece M, Schick V, Sanders SA. J Sex Med. 2014;11(1):93–101.',
    title:
      'Erect penile length and circumference dimensions of 1,661 sexually active men in the United States',
    population: '1,661 sexually active men in the US who measured themselves for a condom-fit study.',
    method: 'self',
    url: 'https://pubmed.ncbi.nlm.nih.gov/23841855/',
    caveat:
      'Self-measured figures run higher and spread wider than clinic measurements, so percentiles here are more forgiving.',
    states: {
      erect: { length: { mean: 14.15, sd: 2.66, n: 1661 }, girth: { mean: 12.23, sd: 2.23, n: 1661 } },
    },
  },
  {
    id: 'habous2015',
    label: 'Habous 2015',
    region: 'Saudi Arabia',
    cite: 'Habous M, et al. J Sex Med. 2015;12(6):1402–1406.',
    title: 'Erect penile dimensions in a cohort of 778 Middle Eastern men: establishment of a nomogram',
    population:
      '778 men (mean age 43.7) at urology clinics in Saudi Arabia, measured after an injection-induced erection.',
    method: 'clinician',
    url: 'https://pubmed.ncbi.nlm.nih.gov/25904106/',
    caveat:
      'Length here is pressed to the pubic bone. Measured from the skin instead, the same men averaged 12.53 cm.',
    states: {
      erect: { length: { mean: 14.34, sd: 1.86, n: 778 }, girth: { mean: 11.5, sd: 1.74, n: 778 } },
    },
  },
  {
    id: 'promodu2007',
    label: 'Promodu 2007',
    region: 'India',
    cite: 'Promodu K, et al. Int J Impot Res. 2007;19(6):558–563.',
    title: 'Penile length and circumference: an Indian study',
    population: '301 physically normal men in India; erect measurements on 93 of them.',
    method: 'clinician',
    url: 'https://www.nature.com/articles/3901569',
    caveat: 'Means are from the abstract; the spread is as tabulated in the Veale 2015 review.',
    states: {
      erect: { length: { mean: 13.01, sd: 1.63, n: 93 }, girth: { mean: 11.46, sd: 1.04, n: 93 } },
      flaccid: { length: { mean: 8.21, sd: 1.44, n: 301 }, girth: { mean: 9.14, sd: 1.02, n: 301 } },
      stretched: { length: { mean: 10.88, sd: 1.42, n: 301 } },
    },
  },
  {
    id: 'chen2014',
    label: 'Chen 2014',
    region: 'China',
    cite: 'Chen XB, et al. Int J Impot Res. 2014;26:172–176.',
    title: 'A comprehensive, prospective study of penile dimensions in Chinese men of multiple ethnicities',
    population: '5,196 healthy men at a urology clinic in China; erect measurements on 311 of them.',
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
    region: 'World, 1942–2021',
    cite: 'Belladelli F, et al. World J Mens Health. 2023;41(4):848–860.',
    title: 'Worldwide temporal trends in penile length: a systematic review and meta-analysis',
    population: '75 studies published 1942–2021, 55,761 men, measured by investigators.',
    method: 'pooled',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10523114/',
    caveat: 'Reports pooled mean lengths only: no girth and no population spread.',
    states: {
      erect: { length: { mean: 13.93, n: 18481 } },
      flaccid: { length: { mean: 8.7, n: 40251 } },
      stretched: { length: { mean: 12.93, n: 44300 } },
    },
  },
  {
    id: 'mostafaei2025',
    label: 'Mostafaei 2025',
    region: 'World, by WHO region',
    cite: 'Mostafaei H, et al. Urol Res Pract. 2025;50(5):291–301.',
    title:
      'A systematic review and meta-analysis of penis length and circumference according to WHO regions: who has the biggest one?',
    population: '33 studies, 36,883 men, measured by health professionals.',
    method: 'pooled',
    url: 'https://pubmed.ncbi.nlm.nih.gov/40248849/',
    caveat: 'Reports pooled means with standard errors, not the spread between individual men.',
    states: {
      erect: { length: { mean: 13.84, n: 5669 }, girth: { mean: 11.91, n: 5168 } },
      flaccid: { length: { mean: 9.22, n: 28201 }, girth: { mean: 9.1, n: 30117 } },
      stretched: { length: { mean: 12.84, n: 20814 } },
    },
  },
];

export const DEFAULT_STUDY = 'veale2015';

export interface Resolved {
  mean: number;
  sd: number;
  n?: number;
  /** Spread borrowed from Veale 2015 because this source gives none. */
  sdBorrowed: boolean;
  /** Set when the figure itself comes from somewhere other than the named measure. */
  note?: string;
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
  };

  const ownGirth = study.states[girthState]?.girth;
  const vealeGirth = veale.states[girthState]!.girth!;
  const g = ownGirth ?? vealeGirth;
  const notes: string[] = [];
  if (!ownGirth) notes.push(`${study.label} reports no girth, so Veale 2015's is used`);
  if (firmness === 'stretched') notes.push('girth is not measured stretched, so the flaccid figure stands in');
  const girth: Resolved = {
    mean: g.mean,
    n: g.n,
    sd: g.sd ?? vealeGirth.sd!,
    sdBorrowed: g.sd === undefined,
    note: notes.length ? sentence(notes.join('; ')) : undefined,
  };

  return { study, firmness, length, girth };
}

function sentence(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1) + '.';
}
