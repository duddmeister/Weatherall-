import {
  braSize,
  BUST_STUDIES,
  fromBraSize,
  resolveBust,
  UK_BANDS,
  UK_CUPS,
  VOLUME_CONTEXT,
  VOLUME_SAMPLE,
  type BustReference,
} from '../data/bust';
import { METHOD_LABEL } from '../data/studies';
import { fitAdvice, sisterSizes } from '../lib/fit';
import { closest } from '../lib/like';
import { logNormalPercentile, percentDiff, percentile, percentileLabel } from '../lib/stats';
import { len, signedLen, signedPct, signedVol, vol } from '../lib/units';
import { BUST_SHOWS_ALL, BUST_VIEWS, BustExhibit, type BustView } from '../scene/bust';
import { PROPS } from '../scene/props';
import { breastVolume, bustForVolume, sideTapes, sideVolumes, skewForSides, solveShape, type BustSize } from '../scene/torso-shape';
import { BUST_LIMITS, clamp, MOST_EXTRAS, type AppState, type BustExtra, type Compare } from '../state';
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
import { openGuide, type GuideStep } from '../ui/guide';
import { openCodeIn, shareSaved } from '../ui/codes';
import type { App, Compared, Mode, Source, SummarySection } from './mode';
import { t, translateDom } from '../i18n';

/** How short and how long one side's measurement can be, in centimetres. */
const SIDE_LIMITS: [number, number] = [25, 90];

/** The most a bust can be bigger than the ribcage under it, in centimetres: past this no body is being described. */
const MOST_APART = 70;

/** Keep a pair sensible: the bust is never smaller than the ribcage under it, nor impossibly bigger. */
function settle(size: BustSize, changed: keyof BustSize): BustSize {
  const under = clamp(size.under, BUST_LIMITS.under);
  let bust = clamp(size.bust, BUST_LIMITS.bust);
  if (bust < under) bust = changed === 'under' ? under : Math.max(bust, under);
  return { under, bust: Math.min(bust, under + MOST_APART) };
}

/** Something the person's own is compared against: what to call it, its size, and the skin tone of its model. */
interface Versus {
  name: string;
  size: BustSize;
  tone: string;
}

export class BustMode implements Mode {
  readonly id = 'bust';
  readonly label = t('Breasts');
  readonly views = BUST_VIEWS;
  readonly exhibit: BustExhibit | null;

  private root!: HTMLElement;
  private fields!: { under: SizeField; bust: SizeField; refUnder: SizeField; refBust: SizeField; left: SizeField; right: SizeField };
  private slides!: { skew: Slide; spread: Slide; sag: Slide; whatIf: Slide };
  /** The last "what if" worked out, kept so that dragging another control does not redo it. */
  private ifKey = '';
  private ifSize: BustSize = { under: 0, bust: 0 };
  private saved!: SavedCard;
  private extras!: ExtrasList;
  private tones!: { mine: TonePicker; ref: TonePicker };

  constructor(private readonly app: App) {
    this.exhibit = app.kit ? new BustExhibit(app.kit) : null;
  }

  private get s() {
    return this.app.state.bust;
  }

  view(): string {
    return this.s.view;
  }

  setView(id: string): void {
    this.app.update((s) => (s.bust.view = id as BustView));
  }

  hint(): string {
    // With more than one comparison, say so when the view can only show one of them.
    const only = this.choices() ? ` ${t('This view shows one comparison. Pick which from the list at the top.')}` : '';
    return t('Drag a breast to move it. Drag around to turn the view.') + only;
  }

  legend(): Compared[] {
    return this.onShow().map((x) => ({ name: escapeHtml(x.name), slot: x.slot }));
  }

  choices(): Compared[] | null {
    if (this.s.extras.length === 0 || this.showing() !== 1) return null;
    return this.versus().map((x, slot) => ({ name: escapeHtml(x.name), slot }));
  }

