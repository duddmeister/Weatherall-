import {
  METHOD_LABEL,
  resolveReference,
  sourceName,
  STUDIES,
  studyById,
  studyGroups,
  supports,
  type Firmness,
  type Reference,
} from '../data/studies';
import { CANAL, CANAL_SOURCES } from '../data/vagina';
import { condomFit, depthShare, growth, GROWER_GAIN_CM, insideFit, widthFit } from '../lib/fit';
import { closest, TUBE_INSIDE, tubeFit } from '../lib/like';
import { pointing, sight } from '../lib/sight';
import { cylinderVolume, percentDiff, percentile, percentileLabel } from '../lib/stats';
import { fixed, len, num, signedLen, signedPct, signedVol, vol } from '../lib/units';
import { SHOWS_ALL, VIEWS, type ViewId } from '../scene/layouts';
import { PairExhibit } from '../scene/pair';
import { PROPS } from '../scene/props';
import { clamp, DEPTH_LIMITS, LIMITS, MOST_EXTRAS, type Compare, type Measurement, type PenisExtra } from '../state';
import {
  differenceRows,
  escapeHtml,
  ExtrasList,
  type ExtraChoices,
  type ExtraRow,
  historyOf,
  share,
  mark,
  newId,
  pick,
  presetRow,
  gapWords,
  renderLike,
  renderPercentiles,
  SavedCard,
  Slide,
  TonePicker,
  studyMeta,
  SizeField,
} from '../ui/kit';
import { ART } from '../ui/art';
import { renderWidths } from '../ui/chart';
import { openGuide, type GuideStep } from '../ui/guide';
import { openPhotoMeasure } from '../ui/photo';
import { openCodeIn, shareSaved } from '../ui/codes';
import type { App, Compared, Mode, Source, SummarySection } from './mode';
import { t, translateDom } from '../i18n';

/** Where the cut-off for "grower" comes from. */
const GROWER_SOURCE = {
  cite: 'Yafi FA, Alzweri L, McCaslin IR, Libby RP, Sangkum P, Sikka SC, Hellstrom WJG. Int J Impot Res. 2018;30(6):287–291.',
  title: 'Grower or shower? Predictors of change in penile length from the flaccid to erect state',
  url: 'https://pubmed.ncbi.nlm.nih.gov/30068977/',
};

/** The three states as words inside a sentence. */
const STATE: Record<Firmness, string> = { erect: t('erect'), flaccid: t('flaccid'), stretched: t('stretched') };

/** Seconds for each part of the flaccid-to-erect loop. */
const RISE = 2.6;
const HOLD = 1.1;
const FALL = 2.2;
const REST = 0.9;

/** Something the person's own is compared against: what to call it, its size, and how its model is drawn. */
interface Versus {
  name: string;
  m: Measurement;
  cut: boolean;
  tone: string;
}

export class PenisMode implements Mode {
  readonly id = 'penis';
  readonly label = t('Penis');
  readonly views = VIEWS;
  readonly exhibit: PairExhibit | null;

  private root!: HTMLElement;
  private fields!: { length: SizeField; girth: SizeField; refLength: SizeField; refGirth: SizeField };
  private slides!: { curve: Slide; side: Slide; taper: Slide; angle: Slide; depth: Slide; fore: Slide };
  private saved!: SavedCard;
  private extras!: ExtrasList;
  private tones!: { mine: TonePicker; ref: TonePicker };

  /** The play control for the flaccid-to-erect view, which sits over the models. */
  private readonly scrub = {
    box: document.getElementById('scrub') as HTMLElement,
    play: document.getElementById('scrub-play') as HTMLButtonElement,
    range: document.getElementById('scrub-range') as HTMLInputElement,
    out: document.getElementById('scrub-out') as HTMLElement,
  };
  /** How far through the change the view is, 0 soft to 1 erect, and where in its loop the animation is. */
  private stage = 0;
  private clock = 0;
  private playing = false;
  private frame = 0;
  private last = 0;

  constructor(private readonly app: App) {
    this.exhibit = app.kit ? new PairExhibit(app.kit) : null;
    this.scrub.play.addEventListener('click', () => (this.playing ? this.pause() : this.play()));
    this.scrub.range.addEventListener('input', () => {
      this.pause();
      this.setStage(Number(this.scrub.range.value) / 100);
      this.clock = this.stage * RISE;
    });
  }

  private get s() {
    return this.app.state.penis;
  }

  view(): string {
    return this.s.view;
  }

  setView(id: string): void {
    this.app.update((s) => {
      s.penis.view = id as ViewId;
      // The inside view is about an erection, so it brings those numbers up with it.
      if (id === 'inside') s.penis.firmness = 'erect';
    });
  }

  hint(): string {
    // With more than one comparison, say so when the view can only show one of them.
    const only = this.choices() ? ` ${t('This view shows one comparison. Pick which from the list at the top.')}` : '';
    return this.say() + only;
  }

  private say(): string {
    if (this.s.view === 'rise') return t('Press play, or drag the slider.');
    if (this.s.view === 'inside') {
      return this.s.depth === null
        ? t('An average vagina at rest. Drag to turn the view.')
        : t('A vagina of the depth you chose. Drag to turn the view.');
    }
    if (this.s.view === 'own') return t('Left: what you see looking down. Right: what everyone else sees.');
    return this.s.view === 'girth' ? t('Drag to turn the view.') : t('Drag a model to bend it. Drag around it to turn the view.');
  }

  legend(): Compared[] {
    return this.onShow().map((x) => ({ name: escapeHtml(x.name), slot: x.slot }));
  }

  choices(): Compared[] | null {
    if (this.s.extras.length === 0 || this.showing() !== 1) return null;
    return this.versus().map((x, slot) => ({ name: escapeHtml(x.name), slot }));
  }

  choose(slot: number): void {
    this.app.update((s) => (s.penis.beside = slot > 0 ? (s.penis.extras[slot - 1]?.id ?? null) : null));
  }

  /** Which comparison stands beside the person's own in a view with room for only one: 0 is the main one. */
  private lead(): number {
    const at = this.s.extras.findIndex((e) => e.id === this.s.beside);
    return at < 0 ? 0 : at + 1;
  }

  /** The comparisons the view in use shows, each with its place among them all. */
  private onShow(): (Versus & { slot: number })[] {
    const all = this.versus().map((x, slot) => ({ ...x, slot }));
    const count = this.showing();
    return count === 1 ? [all[this.lead()]] : all.slice(0, count);
  }

  /** What one of the further comparisons comes to in the state in use. */
  private extra(e: PenisExtra): Versus {
    const tone = e.tone ?? this.app.state.tone;
    if (e.kind === 'custom') return { name: e.label ?? t('Custom size'), m: e.sizes[this.s.firmness], cut: e.cut, tone };
    const ref = resolveReference(e.study, this.s.firmness);
    return { name: t`${ref.study.label} average`, m: { length: ref.length.mean, girth: ref.girth.mean }, cut: e.cut, tone };
  }

