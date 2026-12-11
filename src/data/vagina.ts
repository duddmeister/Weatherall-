/**
 * How deep the vagina is, in centimetres, for the inside view.
 *
 * Figures are from the published abstracts. They describe women lying still
 * in a scanner, not aroused: the resting size, which is the smallest it is.
 */

export const CANAL = {
  /**
   * Wall lengths at rest along the midline, from MRI of 80 women aged 28 to 70 (Luo 2016).
   * The front wall ends at the cervix; the back wall runs on behind it to the deepest point.
   * An earlier MRI study of 28 women found the same 6.3 cm from the entrance to the cervix (Barnhart 2006).
   */
  front: { mean: 6.3, sd: 0.9 },
  back: { mean: 9.8, sd: 1.8 },
  n: 80,
  /** Width at rest on MRI, at the entrance and near the top, 28 women (Barnhart 2006). */
  restWidth: [2.62, 3.25] as [number, number],
  /** Width of casts taken with the vagina filled, 39 women (Pendergrass 1996). */
  filledWidth: [4.8, 6.3] as [number, number],
  /** Shortest and longest found with a rod the women placed themselves, the same 39 women. */
  probed: [6.86, 14.81] as [number, number],
};

export const CANAL_SOURCES = [
  {
    cite: 'Luo J, Betschart C, Ashton-Miller JA, DeLancey JO. Int Urogynecol J. 2016;27(7):1087–1095.',
    title: 'Quantitative analyses of variability in normal vaginal shape and dimension on MR images',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4916004/',
  },
  {
    cite: 'Barnhart KT, Izquierdo A, Pretorius ES, Shera DM, Shabbout M, Shaunik A. Hum Reprod. 2006;21(6):1618–1622.',
    title: 'Baseline dimensions of the human vagina',
    url: 'https://pubmed.ncbi.nlm.nih.gov/16478763/',
  },
  {
    cite: 'Pendergrass PB, Reeves CA, Belovicz MW, Molter DJ, White JH. Gynecol Obstet Invest. 1996;42(3):178–182.',
    title: 'The shape and dimensions of the human vagina as seen in three-dimensional vinyl polysiloxane casts',
    url: 'https://pubmed.ncbi.nlm.nih.gov/8938470/',
  },
  {
    cite: 'Schultz WW, van Andel P, Sabelis I, Mooyaart E. BMJ. 1999;319(7225):1596–1600.',
    title: 'Magnetic resonance imaging of male and female genitals during coitus and female sexual arousal',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC28302/',
  },
  {
    cite: 'Hilliges M, Falconer C, Ekman-Ordeberg G, Johansson O. Acta Anat (Basel). 1995;153(2):119–126.',
    title: 'Innervation of the human vaginal mucosa as revealed by PGP 9.5 immunohistochemistry',
    url: 'https://pubmed.ncbi.nlm.nih.gov/8560964/',
  },
];
