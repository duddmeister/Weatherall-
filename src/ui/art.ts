import { t } from '../i18n';

/**
 * Small line drawings for the measuring guides. They are diagrams: plain
 * outlines, with the thing being described picked out in the person's colour.
 */

const frame = (inner: string, label: string): string =>
  `<svg viewBox="0 0 320 150" role="img" aria-label="${label}">${inner}</svg>`;

/** A shaft seen from the side, fixed to the body on the left. */
const PROFILE = `
  <rect class="a-body" x="34" y="18" width="16" height="118" rx="3"/>
  <path class="a-skin" d="M50,76 H214 C216,72 222,70 228,70 C254,69 274,80 274,91 C274,102 254,113 228,112 C222,112 216,110 214,106 H50 Z"/>
  <path class="a-line" d="M214,76 C218,86 218,96 214,106"/>`;

const ticks = (x0: number, x1: number, y: number, step: number): string => {
  let out = '';
  for (let x = x0, i = 0; x <= x1 + 0.01; x += step, i++) {
    out += `<line class="a-tick" x1="${x}" x2="${x}" y1="${y}" y2="${y + (i % 5 === 0 ? 8 : 5)}"/>`;
  }
  return out;
};

export const ART = {
  /** What is needed: a firm ruler and a soft tape. */
  tools: frame(
    `<rect class="a-hi-fill" x="30" y="40" width="200" height="22" rx="3"/>
     <rect class="a-hi" x="30" y="40" width="200" height="22" rx="3"/>
     ${ticks(38, 222, 40, 8)}
     <text class="a-text" x="130" y="82" text-anchor="middle">${t('a firm ruler for length')}</text>
     <circle class="a-hi" cx="262" cy="100" r="22"/>
     <circle class="a-hi" cx="262" cy="100" r="13"/>
     <path class="a-hi" d="M262,122 H150 a4,4 0 0 1 0,-10 H240"/>
     <text class="a-text" x="150" y="140" text-anchor="middle">${t('a soft tape for round things')}</text>`,
    t('A firm ruler and a soft tape measure'),
  ),

  /** Length: ruler along the top, pressed in to the bone, read at the tip. */
  length: frame(
    `${PROFILE}
     <rect class="a-hi-fill" x="42" y="52" width="252" height="16" rx="2"/>
     <rect class="a-hi" x="42" y="52" width="252" height="16" rx="2"/>
     ${ticks(50, 290, 52, 8)}
     <path class="a-arrow" d="M26,60 H40 M34,55 L40,60 L34,65"/>
     <text class="a-text" x="8" y="42">${t('press in')}</text>
     <line class="a-dash" x1="274" x2="274" y1="46" y2="118"/>
     <text class="a-text" x="274" y="38" text-anchor="middle">${t('read here')}</text>`,
    t('A ruler lying along the top, its end pressed in against the body, read at the tip'),
  ),

  /** Girth: a tape once round the middle of the shaft. */
  girth: frame(
    `${PROFILE}
     <rect class="a-hi-fill" x="124" y="72" width="16" height="38" rx="4"/>
     <rect class="a-hi" x="124" y="72" width="16" height="38" rx="4"/>
     <path class="a-hi" d="M132,110 C132,128 150,134 176,134"/>
     <text class="a-text" x="132" y="58" text-anchor="middle">${t('once round the middle')}</text>`,
    t('A tape wrapped once around the middle of the shaft'),
  ),

  /** Stretched: held by the head and drawn out level. */
  stretch: frame(
    `${PROFILE}
     <path class="a-arrow" d="M282,91 H306 M299,85 L306,91 L299,97"/>
     <text class="a-text" x="282" y="72" text-anchor="middle">${t('draw it out gently')}</text>
     <rect class="a-hi-fill" x="42" y="118" width="252" height="14" rx="2"/>
     <rect class="a-hi" x="42" y="118" width="252" height="14" rx="2"/>
     ${ticks(50, 290, 118, 8)}`,
    t('A soft penis drawn out level by the head, with a ruler beside it'),
  ),

  /** A chest from the front with both tape lines; `on` picks out one or both. */
  bust: (on: 'under' | 'bust' | 'both'): string =>
    frame(
      `<path class="a-skin" d="M96,10 C94,50 84,84 92,144 H228 C236,84 226,50 224,10 Z"/>
       <path class="a-line" d="M106,62 C104,96 150,104 158,74"/>
       <path class="a-line" d="M214,62 C216,96 170,104 162,74"/>
       <path class="${on === 'under' ? 'a-soft' : 'a-hi'}" d="M90,84 C130,92 190,92 230,84"/>
       <path class="${on === 'bust' ? 'a-soft' : 'a-hi'}" d="M90,112 C130,118 190,118 230,112"/>
       <text class="a-text" x="238" y="88">${on === 'under' ? '' : t('fullest part')}</text>
       <text class="a-text" x="238" y="116">${on === 'bust' ? '' : t('under-bust')}</text>
       <text class="a-text" x="82" y="${on === 'bust' ? 88 : 116}" text-anchor="end">${on === 'both' ? '' : t('level')}</text>`,
      t('A chest from the front with a tape around the fullest part and another directly under the breasts'),
    ),

  /** A photo set up to be measured: the card beside it, both side-on to the camera. */
  photo: frame(
    `${PROFILE}
     <rect class="a-hi-fill" x="92" y="22" width="86" height="40" rx="5"/>
     <rect class="a-hi" x="92" y="22" width="86" height="40" rx="5"/>
     <text class="a-text" x="135" y="46" text-anchor="middle">${t('card')}</text>
     <text class="a-text" x="186" y="38">${t('same distance from')}</text>
     <text class="a-text" x="186" y="52">${t('the camera as it is')}</text>
     <line class="a-dash" x1="50" x2="50" y1="118" y2="140"/>
     <line class="a-dash" x1="274" x2="274" y1="118" y2="140"/>
     <path class="a-arrow" d="M50,132 H274 M57,127 L50,132 L57,137 M267,127 L274,132 L267,137"/>`,
    t('A bank card held beside the shaft, both seen from the side'),
  ),
};