  /** Everything the person's own is being compared against, the main one first. */
  private versus(): Versus[] {
    const s = this.s;
    const ref = this.reference();
    const name = s.compare === 'custom' ? (s.customLabel ?? t('Custom size')) : t`${ref.study.label} average`;
    return [{ name, m: this.target(ref), cut: s.refCut, tone: s.refTone ?? this.app.state.tone }, ...s.extras.map((e) => this.extra(e))];
  }

  /** How many of them the view in use shows: all, one, or none. */
  private showing(): number {
    const view = this.s.view;
    // Two of the views show the person's own model only.
    if (view === 'rise' || view === 'own') return 0;
    return SHOWS_ALL.includes(view) ? 1 + this.s.extras.length : 1;
  }

  caption(): string[] {
    const s = this.s;
    const u = this.app.state.unit;
    const say = (m: Measurement) => t`${len(m.length, u)} long, ${len(m.girth, u)} around`;
    if (s.view === 'rise') return [t`Flaccid ${say(s.sizes.flaccid)}`, t`Erect ${say(s.sizes.erect)}`];
    if (s.view === 'own') {
      const mine = s.sizes[s.firmness];
      const seen = sight(mine.length, pointing(s.firmness, s.angle));
      return [t`You, ${STATE[s.firmness]}: ${say(mine)}`, t`Looking down, it looks ${len(seen.looks, u)} long`];
    }
    return [
      t`You, ${STATE[s.firmness]}: ${say(s.sizes[s.firmness])}`,
      ...this.onShow().map((x) => `${x.name}: ${say(x.m)}`),
    ];
  }

  // ── Flaccid to erect: one loop is rise, hold, fall, hold ────────────────

