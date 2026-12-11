import { METHOD_LABEL, resolveReference, STUDIES, studyById, supports, type Firmness, type Reference } from '../data/studies';
import { cylinderVolume, percentDiff } from '../lib/stats';
import { len, signedLen, signedPct, signedVol, vol } from '../lib/units';
import { VIEWS, type ViewId } from '../scene/layouts';
import { PairExhibit } from '../scene/pair';
import { clamp, LIMITS, type Compare, type Measurement } from '../state';
import { differenceRows, mark, pick, presetRow, renderPercentiles, studyMeta, TapeField } from '../ui/kit';
import type { App, Mode, Source } from './mode';

export class PenisMode implements Mode {
  readonly id = 'penis';
  readonly label = 'Penis';
  readonly views = VIEWS;
  readonly exhibit: PairExhibit | null;

  private root!: HTMLElement;
  private fields!: { length: TapeField; girth: TapeField; refLength: TapeField; refGirth: TapeField };

  constructor(private readonly app: App) {
    this.exhibit = app.kit ? new PairExhibit(app.kit) : null;
  }

  private get s() {
    return this.app.state.penis;
  }

  view(): string {
    return this.s.view;
  }

  setView(id: string): void {
    this.app.update((s) => (s.penis.view = id as ViewId));
  }

  hint(): string {
    return this.s.view === 'girth'
      ? 'Drag to turn the view.'
      : 'Drag a model to bend it. Drag around it to turn the view.';
  }

  referenceLabel(): string {
    return this.s.compare === 'custom' ? 'Custom size' : `${this.reference().study.label} average`;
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
        <p class="tape-key"><i class="notch"></i> marks what you are comparing against</p>
        <div class="seg" role="group" aria-label="Circumcision" data-cut>
          <button type="button" data-v="cut">Circumcised</button>
          <button type="button" data-v="uncut">Uncircumcised</button>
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
        <h2 id="p-ref">Compare against</h2>
        <div class="seg" role="group" aria-label="Compare against" data-compare>
          <button type="button" data-v="study">Study average</button>
          <button type="button" data-v="custom">Custom size</button>
        </div>
        <div class="fields" data-custom hidden></div>
        <p class="note" data-custom-note hidden>Percentiles further down still come from a study:</p>
        <select data-study aria-label="Reference study"></select>
        <div class="study" data-meta></div>
      </section>

      <section class="card" aria-labelledby="p-diff">
        <h2 id="p-diff">The difference</h2>
        <div class="cmp" data-cmp></div>
        <p class="fine">Volume treats each as a cylinder: length × girth² ÷ 4π.</p>
      </section>

      <section class="card" aria-labelledby="p-pct">
        <h2 id="p-pct">Where you fall</h2>
        <div class="pcts" data-pct></div>
      </section>`;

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
      });
    this.fields = {
      length: new TapeField({ id: 'p-len', label: 'Length', tone: 'you', onInput: setMine('length') }),
      girth: new TapeField({ id: 'p-girth', label: 'Girth', soft: 'around the middle', tone: 'you', onInput: setMine('girth') }),
      refLength: new TapeField({ id: 'p-ref-len', label: 'Length', tone: 'ref', onInput: setCustom('length') }),
      refGirth: new TapeField({ id: 'p-ref-girth', label: 'Girth', tone: 'ref', onInput: setCustom('girth') }),
    };
    this.q('[data-fields]').append(this.fields.length.el, this.fields.girth.el);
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
        }),
      ),
    );

    pick(this.q('[data-firmness]'), (v) => this.app.update((s) => (s.penis.firmness = v as Firmness)));
    pick(this.q('[data-cut]'), (v) => this.app.update((s) => (s.penis.cut = v === 'cut')));
    pick(this.q('[data-compare]'), (v) => this.app.update((s) => (s.penis.compare = v as Compare)));
    const select = this.q<HTMLSelectElement>('[data-study]');
    select.addEventListener('change', () => this.app.update((s) => (s.penis.study = select.value)));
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
    this.q('[data-example]').hidden = s.edited;
    this.q('[data-custom]').hidden = !custom;
    this.q('[data-custom-note]').hidden = !custom;

    this.fields.length.update({ value: me.length, limits: limits.length, unit: u, notch: target.length });
    this.fields.girth.update({ value: me.girth, limits: limits.girth, unit: u, notch: target.girth });
    this.fields.refLength.update({ value: s.custom[s.firmness].length, limits: limits.length, unit: u });
    this.fields.refGirth.update({ value: s.custom[s.firmness].girth, limits: limits.girth, unit: u });

    this.q('[data-study]').innerHTML = STUDIES.map((st) => {
      const ok = supports(st, s.firmness);
      return `<option value="${st.id}"${ok ? '' : ' disabled'}${st.id === ref.study.id ? ' selected' : ''}>${st.label} · ${st.region}${ok ? '' : ` (no ${s.firmness} data)`}</option>`;
    }).join('');

    const wanted = studyById(s.study);
    this.q('[data-meta]').innerHTML = studyMeta({
      method: METHOD_LABEL[ref.study.method],
      methodClass: ref.study.method,
      population: ref.study.population,
      figures: [
        { label: 'Average length', value: len(ref.length.mean, u), n: ref.length.n },
        { label: 'Average girth', value: len(ref.girth.mean, u), n: ref.girth.n },
      ],
      notes: [
        wanted.id !== ref.study.id
          ? `${wanted.label} has no ${s.firmness} figures, so ${ref.study.label} is shown instead.`
          : undefined,
        ref.girth.note,
        ref.study.caveat,
      ],
    });

    const myVol = cylinderVolume(me.length, me.girth);
    const refVol = cylinderVolume(target.length, target.girth);
    this.q('[data-cmp]').innerHTML = differenceRows([
      { name: 'Length', mine: me.length, theirs: target.length, show: (v) => len(v, u), delta: signedLen(me.length - target.length, u), pct: signedPct(percentDiff(me.length, target.length)) },
      { name: 'Girth', mine: me.girth, theirs: target.girth, show: (v) => len(v, u), delta: signedLen(me.girth - target.girth, u), pct: signedPct(percentDiff(me.girth, target.girth)) },
      { name: 'Volume', mine: myVol, theirs: refVol, show: (v) => vol(v, u), delta: signedVol(myVol - refVol, u), pct: signedPct(percentDiff(myVol, refVol)) },
    ]);

    const borrowed = (b: boolean) => (b ? `${ref.study.label} gives no spread, so Veale 2015's is used.` : undefined);
    renderPercentiles(
      this.q('[data-pct]'),
      [
        { name: 'Length', more: 'Longer', people: 'men', value: me.length, mean: ref.length.mean, sd: ref.length.sd, estimate: ref.length.sdBorrowed, note: borrowed(ref.length.sdBorrowed) },
        { name: 'Girth', more: 'Thicker', people: 'men', value: me.girth, mean: ref.girth.mean, sd: ref.girth.sd, estimate: ref.girth.sdBorrowed, note: borrowed(ref.girth.sdBorrowed) },
      ],
      u,
    );

    this.exhibit?.set({ user: me, ref: target, firmness: s.firmness, cut: s.cut, unit: u, view: s.view, tone: this.app.state.tone });
  }

  sources(): Source[] {
    return STUDIES.map((st) => ({ title: st.title, cite: st.cite, url: st.url }));
  }

  smallPrint(): string {
    return 'Every source measured adult men. Percentiles assume a bell-shaped spread around each study’s average, the same method the Veale nomograms use. This is for information, not diagnosis. If size is causing you distress or pain, a GP or urologist is the right person to ask.';
  }
}