  choose(slot: number): void {
    this.app.update((s) => (s.bust.beside = slot > 0 ? (s.bust.extras[slot - 1]?.id ?? null) : null));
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

  /** Everything the person's own is being compared against, the main one first. */
  private versus(): Versus[] {
    const s = this.s;
    const ref = resolveBust(s.study);
    const name = s.compare === 'custom' ? (s.customLabel ?? t('Custom size')) : t`${ref.study.label} average`;
    return [{ name, size: this.target(ref), tone: s.refTone ?? this.app.state.tone }, ...s.extras.map((e) => this.extra(e))];
  }

  /** What one of the further comparisons comes to. */
  private extra(e: BustExtra): Versus {
    const tone = e.tone ?? this.app.state.tone;
    if (e.kind === 'custom') return { name: e.label ?? t('Custom size'), size: e.size, tone };
    const ref = resolveBust(e.study);
    return { name: t`${ref.study.label} average`, size: { under: ref.under.mean, bust: ref.bust.mean }, tone };
  }

  /** How many of them the view in use shows: all, or one. */
  private showing(): number {
    return BUST_SHOWS_ALL.includes(this.s.view) ? 1 + this.s.extras.length : 1;
  }

  caption(): string[] {
    const s = this.s;
    const u = this.app.state.unit;
    const say = (m: BustSize) => t`${len(m.under, u)} under-bust, ${len(m.bust, u)} bust`;
    return [
      t`You: ${say(s.size)}`,
      ...this.onShow().map((x) => `${x.name}: ${say(x.size)}`),
    ];
  }

  private target(ref: BustReference): BustSize {
    return this.s.compare === 'custom' ? this.s.custom : { under: ref.under.mean, bust: ref.bust.mean };
  }

  mount(panel: HTMLElement): void {
    this.root = panel;
    const sizePicker = (key: string) => `
      <div class="bra" data-bra="${key}">
        <span>Or pick a UK size</span>
        <select data-band aria-label="Band">${UK_BANDS.map((b) => `<option value="${b}">${b}</option>`).join('')}</select>
        <select data-cup aria-label="Cup">${UK_CUPS.map((c, i) => `<option value="${i}">${c}</option>`).join('')}</select>
      </div>`;
    panel.innerHTML = `
      <section class="card" aria-labelledby="b-measure">
        <span class="tab-name" hidden>You</span>
        <div class="card-head">
          <h2 id="b-measure">Your measurements</h2>
          <span class="tag" data-example>Example values</span>
        </div>
        <div class="fields" data-fields></div>
        ${sizePicker('mine')}
        <p class="fine" data-nearest></p>
        <div data-skin></div>
        <details class="more">
          <summary>Your shape</summary>
          <div class="slides" data-slides></div>
          <label class="look-row switch">
            <span>Measure each side for itself</span>
            <input type="checkbox" data-sides-on />
          </label>
          <div class="sides" data-side-box hidden>
            <div class="fields" data-side-fields></div>
            <p class="pct-line" data-sides-say></p>
            <p class="fine">
              For each side, hold the tape at the middle of your breastbone, take it over the fullest part of that
              breast and on round to the middle of your back. The two add up to your bust.
            </p>
          </div>
          <p class="fine">These change your model only. What you compare against stays even.</p>
        </details>
        <div class="row-btns">
          <button type="button" class="btn btn-quiet" data-guide>Measure step by step</button>
        </div>
        <details class="more">
          <summary>How to measure so the comparison is fair</summary>
          <ul>
            <li><b>Under-bust:</b> around the ribcage directly under the breasts, tape level and snug, after breathing out.</li>
            <li><b>Bust:</b> around the fullest part, tape level and not pulled tight. Without a bra, or in an unpadded one.</li>
            <li>Bra sizes differ from brand to brand, so two tape measurements say more than a label.</li>
          </ul>
        </details>
      </section>

      <section class="card" aria-labelledby="b-ref">
        <span class="tab-name" hidden>Compare</span>
        <h2 id="b-ref">Compare against</h2>
        <div class="seg" role="group" aria-label="Compare against" data-compare>
          <button type="button" data-v="study">Study average</button>
          <button type="button" data-v="custom">Custom size</button>
        </div>
        <div data-custom hidden>
          <div class="fields" data-custom-fields></div>
          ${sizePicker('custom')}
        </div>
        <p class="note" data-custom-note hidden>Percentiles, on their own tab, still come from a study:</p>
        <select data-study aria-label="Reference study"></select>
        <div class="study" data-meta></div>
        <div data-ref-skin></div>
        <div data-extras></div>
      </section>

      <section class="card" aria-labelledby="b-diff">
        <span class="tab-name" hidden>Difference</span>
        <h2 id="b-diff">The difference</h2>
        <div class="cmp" data-cmp></div>
        <div data-all hidden></div>
        <p class="fine" data-sides hidden></p>
        <p class="fine">
          Volume is the model's own estimate for one breast, worked out from the shape that fits your two
          measurements. It is a guide, not a measurement: real breasts of the same size differ in shape.
          The model is set so that the average tape measurements of the 97 soldiers in Coltman 2022 give
          about their average scanned volume (365 mL). For scale, 385 Turkish students averaged 407 mL a
          breast, and across 356 Australian women volumes ran from 48 to 3,100 mL.
        </p>
      </section>

      <section class="card" aria-labelledby="b-pct">
        <span class="tab-name" hidden>Percentile</span>
        <h2 id="b-pct">Where you fall</h2>
        <div class="pcts" data-pct></div>
        <button type="button" class="link" data-help>What do these numbers mean?</button>
      </section>

      <section class="card" aria-labelledby="b-fit">
        <h2 id="b-fit">Bra fit</h2>
        <div class="fit"><span class="fit-main" data-fit-size></span><span class="fit-sub" data-fit-sisters></span></div>
        <div class="bra" data-worn>
          <span>The size you wear</span>
          <select data-band aria-label="Band you wear"><option value="">Band</option>${UK_BANDS.map((b) => `<option value="${b}">${b}</option>`).join('')}</select>
          <select data-cup aria-label="Cup you wear"><option value="">Cup</option>${UK_CUPS.map((c, i) => `<option value="${i}">${c}</option>`).join('')}</select>
        </div>
        <p class="pct-line" data-fit-advice></p>
        <h3 class="sub">The same size elsewhere</h3>
        <dl class="sizes" data-fit-sizes></dl>
        <p class="fine">
          These are the usual chart equivalents of one size, not separate measurements. Japan sizes the cup for
          itself, a letter for every 2.5 cm, so its letter can differ from the others.
        </p>
        <p class="fine">UK sizes, read off the standard chart from your two measurements. Sister sizes hold the same cup volume on a different band. Brands cut differently, so treat this as where to start in a fitting room.</p>
      </section>

      <section class="card" aria-labelledby="b-if">
        <h2 id="b-if">What if</h2>
        <div class="slides" data-if-slide></div>
        <dl class="study-figs figs-3" data-if></dl>
        <p class="pct-line" data-if-line></p>
        <button type="button" class="btn" data-if-show>Show it beside you</button>
        <p class="fine">
          An estimate from the model, for curiosity and for conversations, not for deciding on surgery. It adds
          or removes the volume as natural breast on your own ribcage. An implant sits higher and rounder than
          that, a reduction also lifts, and surgeons choose by the width of the chest and the tissue there, not
          by volume alone. An implant's size in cc is the same number in mL.
        </p>
      </section>

      <section class="card" aria-labelledby="b-like">
        <span class="tab-name" hidden>Objects</span>
        <h2 id="b-like">Closest everyday objects</h2>
        <div class="likes" data-like></div>
        <p class="fine">
          For one breast, from the model's estimate of its volume. A can or a bottle is counted by what it holds,
          a ball by its own size. Sizes are the standard ones where there is a standard, and typical ones otherwise.
        </p>
      </section>`;

    this.saved = new SavedCard({
      id: 'b-saved',
      onSave: (name) =>
        this.app.update((s) => {
          s.saved.push({
            id: newId(),
            name,
            at: Date.now(),
            mode: 'bust',
            bust: structuredClone({ size: s.bust.size, form: s.bust.form }),
          });
        }),
      onUse: (id) =>
        this.app.update((s) => {
          const e = s.saved.find((x) => x.id === id)?.bust;
          if (!e) return;
          Object.assign(s.bust, structuredClone({ size: e.size, form: e.form }), { edited: true, sides: null });
        }),
      onCompare: (id) =>
        this.app.update((s) => {
          const e = s.saved.find((x) => x.id === id);
          if (!e?.bust) return;
          s.bust.custom = { ...e.bust.size };
          s.bust.customLabel = e.name;
          s.bust.compare = 'custom';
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

    const worn = this.q('[data-worn]');
    const wornBand = worn.querySelector<HTMLSelectElement>('[data-band]')!;
    const wornCup = worn.querySelector<HTMLSelectElement>('[data-cup]')!;
    const setWorn = () =>
      this.app.update((s) => {
        s.bust.worn =
          wornBand.value && wornCup.value ? { band: Number(wornBand.value), cup: Number(wornCup.value) } : null;
      });
    wornBand.addEventListener('change', setWorn);
    wornCup.addEventListener('change', setWorn);

    const setMine = (key: keyof BustSize) => (cm: number) =>
      this.app.update((s) => {
        this.resize(s, settle({ ...s.bust.size, [key]: cm }, key));
        s.bust.edited = true;
      });
    const setSide = (key: 'left' | 'right') => (cm: number) =>
      this.app.update((s) => {
        const now = s.bust.sides;
        if (!now) return;
        this.setSides(s, { ...now, [key]: clamp(cm, SIDE_LIMITS) });
        s.bust.edited = true;
      });
    const setCustom = (key: keyof BustSize) => (cm: number) =>
      this.app.update((s) => {
        s.bust.custom = settle({ ...s.bust.custom, [key]: cm }, key);
        s.bust.customLabel = null;
      });
    this.fields = {
      under: new SizeField({ id: 'b-under', label: 'Under-bust', soft: 'around the ribcage', tone: 'you', wide: true, onInput: setMine('under') }),
      bust: new SizeField({ id: 'b-bust', label: 'Bust', soft: 'around the fullest part', tone: 'you', wide: true, onInput: setMine('bust') }),
      refUnder: new SizeField({ id: 'b-ref-under', label: 'Under-bust', tone: 'ref', wide: true, onInput: setCustom('under') }),
      refBust: new SizeField({ id: 'b-ref-bust', label: 'Bust', tone: 'ref', wide: true, onInput: setCustom('bust') }),
      left: new SizeField({ id: 'b-left', label: 'Left side', tone: 'you', wide: true, onInput: setSide('left') }),
      right: new SizeField({ id: 'b-right', label: 'Right side', tone: 'you', wide: true, onInput: setSide('right') }),
    };
    this.q('[data-side-fields]').append(this.fields.left.el, this.fields.right.el);
    const sidesOn = this.q<HTMLInputElement>('[data-sides-on]');
    sidesOn.addEventListener('change', () =>
      this.app.update((s) => {
        if (!sidesOn.checked) {
          s.bust.sides = null;
          return;
        }
        // Start from what the model has now: its two sides as a tape would read them.
        const [left] = sideTapes(solveShape(s.bust.size, s.bust.form));
        const l = Math.round(left * 10) / 10;
        this.setSides(s, { left: l, right: s.bust.size.bust - l });
      }),
    );
    this.q('[data-fields]').append(this.fields.under.el, this.fields.bust.el);

    const setForm = (key: 'skew' | 'spread' | 'sag') => (v: number) =>
      this.app.update((s) => (s.bust.form = { ...s.bust.form, [key]: key === 'skew' ? v / 100 : v }));
    this.slides = {
      skew: new Slide({
        id: 'b-skew',
        label: 'Left and right',
        min: -30,
        max: 30,
        step: 1,
        left: 'right larger',
        right: 'left larger',
        say: (v) => (v === 0 ? t('the same') : v > 0 ? t`left ${Math.abs(v)}% larger` : t`right ${Math.abs(v)}% larger`),
        onInput: setForm('skew'),
      }),
      spread: new Slide({
        id: 'b-spread',
        label: 'Spacing',
        min: -1,
        max: 1,
        step: 0.1,
        left: 'closer together',
        right: 'wider apart',
        say: (v) => (v === 0 ? t('average') : v > 0 ? t('wider apart') : t('closer together')),
        onInput: setForm('spread'),
      }),
      sag: new Slide({
        id: 'b-sag',
        label: 'How they sit',
        min: -1,
        max: 1,
        step: 0.1,
        left: 'higher',
        right: 'lower',
        say: (v) => (v === 0 ? t('as usual for the size') : v > 0 ? t('lower') : t('higher')),
        onInput: setForm('sag'),
      }),
      whatIf: new Slide({
        id: 'b-if-by',
        label: 'Add or remove, each side',
        min: -600,
        max: 800,
        step: 25,
        left: 'remove',
        right: 'add',
        say: (v) => (v === 0 ? t('no change') : `${v > 0 ? '+' : '−'}${Math.abs(v)} mL`),
        onInput: (v) => this.app.update((s) => (s.bust.whatIf = v)),
      }),
    };
    this.q('[data-slides]').append(this.slides.skew.el, this.slides.spread.el, this.slides.sag.el);
    this.q('[data-if-slide]').append(this.slides.whatIf.el);
    this.q('[data-guide]').addEventListener('click', () => openGuide(this.guide(), this.app.state.unit));
    this.q('[data-if-show]').addEventListener('click', () =>
      this.app.update((s) => {
        const by = s.bust.whatIf;
        if (by === 0) return;
        s.bust.custom = { ...this.whatIf() };
        s.bust.customLabel = t`What if ${`${by > 0 ? '+' : '−'}${Math.abs(by)}`} mL`;
        s.bust.compare = 'custom';
      }),
    );
    this.q('[data-custom-fields]').append(
      this.fields.refUnder.el,
      this.fields.refBust.el,
      presetRow((z) =>
        this.app.update((s) => {
          const ref = resolveBust(s.bust.study);
          s.bust.custom = settle(
            { under: ref.under.mean + z * ref.under.sd, bust: ref.bust.mean + z * ref.bust.sd },
            'bust',
          );
          s.bust.customLabel = null;
        }),
      ),
    );

    pick(this.q('[data-compare]'), (v) => this.app.update((s) => (s.bust.compare = v as Compare)));

    const change = (id: string, with_: (e: BustExtra, s: AppState) => void) =>
      this.app.update((s) => {
        const e = s.bust.extras.find((x) => x.id === id);
        if (e) with_(e, s);
      });
    this.extras = new ExtrasList({
      note: t('Up to six comparisons in all. Side by side, Profile and From above show every one; the other views show one, picked from the list at the top of the models.'),
      onAdd: () =>
        this.app.update((s) => {
          const b = s.bust;
          if (b.extras.length >= MOST_EXTRAS) return;
          // Start on a study that is not already on show; once they all are, on a size to type.
          const taken = new Set([b.compare === 'study' ? b.study : '', ...b.extras.filter((e) => e.kind === 'study').map((e) => e.study)]);
          const next = BUST_STUDIES.find((st) => !taken.has(st.id));
          b.extras.push({ id: newId(), kind: next ? 'study' : 'custom', study: next?.id ?? b.study, size: { ...b.custom }, label: null, tone: null });
        }),
      onRemove: (id) =>
        this.app.update((s) => {
          s.bust.extras = s.bust.extras.filter((e) => e.id !== id);
          // If it was the one shown in the views of a pair, the main comparison takes its place.
          if (s.bust.beside === id) s.bust.beside = null;
        }),
      onChoose: (id, choice) =>
        change(id, (e, s) => {
          if (choice.startsWith('study:')) {
            e.kind = 'study';
            e.study = choice.slice(6);
            e.label = null;
          } else if (choice.startsWith('saved:')) {
            const set = s.saved.find((x) => x.id === choice.slice(6));
            if (!set?.bust) return;
            e.kind = 'custom';
            e.size = { ...set.bust.size };
            e.label = set.name;
          } else if (choice === 'custom' && e.kind === 'study') {
            // Start from the average it was showing, so that nothing jumps.
            const ref = resolveBust(e.study);
            e.size = settle({ under: ref.under.mean, bust: ref.bust.mean }, 'bust');
            e.kind = 'custom';
            e.label = null;
          }
        }),
      onField: (id, key, cm) =>
        change(id, (e) => {
          const k = key as keyof BustSize;
          e.size = settle({ ...e.size, [k]: cm }, k);
          e.label = null;
        }),
      onTone: (id, tone) => change(id, (e) => (e.tone = tone)),
    });
    this.q('[data-extras]').append(this.extras.el);

    // Each model has a skin tone of its own. One that has not been given one takes yours.
    this.tones = {
      mine: new TonePicker((tone) => this.app.update((s) => (s.tone = tone))),
      ref: new TonePicker((tone) => this.app.update((s) => (s.bust.refTone = tone))),
    };
    const select = this.q<HTMLSelectElement>('[data-study]');
    select.addEventListener('change', () => this.app.update((s) => (s.bust.study = select.value)));

    for (const key of ['mine', 'custom'] as const) {
      const box = this.q(`[data-bra="${key}"]`);
      const band = box.querySelector<HTMLSelectElement>('[data-band]')!;
      const cup = box.querySelector<HTMLSelectElement>('[data-cup]')!;
      const apply = () =>
        this.app.update((s) => {
          const size = settle(fromBraSize(Number(band.value), Number(cup.value)), 'bust');
          if (key === 'mine') {
            this.resize(s, size);
            s.bust.edited = true;
          } else {
            s.bust.custom = size;
            s.bust.customLabel = null;
          }
        });
      band.addEventListener('change', apply);
      cup.addEventListener('change', apply);
    }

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

  private q<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  render(): void {
    const s = this.s;
    const u = this.app.state.unit;
    const ref = resolveBust(s.study);
    const me = s.size;
    const target = this.target(ref);
    const custom = s.compare === 'custom';
    const versus = this.versus();
    this.renderExtras(versus);
    this.tones.mine.update(this.app.state.tone);
    this.tones.ref.update(versus[0].tone);

    mark(this.q('[data-compare]'), s.compare);
    this.q('[data-example]').hidden = s.edited;
    this.q('[data-custom]').hidden = !custom;
    this.q('[data-custom-note]').hidden = !custom;

    this.fields.under.update({ value: me.under, limits: BUST_LIMITS.under, unit: u });
    this.fields.bust.update({ value: me.bust, limits: BUST_LIMITS.bust, unit: u });
    this.fields.refUnder.update({ value: s.custom.under, limits: BUST_LIMITS.under, unit: u });
    this.fields.refBust.update({ value: s.custom.bust, limits: BUST_LIMITS.bust, unit: u });
    this.slides.skew.update(Math.round(s.form.skew * 100));
    this.slides.spread.update(s.form.spread);
    this.slides.sag.update(s.form.sag ?? 0);

    // With each side measured, the difference between them is worked out, not set by hand.
    const halves = s.sides;
    this.q<HTMLInputElement>('[data-sides-on]').checked = halves !== null;
    this.q('[data-side-box]').hidden = halves === null;
    this.slides.skew.el.hidden = halves !== null;
    if (halves) {
      this.fields.left.update({ value: halves.left, limits: SIDE_LIMITS, unit: u });
      this.fields.right.update({ value: halves.right, limits: SIDE_LIMITS, unit: u });
      const by = Math.round(Math.abs(s.form.skew) * 100);
      this.q('[data-sides-say]').textContent =
        by === 0
          ? t('By these, the two sides are the same size.')
          : s.form.skew > 0
            ? t`By these, your left is about ${by}% larger than your right.`
            : t`By these, your right is about ${by}% larger than your left.`;
    }
    this.slides.whatIf.update(s.whatIf);
    this.renderWhatIf();

    const mine = braSize(me.under, me.bust);
    const theirs = braSize(target.under, target.bust);
    const show = (key: string, size: typeof mine) => {
      const box = this.q(`[data-bra="${key}"]`);
      const band = box.querySelector<HTMLSelectElement>('[data-band]')!;
      const cup = box.querySelector<HTMLSelectElement>('[data-cup]')!;
      if (document.activeElement !== band) band.value = String(size.band);
      if (document.activeElement !== cup) cup.value = String(size.cup);
    };
    show('mine', mine);
    show('custom', braSize(s.custom.under, s.custom.bust));
    const sizes = (b: typeof mine) => `UK ${b.uk}, US ${b.us}, EU ${b.eu}`;
    this.q('[data-nearest]').textContent = t`Nearest sizes for you: ${sizes(mine)}. For the comparison: ${sizes(theirs)}. Labels vary by brand.`;

    this.q('[data-study]').innerHTML = BUST_STUDIES.map(
      (st) => `<option value="${st.id}"${st.id === ref.study.id ? ' selected' : ''}>${st.label} · ${st.region}</option>`,
    ).join('');
    this.q('[data-meta]').innerHTML = studyMeta({
      method: METHOD_LABEL[ref.study.method],
      methodClass: ref.study.method,
      population: ref.study.population,
      figures: [
        { label: t('Average under-bust'), value: len(ref.under.mean, u), n: ref.under.n },
        { label: t('Average bust'), value: len(ref.bust.mean, u), n: ref.bust.n },
      ],
      notes: [ref.under.note, ref.bust.note, ref.study.caveat],
    });

    const myShape = solveShape(me, s.form);
    const myVol = breastVolume(myShape);
    const refVol = breastVolume(solveShape(target));
    // The everyday object that holds about as much as one breast.
    renderLike(
      this.q('[data-like]'),
      [
        {
          title: t('Closest in volume'),
          match: closest(PROPS, (x) => x.volume, myVol),
          size: (x) => vol(x.volume!, u),
          gap: (x) => gapWords(vol(Math.abs(x.volume! - myVol), u), x.volume! - myVol, u === 'cm' ? 0.5 : 0.8),
          estimate: true,
        },
      ],
      this.app.state.prop,
    );
    const sides = this.q('[data-sides]');
    sides.hidden = s.form.skew === 0;
    if (s.form.skew !== 0) {
      const [left, right] = sideVolumes(myShape);
      sides.textContent = t`Your left is about ${vol(left, u)} and your right about ${vol(right, u)}; the bar shows the average of the two.`;
    }
    const myGap = me.bust - me.under;
    const refGap = target.bust - target.under;
    const pct = (a: number, b: number) => (b > 0 ? signedPct(percentDiff(a, b)) : '');
    this.q('[data-cmp]').innerHTML = differenceRows([
      { name: t('Under-bust'), mine: me.under, theirs: target.under, show: (v) => len(v, u), delta: signedLen(me.under - target.under, u), pct: pct(me.under, target.under) },
      { name: t('Bust'), mine: me.bust, theirs: target.bust, show: (v) => len(v, u), delta: signedLen(me.bust - target.bust, u), pct: pct(me.bust, target.bust) },
      { name: t('Bust over under-bust'), mine: myGap, theirs: refGap, show: (v) => len(v, u), delta: signedLen(myGap - refGap, u), pct: pct(myGap, refGap) },
      { name: t('Volume, one breast'), mine: myVol, theirs: refVol, show: (v) => vol(v, u), delta: signedVol(myVol - refVol, u), pct: pct(myVol, refVol) },
    ]);

    this.q('[data-fit-size]').textContent = `UK ${mine.uk}`;
    this.q('[data-fit-sizes]').innerHTML = (
      [
        ['UK', mine.uk],
        ['US', mine.us],
        ['EU', mine.eu],
        [t('France, Spain'), mine.fr],
        [t('Italy'), mine.it],
        [t('Australia'), mine.au],
        [t('Japan'), mine.jp],
      ] as const
    )
      .map(([where, size]) => `<div><dt>${where}</dt><dd>${size}</dd></div>`)
      .join('');
    const sisters = sisterSizes(mine);
    this.q('[data-fit-sisters]').textContent =
      sisters.length === 2 ? t`sister sizes ${sisters[0]} and ${sisters[1]}` : sisters.length === 1 ? t`sister size ${sisters[0]}` : '';
    const wornBox = this.q('[data-worn]');
    const wornBand = wornBox.querySelector<HTMLSelectElement>('[data-band]')!;
    const wornCup = wornBox.querySelector<HTMLSelectElement>('[data-cup]')!;
    // With only one of the two chosen there is nothing saved yet: leave the half-made choice alone.
    if (s.worn) {
      wornBand.value = String(s.worn.band);
      wornCup.value = String(s.worn.cup);
    }
    this.q('[data-fit-advice]').textContent = s.worn
      ? fitAdvice(mine, s.worn)
      : t('Pick the size you wear to check it against your measurements.');

    const kept = this.app.state.saved.filter((e) => e.mode === 'bust' && e.bust);
    const over = historyOf(kept);
    this.saved.update(
      [...kept]
        .sort((a, b) => b.at - a.at)
        .map((e) => ({
          id: e.id,
          name: e.name,
          at: e.at,
          summary: t`${len(e.bust!.size.under, u)} under, ${len(e.bust!.size.bust, u)} bust`,
        })),
      over && {
        name: over[0].name,
        times: over.map((e) => e.at),
        tracks: [
          { label: t('Bust'), slot: 1, values: over.map((e) => e.bust!.size.bust) },
          { label: t('Under-bust'), slot: 2, values: over.map((e) => e.bust!.size.under) },
        ],
      },
      u,
    );

    renderPercentiles(
      this.q('[data-pct]'),
      [
        { name: t('Under-bust'), line: (w) => t`Larger than ${w} in 100 women in this sample.`, value: me.under, mean: ref.under.mean, sd: ref.under.sd, note: ref.under.note },
        { name: t('Bust'), line: (w) => t`Larger than ${w} in 100 women in this sample.`, value: me.bust, mean: ref.bust.mean, sd: ref.bust.sd, note: ref.bust.note },
      ],
      u,
    );
    if (myVol > 0) {
      // Only one sample had its volumes measured, so this line always refers to it, whichever study is picked.
      const v = VOLUME_SAMPLE.volume;
      const p = logNormalPercentile(myVol, v.mean, v.sd);
      const where = share(p);
      this.q('[data-pct]').insertAdjacentHTML(
        'beforeend',
        `<div class="pct">
          <div class="pct-head">
            <span class="pct-name">${t('Volume')}</span>
            <span class="pct-value">${percentileLabel(p)}</span>
            <span class="pct-unit">${t('percentile')} <b class="tag">${t('estimate')}</b></span>
          </div>
          <p class="pct-line">${t`Fuller than ${where} in 100 of the ${v.n} soldiers scanned for ${VOLUME_SAMPLE.label}, who averaged ${vol(v.mean, u)} a breast (from ${vol(v.min, u)} to ${vol(v.max, u)}).`}</p>
          <p class="fine">${t("Rougher than the two above: your volume is the model's estimate, theirs were measured from 3D scans in a sports bra. Volumes are lopsided, with a few women far above the average, so this uses a skewed (log-normal) curve fitted to the study's average and spread.")}</p>
        </div>`,
      );
    }

    this.exhibit?.set({
      user: me,
      refs: versus.map((x) => x.size),
      tones: versus.map((x) => x.tone),
      lead: this.lead(),
      form: s.form,
      unit: u,
      view: s.view,
      tone: this.app.state.tone,
      guides: this.app.state.guides,
    });
  }

  /** The rows of further comparisons, and the table that sets every comparison beside yours. */
  private renderExtras(versus: Versus[]): void {
    const s = this.s;
    const u = this.app.state.unit;
    const sets = this.app.state.saved.filter((e) => e.mode === 'bust' && e.bust);
    const choices: ExtraChoices[] = [
      { heading: t('Study averages'), items: BUST_STUDIES.map((st) => ({ value: `study:${st.id}`, label: `${st.label} · ${st.region}` })) },
      ...(sets.length ? [{ heading: t('Saved sets'), items: sets.map((e) => ({ value: `saved:${e.id}`, label: e.name })) }] : []),
      { heading: t('Your own numbers'), items: [{ value: 'custom', label: t('Custom size') }] },
    ];
    const rows: ExtraRow[] = s.extras.map((e, i) => {
      const x = versus[i + 1];
      if (e.kind === 'study') {
        return { id: e.id, choice: `study:${e.study}`, says: t`${len(x.size.under, u)} under-bust, ${len(x.size.bust, u)} bust`, tone: x.tone };
      }
      return {
        id: e.id,
        choice: e.label ? 'kept' : 'custom',
        kept: e.label ?? undefined,
        fields: [
          { key: 'under', label: t('Under-bust'), value: x.size.under, limits: BUST_LIMITS.under },
          { key: 'bust', label: t('Bust'), value: x.size.bust, limits: BUST_LIMITS.bust },
        ],
        tone: x.tone,
      };
    });
    this.extras.update(rows, choices, u, s.extras.length < MOST_EXTRAS);

    const all = this.q('[data-all]');
    all.hidden = s.extras.length === 0;
    if (all.hidden) return;
    const me = s.size;
    all.innerHTML = `
      <h3 class="sub">${t('Every comparison')}</h3>
      <table class="all">
        <thead><tr><th></th><th scope="col">${t('Under-bust')}</th><th scope="col">${t('Bust')}</th></tr></thead>
        <tbody>${versus
          .map(
            (x, i) =>
              `<tr><th scope="row"><i class="sw sw-ref${i ? i + 1 : ''}"></i>${escapeHtml(x.name)}</th><td>${len(x.size.under, u)}<small>${signedLen(me.under - x.size.under, u)}</small></td><td>${len(x.size.bust, u)}<small>${signedLen(me.bust - x.size.bust, u)}</small></td></tr>`,
          )
          .join('')}</tbody>
      </table>
      <p class="fine">${t('The small figure is how much bigger or smaller yours is.')}</p>`;
  }

  /** Change the person's two measurements. If each side is measured, the sides keep their share of the new bust. */
  private resize(s: AppState, size: BustSize): void {
    const sides = s.bust.sides;
    s.bust.size = size;
    if (!sides) return;
    const scale = size.bust / (sides.left + sides.right);
    this.setSides(s, { left: sides.left * scale, right: sides.right * scale });
  }

  /** Take the two sides as measured: they make the bust, and their difference sets how unlike the breasts are. */
  private setSides(s: AppState, sides: { left: number; right: number }): void {
    const size = settle({ under: s.bust.size.under, bust: sides.left + sides.right }, 'bust');
    // If the sum had to be brought within the limits, bring the sides with it.
    const scale = size.bust / (sides.left + sides.right);
    const left = Math.round(sides.left * scale * 100) / 100;
    const right = Math.round((size.bust - left) * 100) / 100;
    s.bust.sides = { left, right };
    s.bust.size = size;
    s.bust.form = { ...s.bust.form, skew: skewForSides(size.under, left, right, s.bust.form) };
  }

  /** The steps for taking the two tape measurements, each writing its number as it goes. */
  private guide(): GuideStep[] {
    const field = (key: keyof BustSize, label: string) => ({
      label,
      get: () => this.app.state.bust.size[key],
      set: (cm: number) =>
        this.app.update((s) => {
          this.resize(s, settle({ ...s.bust.size, [key]: cm }, key));
          s.bust.edited = true;
        }),
      limits: BUST_LIMITS[key],
    });
    return [
      {
        title: t('Before you start'),
        art: ART.bust('both'),
        text: t('Stand straight in front of a mirror, without a bra or in an unpadded one. Use a soft tape and keep it level all the way round: the mirror shows whether it dips at the back.'),
      },
      {
        title: t('Under-bust'),
        art: ART.bust('under'),
        text: t('Around the ribcage, directly under the breasts. Breathe out and pull the tape snug: it should not slide, and a finger should still just fit under it.'),
        field: field('under', t('Under-bust')),
      },
      {
        title: t('Bust'),
        art: ART.bust('bust'),
        text: t('Around the fullest part, usually at the nipples. Keep the tape level and only just touching. Do not pull it tight: that squashes the very thing you are measuring.'),
        field: field('bust', t('Bust')),
      },
      {
        title: t('Do it again another day'),
        art: ART.bust('both'),
        text: t('Breasts change through the month and with weight. Measure on two or three different days and use the average.'),
      },
    ];
  }

  /** The measurements the person would have with the chosen volume added to, or taken from, each breast. */
  private whatIf(): BustSize {
    const s = this.s;
    const key = `${s.size.under}|${s.size.bust}|${s.form.skew}|${s.form.spread}|${s.whatIf}`;
    if (key !== this.ifKey) {
      const now = breastVolume(solveShape(s.size, s.form));
      const bust = s.whatIf === 0 ? s.size.bust : bustForVolume(s.size.under, Math.max(0, now + s.whatIf), s.form, BUST_LIMITS.bust[1]);
      this.ifKey = key;
      this.ifSize = { under: s.size.under, bust };
    }
    return this.ifSize;
  }

  private renderWhatIf(): void {
    const s = this.s;
    const u = this.app.state.unit;
    const by = s.whatIf;
    const then = this.whatIf();
    const before = solveShape(s.size, s.form);
    const after = solveShape(then, s.form);
    const sizeNow = braSize(s.size.under, s.size.bust).uk;
    const sizeThen = braSize(then.under, then.bust).uk;
    const fig = (name: string, value: string, from: string) =>
      `<div><dt>${name}</dt><dd>${value}<small>${by === 0 ? '' : ` ${t`from ${from}`}`}</small></dd></div>`;
    this.q('[data-if]').innerHTML =
      fig(t('Bust'), len(then.bust, u), len(s.size.bust, u)) +
      fig(t('Size'), `UK ${sizeThen}`, sizeNow) +
      fig(t('Stands out'), len(after.projection, u), len(before.projection, u));
    const gone = by < 0 && breastVolume(after) < 5;
    this.q('[data-if-line]').textContent =
      by === 0
        ? t('Move the slider to see what a different volume would do to your measurements and your size.')
        : gone
          ? t`Taking ${Math.abs(by)} mL from each side is more than the model holds there: it leaves a flat chest, ${len(then.bust, u)} around.`
          : by > 0
            ? t`Adding ${Math.abs(by)} mL a side would take your bust from ${len(s.size.bust, u)} to about ${len(then.bust, u)}, and your size from UK ${sizeNow} to about UK ${sizeThen}. Each breast would hold about ${vol(breastVolume(after), u)}.`
            : t`Taking away ${Math.abs(by)} mL a side would take your bust from ${len(s.size.bust, u)} to about ${len(then.bust, u)}, and your size from UK ${sizeNow} to about UK ${sizeThen}. Each breast would hold about ${vol(breastVolume(after), u)}.`;
    this.q<HTMLButtonElement>('[data-if-show]').disabled = by === 0;
  }

  summary(): SummarySection[] {
    const s = this.s;
    const u = this.app.state.unit;
    const ref = resolveBust(s.study);
    const target = this.target(ref);
    const me = s.size;
    const mine = braSize(me.under, me.bust);
    const versus = s.compare === 'custom' ? (s.customLabel ?? t('Custom size')) : t`${ref.study.label} average`;
    const against = (a: string, b: string, delta: string) => t`${a} against ${b} (${delta})`;
    const place = (v: number, m: { mean: number; sd: number }) => t`${percentileLabel(percentile(v, m.mean, m.sd))} percentile`;
    const myVol = breastVolume(solveShape(me, s.form));
    const refVol = breastVolume(solveShape(target));
    return [
      {
        title: t('Your measurements'),
        rows: [
          [t('Under-bust'), len(me.under, u)],
          [t('Bust'), len(me.bust, u)],
          [t('Volume, one breast'), t`about ${vol(myVol, u)}, estimated`],
        ],
      },
      {
        title: t('Bra fit'),
        rows: [
          ['UK · US · EU', `${mine.uk} · ${mine.us} · ${mine.eu}`],
          [t('The same size elsewhere'), `${t('France, Spain')} ${mine.fr} · ${t('Italy')} ${mine.it} · ${t('Australia')} ${mine.au} · ${t('Japan')} ${mine.jp}`],
        ],
      },
      {
        title: t`Compared with ${versus}`,
        rows: [
          [t('Under-bust'), against(len(me.under, u), len(target.under, u), signedLen(me.under - target.under, u))],
          [t('Bust'), against(len(me.bust, u), len(target.bust, u), signedLen(me.bust - target.bust, u))],
          [t('Volume, one breast'), against(vol(myVol, u), vol(refVol, u), signedVol(myVol - refVol, u))],
        ],
      },
      // Whatever else stands beside it.
      ...(s.extras.length
        ? [
            {
              title: t('Also compared with'),
              rows: this.versus()
                .slice(1)
                .map((x): [string, string] => [x.name, t`${len(x.size.under, u)} under-bust, ${len(x.size.bust, u)} bust`]),
            },
          ]
        : []),
      {
        title: t`Where you fall in ${ref.study.label}`,
        rows: [
          [t('Under-bust'), place(me.under, ref.under)],
          [t('Bust'), place(me.bust, ref.bust)],
        ],
        note: ref.study.population,
      },
    ];
  }

  sources(): Source[] {
    return [...BUST_STUDIES, ...VOLUME_CONTEXT].map((st) => ({ title: st.title, cite: st.cite, url: st.url }));
  }

  smallPrint(): string {
    return t('All three sets of averages come from adult women serving in an army, who are younger and leaner than the population at large; sources that measure both figures in everyday women, with the spread, are scarce. Percentiles assume a bell-shaped spread around each average. This is for information, not diagnosis. If a change in your breasts worries you, a GP is the right person to ask.');
  }
}