  private play(): void {
    if (this.playing) return;
    this.playing = true;
    this.scrub.play.textContent = t('Pause');
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private pause(): void {
    this.playing = false;
    this.scrub.play.textContent = t('Play');
    cancelAnimationFrame(this.frame);
  }

  private readonly tick = (now: number): void => {
    if (!this.playing) return;
    this.clock = (this.clock + Math.min(0.1, (now - this.last) / 1000)) % (RISE + HOLD + FALL + REST);
    this.last = now;
    const c = this.clock;
    this.setStage(c < RISE ? c / RISE : c < RISE + HOLD ? 1 : c < RISE + HOLD + FALL ? 1 - (c - RISE - HOLD) / FALL : 0);
    this.frame = requestAnimationFrame(this.tick);
  };

  private setStage(t: number): void {
    this.stage = t;
    this.exhibit?.setRise(t);
    this.scrub.range.value = String(Math.round(t * 100));
    const s = this.s.sizes;
    const u = this.app.state.unit;
    const length = s.flaccid.length + (s.erect.length - s.flaccid.length) * t;
    const girth = s.flaccid.girth + (s.erect.girth - s.flaccid.girth) * t;
    this.scrub.out.textContent = `${len(length, u)} long, ${len(girth, u)} around`;
  }

  private reference(): Reference {
    return resolveReference(this.s.study, this.s.firmness);
  }

  /** What the second model is: the study's average, or the size typed in. */
  private target(ref: Reference): Measurement {
    return this.s.compare === 'custom'
      ? this.s.custom[this.s.firmness]
      : { length: ref.length.mean, girth: ref.girth.mean };
  }

  mount(panel: HTMLElement): void {
    this.root = panel;
    panel.innerHTML = `
      <section class="card" aria-labelledby="p-measure">
        <span class="tab-name" hidden>You</span>
        <div class="card-head">
          <h2 id="p-measure">Your measurements</h2>
          <span class="tag" data-example>Example values</span>
        </div>
        <div class="seg" role="group" aria-label="State" data-firmness>
          <button type="button" data-v="erect">Erect</button>
          <button type="button" data-v="flaccid">Flaccid</button>
          <button type="button" data-v="stretched">Stretched</button>
        </div>
        <div class="fields" data-fields></div>
        <div class="seg" role="group" aria-label="Circumcision" data-cut>
          <button type="button" data-v="cut">Circumcised</button>
          <button type="button" data-v="uncut">Uncircumcised</button>
        </div>
        <div class="slides" data-fore hidden>
          <p class="fine">Length is measured to the tip of the head, not to the end of the foreskin.</p>
        </div>
        <div data-skin></div>
        <details class="more">
          <summary>Your shape</summary>
          <div class="slides" data-slides></div>
          <p class="fine">These change your model only. What you compare against stays straight and even.</p>
        </details>
        <div class="row-btns">
          <button type="button" class="btn btn-quiet" data-guide>Measure step by step</button>
          <button type="button" class="btn btn-quiet" data-photo>Measure from a photo</button>
        </div>
        <details class="more">
          <summary>How to measure so the comparison is fair</summary>
          <ul>
            <li><b>Length:</b> along the top, from the pubic bone to the tip. Press the ruler in until it meets bone, since that is how the clinic studies did it.</li>
            <li><b>Girth:</b> a soft tape or a strip of paper around the middle of the shaft.</li>
            <li><b>Stretched:</b> flaccid, pulled gently to its full length. It tracks erect length closely.</li>
            <li>Measure two or three times on different days and use the average.</li>
          </ul>
        </details>
      </section>

      <section class="card" aria-labelledby="p-ref">
        <span class="tab-name" hidden>Compare</span>
        <h2 id="p-ref">Compare against</h2>
        <div class="seg" role="group" aria-label="Compare against" data-compare>
          <button type="button" data-v="study">Study average</button>
          <button type="button" data-v="custom">Custom size</button>
        </div>
        <div class="fields" data-custom hidden></div>
        <p class="note" data-custom-note hidden>Percentiles, on their own tab, still come from a study:</p>
        <select data-study aria-label="Reference study"></select>
        <div class="study" data-meta></div>
        <div class="seg" role="group" aria-label="Whether the comparison is shown circumcised" data-ref-cut>
          <button type="button" data-v="cut">Circumcised</button>
          <button type="button" data-v="uncut">Uncircumcised</button>
        </div>
        <div data-ref-skin></div>
        <p class="fine">How the model you compare against is drawn. It need not match yours, and it changes no numbers.</p>
        <div data-extras></div>
      </section>

      <section class="card" aria-labelledby="p-diff">
        <span class="tab-name" hidden>Difference</span>
        <h2 id="p-diff">The difference</h2>
        <div class="cmp" data-cmp></div>
        <p class="fine" data-across></p>
        <p class="fine">Volume treats each as a cylinder: length × girth² ÷ 4π.</p>
        <div data-all hidden></div>
      </section>

      <section class="card" aria-labelledby="p-pct">
        <span class="tab-name" hidden>Percentile</span>
        <h2 id="p-pct">Where you fall</h2>
        <div class="pcts" data-pct></div>
        <button type="button" class="link" data-help>What do these numbers mean?</button>
      </section>

      <section class="card" aria-labelledby="p-in">
        <span class="tab-name" hidden>Inside view</span>
        <h2 id="p-in">Inside an average vagina</h2>
        <div class="fit"><span class="fit-main" data-in-main></span><span class="fit-sub" data-in-sub></span></div>
        <p class="pct-line" data-in-line></p>
        <div class="slides" data-in-depth></div>
        <button type="button" class="link" data-in-reset hidden>Back to the average depth</button>
        <h3 class="sub">Width</h3>
        <div class="chart" data-in-widths></div>
        <p class="pct-line" data-in-width></p>
        <ul class="facts" data-in-facts></ul>
        <p class="fine">
          A drawing, not a scan. The canal is shown straight and at its average resting depth, from MRI of
          ${CANAL.n} women aged 28 to 70 lying still and not aroused, which is the smallest it is. Real ones
          curve, differ a great deal from one woman to the next, and change with arousal and position. The
          shares assume a bell-shaped spread. Widths are side to side only, which is how they were measured:
          the vagina is wider than it is deep front to back, while a penis is close to round.
        </p>
        <button type="button" class="btn" data-in-show>Show the inside view</button>
      </section>

      <section class="card" aria-labelledby="p-own">
        <span class="tab-name" hidden>Your own view</span>
        <h2 id="p-own">From where you stand</h2>
        <dl class="study-figs" data-own></dl>
        <p class="pct-line" data-own-line></p>
        <div class="slides" data-own-slide></div>
        <p class="fine">
          This is geometry, not a study. It assumes your eyes are 70 cm above the base and 10 cm in front of it,
          as for a man of average height looking down; that a soft penis hangs 15° forward of straight down;
          and that nothing is in the way. A belly, or a pad of fat over the pubic bone, hides more.
        </p>
        <button type="button" class="btn" data-own-show>Show your own view</button>
      </section>

      <section class="card" aria-labelledby="p-grow">
        <h2 id="p-grow">Flaccid to erect</h2>
        <dl class="study-figs figs-3" data-grow></dl>
        <p class="pct-line" data-grow-kind></p>
        <p class="fine" data-grow-note></p>
        <p class="fine">
          “Grower” and “shower” are from one clinic's study of 274 men being seen for erection problems, about
          a quarter of whom were growers. They are labels, not a measure of anything that matters.
        </p>
        <button type="button" class="btn" data-watch>Watch the change</button>
      </section>

      <section class="card" aria-labelledby="p-fit">
        <h2 id="p-fit">Condom fit</h2>
        <div class="fit"><span class="fit-main" data-fit-label></span><span class="fit-sub" data-fit-range></span></div>
        <p class="fine" data-fit-note></p>
      </section>

      <section class="card" aria-labelledby="p-like">
        <span class="tab-name" hidden>Objects</span>
        <h2 id="p-like">Closest everyday objects</h2>
        <div class="likes" data-like></div>
        <div class="like">
          <span class="like-title">The toilet roll test</span>
          <p class="like-main"><b data-tube-says></b></p>
          <p class="fine" data-tube-note></p>
        </div>
        <p class="fine">Sizes are the standard ones where there is a standard (batteries, balls, bank cards, banknotes, discs) and typical ones otherwise.</p>
      </section>`;

    this.saved = new SavedCard({
      id: 'p-saved',
      onSave: (name) =>
        this.app.update((s) => {
          s.saved.push({
            id: newId(),
            name,
            at: Date.now(),
            mode: 'penis',
            penis: structuredClone({ sizes: s.penis.sizes, cut: s.penis.cut, shape: s.penis.shape }),
          });
        }),
      onUse: (id) =>
        this.app.update((s) => {
          const e = s.saved.find((x) => x.id === id)?.penis;
          if (!e) return;
          Object.assign(s.penis, structuredClone({ sizes: e.sizes, cut: e.cut, shape: e.shape }), { edited: true });
        }),
      onCompare: (id) =>
        this.app.update((s) => {
          const e = s.saved.find((x) => x.id === id);
          if (!e?.penis) return;
          s.penis.custom = structuredClone(e.penis.sizes);
          s.penis.customLabel = e.name;
          s.penis.compare = 'custom';
          // A saved set says whether it was circumcised: show it as it was.
          s.penis.refCut = e.penis.cut;
        }),
      onDelete: (id) => this.app.update((s) => (s.saved = s.saved.filter((x) => x.id !== id))),
      onShare: (id) => {
        const e = this.app.state.saved.find((x) => x.id === id);
        if (e) shareSaved(e);
      },
      onSummary: () => this.app.summary(),
      onExport: () => this.app.exportSaved(),
      onImport: () =>
        openCodeIn({
          onSet: (saved) => this.app.update((s) => s.saved.push(saved)),
          onAll: (state) => this.app.restore(state),
        }),
    });
    panel.append(this.saved.el);

    const setMine = (key: keyof Measurement) => (cm: number) =>
      this.app.update((s) => {
        const f = s.penis.firmness;
        s.penis.sizes[f] = { ...s.penis.sizes[f], [key]: clamp(cm, LIMITS[f][key]) };
        s.penis.edited = true;
      });
    const setCustom = (key: keyof Measurement) => (cm: number) =>
      this.app.update((s) => {
        const f = s.penis.firmness;
        s.penis.custom[f] = { ...s.penis.custom[f], [key]: clamp(cm, LIMITS[f][key]) };
        s.penis.customLabel = null;
      });
    this.fields = {
      length: new SizeField({ id: 'p-len', label: 'Length', tone: 'you', onInput: setMine('length') }),
      girth: new SizeField({ id: 'p-girth', label: 'Girth', soft: 'around the middle', tone: 'you', onInput: setMine('girth') }),
      refLength: new SizeField({ id: 'p-ref-len', label: 'Length', tone: 'ref', onInput: setCustom('length') }),
      refGirth: new SizeField({ id: 'p-ref-girth', label: 'Girth', tone: 'ref', onInput: setCustom('girth') }),
    };
    this.q('[data-fields]').append(this.fields.length.el, this.fields.girth.el);

    const setShape = (key: 'curve' | 'side' | 'taper') => (v: number) =>
      this.app.update((s) => (s.penis.shape = { ...s.penis.shape, [key]: v }));
    const bent = (v: number, minus: (deg: number) => string, plus: (deg: number) => string) =>
      v === 0 ? t('straight') : v > 0 ? plus(Math.abs(v)) : minus(Math.abs(v));
    this.slides = {
      curve: new Slide({ id: 'p-curve', label: 'Curve', min: -40, max: 40, step: 1, left: 'down', right: 'up', say: (v) => bent(v, (d) => t`${d}° down`, (d) => t`${d}° up`), onInput: setShape('curve') }),
      side: new Slide({ id: 'p-side', label: 'Sideways', min: -30, max: 30, step: 1, left: 'left', right: 'right', say: (v) => bent(v, (d) => t`${d}° left`, (d) => t`${d}° right`), onInput: setShape('side') }),
      taper: new Slide({
        id: 'p-taper',
        label: 'Thickness',
        min: -1,
        max: 1,
        step: 0.1,
        left: 'thicker base',
        right: 'thicker tip',
        say: (v) => (v === 0 ? t('even') : v > 0 ? t`tip ${Math.round(Math.abs(v) * 14)}% thicker` : t`base ${Math.round(Math.abs(v) * 14)}% thicker`),
        onInput: setShape('taper'),
      }),
      fore: new Slide({
        id: 'p-fore',
        label: 'Foreskin',
        min: 0,
        max: 1,
        step: 0.05,
        left: 'covering',
        right: 'drawn back',
        say: (v) => (v <= 0 ? t('covers the head') : v >= 1 ? t('drawn right back') : t`${Math.round(v * 100)}% drawn back`),
        onInput: (v) => this.app.update((st) => (st.penis.fore = v)),
      }),
      depth: new Slide({
        id: 'p-depth',
        label: 'Depth to compare with',
        min: DEPTH_LIMITS[0],
        max: DEPTH_LIMITS[1],
        step: 0.1,
        left: 'shallower',
        right: 'deeper',
        say: (v) => (Math.abs(v - CANAL.back.mean) < 0.05 ? t`${len(v, this.app.state.unit)}, the average` : len(v, this.app.state.unit)),
        onInput: (v) => this.app.update((st) => (st.penis.depth = Math.abs(v - CANAL.back.mean) < 0.05 ? null : v)),
      }),
      angle: new Slide({
        id: 'p-angle',
        label: 'Which way it points when erect',
        min: -30,
        max: 70,
        step: 5,
        left: 'down',
        right: 'up',
        say: (v) => (v === 0 ? t('level') : v > 0 ? t`${Math.abs(v)}° above level` : t`${Math.abs(v)}° below level`),
        onInput: (v) => this.app.update((st) => (st.penis.angle = v)),
      }),
    };
    this.q('[data-slides]').append(this.slides.curve.el, this.slides.side.el, this.slides.taper.el);
    this.q('[data-fore]').prepend(this.slides.fore.el);
    this.q('[data-own-slide]').append(this.slides.angle.el);
    this.q('[data-in-depth]').append(this.slides.depth.el);
    this.q('[data-in-reset]').addEventListener('click', () => this.app.update((st) => (st.penis.depth = null)));
    this.q('[data-own-show]').addEventListener('click', () => this.setView('own'));
    this.q('[data-guide]').addEventListener('click', () => openGuide(this.guide(), this.app.state.unit));
    this.q('[data-photo]').addEventListener('click', () =>
      openPhotoMeasure(this.app.state.unit, (r) =>
        this.app.update((s) => {
          const f = s.penis.firmness;
          const next = { ...s.penis.sizes[f], length: clamp(r.length, LIMITS[f].length) };
          if (r.girth !== undefined) next.girth = clamp(r.girth, LIMITS[f].girth);
          s.penis.sizes[f] = next;
          s.penis.edited = true;
        }),
      ),
    );
    this.q('[data-watch]').addEventListener('click', () => this.setView('rise'));
    this.q('[data-in-show]').addEventListener('click', () => this.setView('inside'));
    this.q('[data-custom]').append(
      this.fields.refLength.el,
      this.fields.refGirth.el,
      presetRow((z) =>
        this.app.update((s) => {
          const f = s.penis.firmness;
          const ref = resolveReference(s.penis.study, f);
          s.penis.custom[f] = {
            length: clamp(ref.length.mean + z * ref.length.sd, LIMITS[f].length),
            girth: clamp(ref.girth.mean + z * ref.girth.sd, LIMITS[f].girth),
          };
          s.penis.customLabel = null;
        }),
      ),
    );

    pick(this.q('[data-firmness]'), (v) =>
      this.app.update((s) => {
        s.penis.firmness = v as Firmness;
        // The inside view has no meaning soft, so leaving the erect numbers leaves it too.
        if (s.penis.view === 'inside' && v !== 'erect') s.penis.view = 'side';
      }),
    );
    pick(this.q('[data-cut]'), (v) => this.app.update((s) => (s.penis.cut = v === 'cut')));
    pick(this.q('[data-ref-cut]'), (v) => this.app.update((s) => (s.penis.refCut = v === 'cut')));

    const change = (id: string, with_: (e: PenisExtra, s: App['state']) => void) =>
      this.app.update((s) => {
        const e = s.penis.extras.find((x) => x.id === id);
        if (e) with_(e, s);
      });
    this.extras = new ExtrasList({
      note: t('Up to six comparisons in all. Side by side, Stacked and Cross-section show every one; the other views show one, picked from the list at the top of the models.'),
      onAdd: () =>
        this.app.update((s) => {
          const p = s.penis;
          if (p.extras.length >= MOST_EXTRAS) return;
          // Start on a study that is not already on show, if there is one left.
          const taken = new Set([p.compare === 'study' ? p.study : '', ...p.extras.filter((e) => e.kind === 'study').map((e) => e.study)]);
          const next = STUDIES.find((st) => !taken.has(st.id) && supports(st, p.firmness)) ?? STUDIES[0];
          p.extras.push({ id: newId(), kind: 'study', study: next.id, sizes: structuredClone(p.custom), label: null, cut: p.refCut, tone: null });
        }),
      onRemove: (id) =>
        this.app.update((s) => {
          s.penis.extras = s.penis.extras.filter((e) => e.id !== id);
          // If it was the one shown in the views of a pair, the main comparison takes its place.
          if (s.penis.beside === id) s.penis.beside = null;
        }),
      onChoose: (id, choice) =>
        change(id, (e, s) => {
          if (choice.startsWith('study:')) {
            e.kind = 'study';
            e.study = choice.slice(6);
            e.label = null;
          } else if (choice.startsWith('saved:')) {
            const set = s.saved.find((x) => x.id === choice.slice(6))?.penis;
            if (!set) return;
            e.kind = 'custom';
            e.sizes = structuredClone(set.sizes);
            e.label = s.saved.find((x) => x.id === choice.slice(6))!.name;
            e.cut = set.cut;
          } else if (choice === 'custom' && e.kind === 'study') {
            // Start from the average it was showing, so that nothing jumps.
            for (const f of ['erect', 'flaccid', 'stretched'] as Firmness[]) {
              const ref = resolveReference(e.study, f);
              e.sizes[f] = { length: clamp(ref.length.mean, LIMITS[f].length), girth: clamp(ref.girth.mean, LIMITS[f].girth) };
            }
            e.kind = 'custom';
            e.label = null;
          }
        }),
      onField: (id, key, cm) =>
        change(id, (e, s) => {
          const f = s.penis.firmness;
          const k = key as keyof Measurement;
          e.sizes[f] = { ...e.sizes[f], [k]: clamp(cm, LIMITS[f][k]) };
          e.label = null;
        }),
      onCut: (id, cut) => change(id, (e) => (e.cut = cut)),
      onTone: (id, tone) => change(id, (e) => (e.tone = tone)),
    });
    this.q('[data-extras]').append(this.extras.el);

    // Each model has a skin tone of its own. One that has not been given one takes yours.
    this.tones = {
      mine: new TonePicker((tone) => this.app.update((s) => (s.tone = tone))),
      ref: new TonePicker((tone) => this.app.update((s) => (s.penis.refTone = tone))),
    };
    pick(this.q('[data-compare]'), (v) => this.app.update((s) => (s.penis.compare = v as Compare)));
    const select = this.q<HTMLSelectElement>('[data-study]');
    select.addEventListener('change', () => this.app.update((s) => (s.penis.study = select.value)));

    // The button under an everyday object stands it beside the models, or takes it away again.
    this.q('[data-like]').addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-show]')?.dataset.show;
      if (id) this.app.update((s) => (s.prop = s.prop === id ? null : id));
    });

    // The cards are written in English: put them into the language in use, before anything is drawn into them.
    translateDom(panel);
    // These are already in it: each swatch names itself by its place in the row.
    this.q('[data-skin]').append(this.tones.mine.el);
    this.q('[data-ref-skin]').append(this.tones.ref.el);
  }

  /** The rows of further comparisons, and the table that sets every comparison beside yours. */
  private renderExtras(versus: Versus[]): void {
    const s = this.s;
    const u = this.app.state.unit;
    const f = s.firmness;
    const limits = LIMITS[f];
    const sets = this.app.state.saved.filter((e) => e.mode === 'penis' && e.penis);
    const choices: ExtraChoices[] = [
      ...studyGroups().map((g) => ({
        heading: g.heading,
        items: g.studies.map((st) => {
          const ok = supports(st, f);
          return { value: `study:${st.id}`, label: (st.short ?? `${st.label} · ${st.region}`) + (ok ? '' : ` ${t`(no ${STATE[f]} data)`}`), disabled: !ok };
        }),
      })),
      ...(sets.length ? [{ heading: t('Saved sets'), items: sets.map((e) => ({ value: `saved:${e.id}`, label: e.name })) }] : []),
      { heading: t('Your own numbers'), items: [{ value: 'custom', label: t('Custom size') }] },
    ];
    const rows: ExtraRow[] = s.extras.map((e, i) => {
      const x = versus[i + 1];
      if (e.kind === 'study') {
        return { id: e.id, choice: `study:${e.study}`, says: t`${len(x.m.length, u)} long, ${len(x.m.girth, u)} around`, cut: e.cut, tone: x.tone };
      }
      return {
        id: e.id,
        choice: e.label ? 'kept' : 'custom',
        kept: e.label ?? undefined,
        fields: [
          { key: 'length', label: t('Length'), value: x.m.length, limits: limits.length },
          { key: 'girth', label: t('Girth'), value: x.m.girth, limits: limits.girth },
        ],
        cut: e.cut,
        tone: x.tone,
      };
    });
    this.extras.update(rows, choices, u, s.extras.length < MOST_EXTRAS);

    const all = this.q('[data-all]');
    all.hidden = s.extras.length === 0;
    if (all.hidden) return;
    const me = s.sizes[f];
    all.innerHTML = `
      <h3 class="sub">${t('Every comparison')}</h3>
      <table class="all">
        <thead><tr><th></th><th scope="col">${t('Length')}</th><th scope="col">${t('Girth')}</th></tr></thead>
        <tbody>${versus
          .map(
            (x, i) =>
              `<tr><th scope="row"><i class="sw sw-ref${i ? i + 1 : ''}"></i>${escapeHtml(x.name)}</th><td>${len(x.m.length, u)}<small>${signedLen(me.length - x.m.length, u)}</small></td><td>${len(x.m.girth, u)}<small>${signedLen(me.girth - x.m.girth, u)}</small></td></tr>`,
          )
          .join('')}</tbody>
      </table>
      <p class="fine">${t('The small figure is how much bigger or smaller yours is.')}</p>`;
  }

  private q<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  render(): void {
    const s = this.s;
    const u = this.app.state.unit;
    const ref = this.reference();
    const me = s.sizes[s.firmness];
    const target = this.target(ref);
    const custom = s.compare === 'custom';
    const limits = LIMITS[s.firmness];

    mark(this.q('[data-firmness]'), s.firmness);
    mark(this.q('[data-compare]'), s.compare);
    mark(this.q('[data-cut]'), s.cut ? 'cut' : 'uncut');
    mark(this.q('[data-ref-cut]'), s.refCut ? 'cut' : 'uncut');
    const versus = this.versus();
    this.tones.mine.update(this.app.state.tone);
    this.tones.ref.update(versus[0].tone);
    // The foreskin control is for any model that has one, yours or not.
    this.q('[data-fore]').hidden = s.cut && versus.every((x) => x.cut);
    this.renderExtras(versus);
    this.slides.fore.update(s.fore);
    this.q('[data-example]').hidden = s.edited;
    this.q('[data-custom]').hidden = !custom;
    this.q('[data-custom-note]').hidden = !custom;

    this.fields.length.update({ value: me.length, limits: limits.length, unit: u });
    this.fields.girth.update({ value: me.girth, limits: limits.girth, unit: u });
    this.fields.refLength.update({ value: s.custom[s.firmness].length, limits: limits.length, unit: u });
    this.fields.refGirth.update({ value: s.custom[s.firmness].girth, limits: limits.girth, unit: u });
    this.slides.curve.update(s.shape.curve);
    this.slides.side.update(s.shape.side);
    this.slides.taper.update(s.shape.taper);
    this.slides.angle.update(s.angle);
    this.slides.depth.update(s.depth ?? CANAL.back.mean);

    this.q('[data-study]').innerHTML = studyGroups()
      .map(
        (g) =>
          `<optgroup label="${g.heading}">${g.studies
            .map((st) => {
              const ok = supports(st, s.firmness);
              // Under a review's own heading the region's name is enough.
              const name = st.short ?? `${st.label} · ${st.region}`;
              return `<option value="${st.id}"${ok ? '' : ' disabled'}${st.id === ref.study.id ? ' selected' : ''}>${name}${ok ? '' : ` ${t`(no ${STATE[s.firmness]} data)`}`}</option>`;
            })
            .join('')}</optgroup>`,
      )
      .join('');

    const wanted = studyById(s.study);
    // A pooled average is itself only known within a range; say so when the review gives one.
    const unsure = (what: 'length' | 'girth', ci?: [number, number]) =>
      !ci
        ? undefined
        : what === 'length'
          ? t`The average length is the review's best estimate: it puts the true figure between ${num(ci[0], u)} and ${len(ci[1], u)} (95% interval).`
          : t`The average girth is the review's best estimate: it puts the true figure between ${num(ci[0], u)} and ${len(ci[1], u)} (95% interval).`;
    this.q('[data-meta]').innerHTML = studyMeta({
      method: METHOD_LABEL[ref.study.method],
      methodClass: ref.study.method,
      population: ref.study.population,
      figures: [
        { label: t('Average length'), value: len(ref.length.mean, u), n: ref.length.n },
        { label: t('Average girth'), value: len(ref.girth.mean, u), n: ref.girth.n },
      ],
      notes: [
        wanted.id !== ref.study.id
          ? t`${wanted.label} has no ${STATE[s.firmness]} figures, so ${ref.study.label} is shown instead.`
          : undefined,
        ref.girth.note,
        unsure('length', ref.length.ci),
        unsure('girth', ref.girth.ci),
        ref.study.caveat,
      ],
    });

    const myVol = cylinderVolume(me.length, me.girth);
    const refVol = cylinderVolume(target.length, target.girth);
    this.q('[data-cmp]').innerHTML = differenceRows([
      { name: t('Length'), mine: me.length, theirs: target.length, show: (v) => len(v, u), delta: signedLen(me.length - target.length, u), pct: signedPct(percentDiff(me.length, target.length)) },
      { name: t('Girth'), mine: me.girth, theirs: target.girth, show: (v) => len(v, u), delta: signedLen(me.girth - target.girth, u), pct: signedPct(percentDiff(me.girth, target.girth)) },
      { name: t('Volume'), mine: myVol, theirs: refVol, show: (v) => vol(v, u), delta: signedVol(myVol - refVol, u), pct: signedPct(percentDiff(myVol, refVol)) },
    ]);

    // Girth goes round, so a difference in it shows as a third as much from side to side.
    this.q('[data-across]').textContent = t`Girth is the distance round. From side to side that is about ${len(me.girth / Math.PI, u)} for you and ${len(target.girth / Math.PI, u)} for the comparison, which is why a difference in girth looks smaller than its number.`;

    const borrowed = (b: boolean) => (b ? t`${sourceName(ref.study)} gives no spread, so Veale 2015's is used.` : undefined);
    renderPercentiles(
      this.q('[data-pct]'),
      [
        { name: t('Length'), line: (w) => t`Longer than ${w} in 100 men in this sample.`, value: me.length, mean: ref.length.mean, sd: ref.length.sd, estimate: ref.length.sdBorrowed, note: borrowed(ref.length.sdBorrowed) },
        { name: t('Girth'), line: (w) => t`Thicker than ${w} in 100 men in this sample.`, value: me.girth, mean: ref.girth.mean, sd: ref.girth.sd, estimate: ref.girth.sdBorrowed, note: borrowed(ref.girth.sdBorrowed) },
      ],
      u,
    );

    this.renderGrowth();
    this.renderInside();
    this.renderOwn();

    // Condoms are fitted to erect girth, whichever state is on screen.
    const fit = condomFit(s.sizes.erect.girth);
    this.q('[data-fit-label]').textContent = fit.label;
    this.q('[data-fit-range]').textContent = t`about ${fit.low} to ${fit.high} mm nominal width`;
    this.q('[data-fit-note]').textContent =
      t`From your erect girth of ${len(s.sizes.erect.girth, u)}. Nominal width is printed on the pack: it is the condom's width laid flat.` +
      ' ' +
      t('A condom should be slightly smaller round than you are, so this is a rule of thumb and brands differ. Length is rarely the issue; standard condoms are about 18 cm long and unroll only as far as needed.');

    // The everyday objects nearest to the numbers on screen, and whether it would go into a toilet roll's tube.
    const same = u === 'cm' ? 0.05 : 0.0127;
    const gap = (theirs: number, yours: number) => gapWords(len(Math.abs(theirs - yours), u), theirs - yours, same);
    renderLike(
      this.q('[data-like]'),
      [
        {
          title: t('Closest in length'),
          match: closest(PROPS, (x) => (x.rough ? undefined : x.height), me.length),
          size: (x) => t`${len(x.height, u)} long`,
          gap: (x) => gap(x.height, me.length),
        },
        {
          title: t('Closest in girth'),
          match: closest(PROPS, (x) => x.around, me.girth),
          size: (x) => t`${len(x.around!, u)} around`,
          gap: (x) => gap(x.around!, me.girth),
        },
      ],
      this.app.state.prop,
    );
    const tube = tubeFit(me.girth);
    this.q('[data-tube-says]').textContent =
      tube === 'fits' ? t('It would go into one.') : tube === 'close' ? t('A close call: it would go into the wider ones only.') : t('It would not go into one.');
    const [narrow, wide] = TUBE_INSIDE;
    this.q('[data-tube-note]').textContent =
      t`The cardboard tube of a toilet roll is usually ${num(narrow, u)} to ${len(wide, u)} across on the inside, which is ${num(narrow * Math.PI, u)} to ${len(wide * Math.PI, u)} around. Yours is ${len(me.girth, u)} around.` +
      ' ' +
      t('Tubes have no standard size, so this is a party trick and not a measurement.');

    const mine = this.app.state.saved.filter((e) => e.mode === 'penis' && e.penis);
    const over = historyOf(mine);
    this.saved.update(
      [...mine]
        .sort((a, b) => b.at - a.at)
        .map((e) => ({
          id: e.id,
          name: e.name,
          at: e.at,
          summary: t`${len(e.penis!.sizes[s.firmness].length, u)} long, ${len(e.penis!.sizes[s.firmness].girth, u)} around, ${STATE[s.firmness]}`,
        })),
      over && {
        name: over[0].name,
        times: over.map((e) => e.at),
        tracks: [
          { label: t('Length'), slot: 1, values: over.map((e) => e.penis!.sizes[s.firmness].length) },
          { label: t('Girth'), slot: 2, values: over.map((e) => e.penis!.sizes[s.firmness].girth) },
        ],
      },
      u,
    );

    this.exhibit?.set({
      user: me,
      refs: versus.map((x) => ({ ...x.m, cut: x.cut, tone: x.tone })),
      lead: this.lead(),
      shape: s.shape,
      firmness: s.firmness,
      cut: s.cut,
      fore: s.fore,
      unit: u,
      view: s.view,
      tone: this.app.state.tone,
      rise: { soft: s.sizes.flaccid, hard: s.sizes.erect },
      angle: pointing(s.firmness, s.angle),
      depth: s.depth,
    });

    // The play control belongs to one view. It starts by itself unless motion is unwelcome.
    const rising = s.view === 'rise';
    this.scrub.box.hidden = !rising;
    if (!rising) {
      this.pause();
    } else {
      this.setStage(this.stage);
      if (!this.wasRising && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.play();
    }
    this.wasRising = rising;
  }

  private wasRising = false;

  /** The steps for measuring in the state that is on screen, each writing its number as it goes. */
  private guide(): GuideStep[] {
    const f = this.s.firmness;
    const field = (key: keyof Measurement, label: string) => ({
      label,
      get: () => this.app.state.penis.sizes[f][key],
      set: (cm: number) =>
        this.app.update((s) => {
          s.penis.sizes[f] = { ...s.penis.sizes[f], [key]: cm };
          s.penis.edited = true;
        }),
      limits: LIMITS[f][key],
    });
    const when = {
      erect: t('Measure fully erect: a partial erection gives a smaller number than the studies you are comparing with.'),
      flaccid: t('Measure soft, straight after undressing in a warm room. Cold, exercise and nerves all shorten it for a while.'),
      stretched: t('Measure soft, drawn out to its full length. It follows erect length closely, which is why clinics use it.'),
    }[f];
    return [
      {
        title: t('Before you start'),
        art: ART.tools,
        text: `${t('Stand up. Use a firm ruler for length and a soft tape, or a strip of paper you then lay on the ruler, for girth.')} ${when}`,
      },
      {
        title: f === 'stretched' ? t('Stretched length') : t('Length'),
        art: f === 'stretched' ? ART.stretch : ART.length,
        text:
          (f === 'stretched' ? `${t('Hold it by the head and draw it out level, gently, as far as it goes without pain.')} ` : '') +
          t('Lay the ruler along the top. Press its end in against the pubic bone until it stops, and read where the tip ends.') +
          ' ' +
          t('Pressing in matters: the clinic studies did it, and it leaves out the pad of fat there, which differs from man to man.'),
        field: field('length', t('Length')),
      },
      {
        title: t('Girth'),
        art: ART.girth,
        text:
          (f === 'stretched' ? `${t('Let go first: girth is taken soft, not stretched.')} ` : '') +
          t('Wrap the tape once around the middle of the shaft, snug but not tight, and read where it meets itself.'),
        field: field('girth', t('Girth')),
      },
      {
        title: t('Do it again another day'),
        art: ART.tools,
        text: t('Size changes with temperature, time of day and how aroused you are. Measure on two or three different days and use the average.'),
      },
    ];
  }

  /** The person's erect length against the resting depth of the vagina, whichever state is on screen. */
  private renderInside(): void {
    const u = this.app.state.unit;
    const length = this.s.sizes.erect.length;
    // The average depth, unless the person has set one of their own.
    const own = this.s.depth !== null;
    const depth = this.s.depth ?? CANAL.back.mean;
    const fit = insideFit(length, depth);
    const cervix = CANAL.front.mean;
    const of100 = (p: number) => share(p, Math.round(p));
    const span = (r: [number, number]) => t`${num(r[0], u)} to ${len(r[1], u)}`;

    const longer = fit.spare > 0.05;
    const level = !longer && fit.short <= 0.05;
    this.q('[data-in-main]').textContent = longer
      ? t`${len(fit.spare, u)} to spare`
      : level
        ? t('A full fit')
        : t`${len(fit.short, u)} short`;
    this.q('[data-in-sub]').textContent = own
      ? longer
        ? t('longer than the depth you chose')
        : level
          ? t('as long as the depth you chose')
          : t('of the depth you chose')
      : longer
        ? t('longer than the average vagina is deep')
        : level
          ? t('as long as the average vagina is deep')
          : t('of the deepest point, at rest');
    this.q('#p-in').textContent = own ? t('Inside a vagina of your chosen depth') : t('Inside an average vagina');
    this.q('[data-in-reset]').hidden = !own;

    // The comparison model gets the same sentence, so the two can be read against each other.
    const erect = resolveReference(this.s.study, 'erect');
    const other =
      this.s.compare === 'custom'
        ? { name: this.s.customLabel ?? t('the custom size'), length: this.s.custom.erect.length }
        : { name: t`the ${erect.study.label} average`, length: erect.length.mean };
    const theirs = insideFit(other.length, depth);
    const who = other.name;
    const beside =
      theirs.spare > 0.05
        ? t`For comparison, ${who} (${len(other.length, u)}) has ${len(theirs.spare, u)} to spare.`
        : theirs.short > 0.05
          ? t`For comparison, ${who} (${len(other.length, u)}) stops ${len(theirs.short, u)} short.`
          : t`For comparison, ${who} (${len(other.length, u)}) just reaches it.`;

    this.q('[data-in-line]').textContent =
      (own
        ? t`Erect, you are ${len(length, u)} long, against the depth of ${len(depth, u)} you chose. An average vagina at rest is ${len(CANAL.back.mean, u)} deep, and ${of100(depthShare(depth))} in 100 women are shallower than your choice.`
        : t`Erect, you are ${len(length, u)} long. An average vagina at rest is ${len(depth, u)} to its deepest point, with the cervix ${len(cervix, u)} in. Your length covers the whole resting depth of ${of100(fit.coversDepth)} in 100 women and reaches the cervix in ${of100(fit.coversCervix)} in 100.`) +
      ' ' +
      beside;

    this.q('[data-in-facts]').innerHTML = `
      <li>${t`<b>It is not a fixed size.</b> It lengthens with arousal, and measured with a probe, depth ran from ${span(CANAL.probed)} across 39 women.`}</li>
      <li>${t`<b>It fits what is inside it.</b> At rest it is ${span(CANAL.restWidth)} across; filled, casts measured ${span(CANAL.filledWidth)}.`}</li>
      <li>${t('<b>Nerve fibres are densest near the entrance</b> and thin out deeper in.')}</li>`;
    this.q('[data-in-show]').hidden = this.s.view === 'inside';

    // Girth, as a width, against the two ranges that were measured.
    const girth = this.s.sizes.erect.girth;
    const otherGirth = this.s.compare === 'custom' ? this.s.custom.erect.girth : erect.girth.mean;
    const mine = widthFit(girth);
    renderWidths(this.q('[data-in-widths]'), {
      mine: mine.across,
      theirs: widthFit(otherGirth).across,
      theirsName: this.s.compare === 'custom' ? t('comparison') : t('average'),
      rest: CANAL.restWidth,
      filled: CANAL.filledWidth,
      unit: u,
    });
    const verdict = {
      under: t('narrower than the vagina is at rest'),
      rest: t('about as wide as the vagina is at rest'),
      between: t('wider than the vagina is at rest, and narrower than it measured when filled'),
      filled: t('as wide as the vagina measured when filled'),
      over: t('wider than the widest of the casts'),
    }[mine.where];
    this.q('[data-in-width]').textContent =
      t`Your erect girth of ${len(girth, u)} makes you ${len(mine.across, u)} across: ${verdict}. At rest it measured ${span(CANAL.restWidth)} across; filled with casting material, ${span(CANAL.filledWidth)}.`;
  }

  /** How much of his own length a man sees looking down, soft and erect. */
  private renderOwn(): void {
    const s = this.s;
    const u = this.app.state.unit;
    const soft = sight(s.sizes.flaccid.length, pointing('flaccid', s.angle));
    const hard = sight(s.sizes.erect.length, pointing('erect', s.angle));
    const pct = (r: number) => `${Math.round(r * 100)}%`;
    this.q('[data-own]').innerHTML = `
      <div><dt>${t('Flaccid')}</dt><dd>${t`looks ${len(soft.looks, u)}`}<small> ${t`of ${len(s.sizes.flaccid.length, u)}: ${pct(soft.ratio)}`}</small></dd></div>
      <div><dt>${t('Erect')}</dt><dd>${t`looks ${len(hard.looks, u)}`}<small> ${t`of ${len(s.sizes.erect.length, u)}: ${pct(hard.ratio)}`}</small></dd></div>`;
    this.q('[data-own-line]').textContent = t('Looking down, you see your own from nearly end-on, so it looks shorter than it is, most of all when soft. Everyone else’s you see from the side, at full length. That alone makes your own look smaller by comparison.');
    this.q('[data-own-show]').hidden = s.view === 'own';
  }

  /** How the person's own numbers change from soft to erect, beside the study's averages. */
  private renderGrowth(): void {
    const { flaccid, erect } = this.s.sizes;
    const u = this.app.state.unit;
    const grow = (a: number, b: number) => signedPct(percentDiff(b, a));
    const v0 = cylinderVolume(flaccid.length, flaccid.girth);
    const v1 = cylinderVolume(erect.length, erect.girth);
    const fig = (label: string, from: string, to: string, change: string) =>
      `<div><dt>${label}</dt><dd>${change}<small>${t`${from} to ${to}`}</small></dd></div>`;
    this.q('[data-grow]').innerHTML =
      fig(t('Length'), len(flaccid.length, u), len(erect.length, u), grow(flaccid.length, erect.length)) +
      fig(t('Girth'), len(flaccid.girth, u), len(erect.girth, u), grow(flaccid.girth, erect.girth)) +
      fig(t('Volume'), vol(v0, u), vol(v1, u), `×${fixed(v1 / v0, 1)}`);
    const soft = resolveReference(this.s.study, 'flaccid');
    const hard = resolveReference(this.s.study, 'erect');
    const g = growth(flaccid.length, erect.length);
    this.q('[data-grow-kind]').textContent = g.grower
      ? t`By one study's cut-off, a gain of ${len(GROWER_GAIN_CM, u)} or more, you are a grower: yours gains ${len(g.gain, u)}.`
      : t`By one study's cut-off, a gain of ${len(GROWER_GAIN_CM, u)} or more, you are a shower: yours gains ${len(g.gain, u)}.`;
    const same = soft.study.id === hard.study.id ? soft.study.label : 'Veale 2015';
    const a = soft.study.id === hard.study.id ? soft : resolveReference('veale2015', 'flaccid');
    const b = soft.study.id === hard.study.id ? hard : resolveReference('veale2015', 'erect');
    this.q('[data-grow-note]').textContent =
      t`Uses the numbers you entered for each state. For comparison, the ${same} averages go from ${len(a.length.mean, u)} to ${len(b.length.mean, u)} in length (${grow(a.length.mean, b.length.mean)}) and from ${len(a.girth.mean, u)} to ${len(b.girth.mean, u)} in girth (${grow(a.girth.mean, b.girth.mean)}).`;
  }

  summary(): SummarySection[] {
    const s = this.s;
    const u = this.app.state.unit;
    const ref = this.reference();
    const target = this.target(ref);
    const me = s.sizes[s.firmness];
    const say = (m: Measurement) => t`${len(m.length, u)} long, ${len(m.girth, u)} around`;
    const versus = s.compare === 'custom' ? (s.customLabel ?? t('Custom size')) : t`${ref.study.label} average`;
    const against = (mine: string, theirs: string, delta: string) => t`${mine} against ${theirs} (${delta})`;
    const place = (v: number, m: { mean: number; sd: number }) => t`${percentileLabel(percentile(v, m.mean, m.sd))} percentile`;
    const myVol = cylinderVolume(me.length, me.girth);
    const refVol = cylinderVolume(target.length, target.girth);
    const fit = condomFit(s.sizes.erect.girth);
    const g = growth(s.sizes.flaccid.length, s.sizes.erect.length);
    return [
      {
        title: t('Your measurements'),
        rows: [
          [t('Erect'), say(s.sizes.erect)],
          [t('Flaccid'), say(s.sizes.flaccid)],
          [t('Stretched'), say(s.sizes.stretched)],
          [t('Flaccid to erect'), t`${signedLen(g.gain, u)} in length`],
        ],
      },
      {
        title: t`Compared with ${versus}, ${STATE[s.firmness]}`,
        rows: [
          [t('Length'), against(len(me.length, u), len(target.length, u), signedLen(me.length - target.length, u))],
          [t('Girth'), against(len(me.girth, u), len(target.girth, u), signedLen(me.girth - target.girth, u))],
          [t('Volume'), against(vol(myVol, u), vol(refVol, u), signedPct(percentDiff(myVol, refVol)))],
        ],
      },
      // Whatever else stands beside it.
      ...(s.extras.length
        ? [{ title: t('Also compared with'), rows: this.versus().slice(1).map((x): [string, string] => [x.name, say(x.m)]) }]
        : []),
      {
        title: t`Where you fall in ${ref.study.label}`,
        rows: [
          [t('Length'), place(me.length, ref.length)],
          [t('Girth'), place(me.girth, ref.girth)],
        ],
        note: ref.study.population,
      },
      {
        title: t('Condom fit'),
        rows: [[fit.label, t`about ${fit.low} to ${fit.high} mm nominal width`]],
      },
    ];
  }

  sources(): Source[] {
    // Regional figures share their review's entry.
    return [...STUDIES.filter((st) => !st.group), ...CANAL_SOURCES, GROWER_SOURCE].map((st) => ({ title: st.title, cite: st.cite, url: st.url }));
  }

  smallPrint(): string {
    return t('Every size source measured adult men; the depths in the inside view were measured in adult women. Percentiles assume a bell-shaped spread around each study’s average, the same method the Veale nomograms use. This is for information, not diagnosis. If size is causing you distress or pain, a GP or urologist is the right person to ask.');
  }
}
