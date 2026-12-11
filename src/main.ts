import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import './styles.css';

import { METHOD_LABEL, resolveReference, STUDIES, studyById, supports, type Reference } from './data/studies';
import { cylinderVolume, percentDiff, percentile, percentileLabel, Z90, zScore } from './lib/stats';
import { CM_PER_IN, decimals, fromCm, len, num, signedLen, signedPct, signedVol, toCm, vol } from './lib/units';
import { VIEWS } from './scene/layouts';
import { Stage } from './scene/stage';
import { clamp, clear, defaults, LIMITS, load, save, TONES, type AppState } from './state';
import { renderDistribution } from './ui/chart';
import { BUILD, checkForUpdate, isApp, type UpdateState } from './update';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let state: AppState = load();

const el = {
  unit: $('unit'),
  firmness: $('firmness'),
  views: $('views'),
  legend: $('legend'),
  hint: $('hint'),
  exampleTag: $('example-tag'),
  lenNum: $<HTMLInputElement>('len-num'),
  lenRange: $<HTMLInputElement>('len-range'),
  lenTicks: $('len-ticks'),
  girthNum: $<HTMLInputElement>('girth-num'),
  girthRange: $<HTMLInputElement>('girth-range'),
  girthTicks: $('girth-ticks'),
  study: $<HTMLSelectElement>('study'),
  studyMeta: $('study-meta'),
  cmp: $('cmp'),
  pct: $('pct'),
  tones: $('tones'),
  guides: $<HTMLInputElement>('guides'),
  sources: $('sources'),
  reset: $('reset'),
};

// ── The 3D view ─────────────────────────────────────────────────────────────

let stage: Stage | null = null;
try {
  stage = new Stage($<HTMLCanvasElement>('scene'), $('labels'));
  stage.onTouch = () => el.hint.classList.add('is-gone');
} catch {
  $('fallback').hidden = false;
  el.hint.hidden = true;
  el.views.hidden = true;
}

// ── One-time structure ──────────────────────────────────────────────────────

el.views.innerHTML = VIEWS.map((v) => `<button type="button" data-v="${v.id}">${v.label}</button>`).join('');
el.tones.innerHTML = TONES.map(
  (t, i) => `<button type="button" data-v="${t}" style="--tone:${t}" aria-label="Tone ${i + 1} of ${TONES.length}"></button>`,
).join('');
el.sources.innerHTML = STUDIES.map(
  (s) =>
    `<li><a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.title}</a><span>${s.cite}</span></li>`,
).join('');

function pick(group: HTMLElement, onPick: (value: string) => void): void {
  group.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
    if (b && !b.disabled) onPick(b.dataset.v!);
  });
}

function mark(group: HTMLElement, value: string): void {
  for (const b of group.querySelectorAll<HTMLButtonElement>('button[data-v]')) {
    b.setAttribute('aria-pressed', String(b.dataset.v === value));
  }
}

pick(el.unit, (v) => change({ unit: v as AppState['unit'] }));
pick(el.firmness, (v) => change({ firmness: v as AppState['firmness'] }));
pick(el.views, (v) => change({ view: v as AppState['view'] }));
pick(el.tones, (v) => change({ tone: v }));
el.guides.addEventListener('change', () => change({ guides: el.guides.checked }));
el.study.addEventListener('change', () => change({ study: el.study.value }));
el.reset.addEventListener('click', () => {
  clear();
  state = defaults();
  render();

// ── The Android app keeps itself up to date ─────────────────────────────────

if (isApp()) {
  const bar = $('update');
  const text = $('update-text');
  const action = $<HTMLButtonElement>('update-action');
  const build = $('app-build');
  $('privacy-web').hidden = true;
  $('privacy-app').hidden = false;
  $('app-line').hidden = false;

  const show = (message: string, label?: string, run?: () => void) => {
    bar.hidden = false;
    text.textContent = message;
    action.hidden = !label;
    action.textContent = label ?? '';
    action.onclick = run ?? null;
  };
  const report = (s: UpdateState) => {
    build.textContent = `Build ${BUILD}.`;
    if (s.kind === 'ready') {
      show(`Build ${s.build} is downloaded and will be used next time you open the app.`, 'Use it now', s.restart);
    } else if (s.kind === 'apk') {
      show(`Build ${s.build} needs a new install. If it will not install over this one, uninstall first.`, 'Get the APK', () =>
        window.open(s.url, '_blank'),
      );
    } else if (s.kind === 'downloading') {
      build.textContent = `Build ${BUILD}. Downloading build ${s.build}…`;
    } else if (s.kind === 'checking') {
      build.textContent = `Build ${BUILD}. Checking…`;
    } else if (s.kind === 'current') {
      build.textContent = `Build ${BUILD}. Up to date.`;
    } else {
      build.textContent = `Build ${BUILD}. Could not check for updates (${s.reason}).`;
    }
  };

  let lastCheck = 0;
  const check = () => {
    lastCheck = Date.now();
    void checkForUpdate(report);
  };
  $('app-check').addEventListener('click', check);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastCheck > 3 * 3600 * 1000) check();
  });
  check();
}
});

// The sliders count in millimetres, so one step is 0.1 cm whichever unit is shown.
function bindMeasure(key: 'length' | 'girth', range: HTMLInputElement, number: HTMLInputElement): void {
  const set = (cm: number) => {
    const limits = LIMITS[state.firmness][key];
    const sizes = { ...state.sizes, [state.firmness]: { ...state.sizes[state.firmness], [key]: clamp(cm, limits) } };
    change({ sizes, edited: true });
  };
  range.addEventListener('input', () => set(Number(range.value) / 10));
  number.addEventListener('input', () => {
    const v = Number(number.value);
    if (number.value.trim() === '' || !Number.isFinite(v)) return;
    const cm = toCm(v, state.unit);
    const [lo, hi] = LIMITS[state.firmness][key];
    if (cm >= lo && cm <= hi) set(cm);
  });
  number.addEventListener('change', () => {
    const v = Number(number.value);
    if (number.value.trim() !== '' && Number.isFinite(v)) set(toCm(v, state.unit));
    else render();
  });
}
bindMeasure('length', el.lenRange, el.lenNum);
bindMeasure('girth', el.girthRange, el.girthNum);

new ResizeObserver(() => drawTapes(resolveReference(state.study, state.firmness))).observe(el.lenTicks);

// ── Rendering ───────────────────────────────────────────────────────────────

function change(patch: Partial<AppState>): void {
  state = { ...state, ...patch };
  save(state);
  render();
}

function render(): void {
  const ref = resolveReference(state.study, state.firmness);
  const me = state.sizes[state.firmness];
  const u = state.unit;

  mark(el.unit, u);
  mark(el.firmness, state.firmness);
  mark(el.views, state.view);
  mark(el.tones, state.tone);
  el.guides.checked = state.guides;
  el.exampleTag.hidden = state.edited;
  for (const s of document.querySelectorAll('[data-unit]')) s.textContent = u;

  const limits = LIMITS[state.firmness];
  const fields = [
    { key: 'length', range: el.lenRange, number: el.lenNum },
    { key: 'girth', range: el.girthRange, number: el.girthNum },
  ] as const;
  for (const f of fields) {
    const [lo, hi] = limits[f.key];
    f.range.min = String(lo * 10);
    f.range.max = String(hi * 10);
    f.range.step = '1';
    f.range.value = String(Math.round(me[f.key] * 10));
    f.range.setAttribute('aria-valuetext', len(me[f.key], u));
    f.number.min = fromCm(lo, u).toFixed(decimals(u));
    f.number.max = fromCm(hi, u).toFixed(decimals(u));
    f.number.step = u === 'cm' ? '0.1' : '0.05';
    // Leave the box alone while someone is typing in it.
    if (document.activeElement !== f.number) f.number.value = num(me[f.key], u);
  }
  drawTapes(ref);

  el.study.innerHTML = STUDIES.map((s) => {
    const ok = supports(s, state.firmness);
    return `<option value="${s.id}"${ok ? '' : ' disabled'}${s.id === ref.study.id ? ' selected' : ''}>${s.label} · ${s.region}${ok ? '' : ` (no ${state.firmness} data)`}</option>`;
  }).join('');
  renderStudy(ref);

  el.hint.textContent =
    state.view === 'girth'
      ? 'Drag to turn the view.'
      : 'Drag a model to bend it. Drag around it to turn the view.';
  el.legend.innerHTML = `<span><i class="sw sw-you"></i>You</span><span><i class="sw sw-ref"></i>${ref.study.label} average</span>`;
  renderDifference(ref);
  renderPercentiles(ref);

  stage?.set({
    user: me,
    ref: { length: ref.length.mean, girth: ref.girth.mean },
    firmness: state.firmness,
    unit: u,
    view: state.view,
    tone: state.tone,
    guides: state.guides,
  });
}

function renderStudy(ref: Reference): void {
  const s = ref.study;
  const wanted = studyById(state.study);
  const swapped =
    wanted.id !== s.id
      ? `<p class="note">${wanted.label} has no ${state.firmness} figures, so ${s.label} is shown instead.</p>`
      : '';
  const n = (v?: number) => (v ? ` from ${v.toLocaleString('en')} men` : '');
  el.studyMeta.innerHTML = `
    ${swapped}
    <p class="study-pop"><span class="pill pill-${s.method}">${METHOD_LABEL[s.method]}</span>${s.population}</p>
    <dl class="study-figs">
      <div><dt>Average length</dt><dd>${len(ref.length.mean, state.unit)}<small>${n(ref.length.n)}</small></dd></div>
      <div><dt>Average girth</dt><dd>${len(ref.girth.mean, state.unit)}<small>${n(ref.girth.n)}</small></dd></div>
    </dl>
    ${ref.girth.note ? `<p class="note">${ref.girth.note}</p>` : ''}
    ${s.caveat ? `<p class="note">${s.caveat}</p>` : ''}`;
}

function renderDifference(ref: Reference): void {
  const me = state.sizes[state.firmness];
  const u = state.unit;
  const myVol = cylinderVolume(me.length, me.girth);
  const refVol = cylinderVolume(ref.length.mean, ref.girth.mean);
  const rows = [
    { name: 'Length', mine: me.length, theirs: ref.length.mean, show: (v: number) => len(v, u), delta: signedLen(me.length - ref.length.mean, u) },
    { name: 'Girth', mine: me.girth, theirs: ref.girth.mean, show: (v: number) => len(v, u), delta: signedLen(me.girth - ref.girth.mean, u) },
    { name: 'Volume', mine: myVol, theirs: refVol, show: (v: number) => vol(v, u), delta: signedVol(myVol - refVol, u) },
  ];
  el.cmp.innerHTML = rows
    .map((r) => {
      const max = Math.max(r.mine, r.theirs);
      const w = (v: number) => ((v / max) * 100).toFixed(1);
      return `
      <div class="row">
        <div class="row-head">
          <span class="row-name">${r.name}</span>
          <span class="row-delta">${r.delta}<em>${signedPct(percentDiff(r.mine, r.theirs))}</em></span>
        </div>
        <div class="bar"><i class="fill fill-you" style="width:${w(r.mine)}%"></i><span>${r.show(r.mine)}</span></div>
        <div class="bar"><i class="fill fill-ref" style="width:${w(r.theirs)}%"></i><span>${r.show(r.theirs)}</span></div>
      </div>`;
    })
    .join('');
}

function renderPercentiles(ref: Reference): void {
  const me = state.sizes[state.firmness];
  const u = state.unit;
  const blocks = [
    { name: 'Length', more: 'Longer', value: me.length, r: ref.length },
    { name: 'Girth', more: 'Thicker', value: me.girth, r: ref.girth },
  ];
  el.pct.innerHTML = blocks
    .map((b, i) => {
      const p = percentile(b.value, b.r.mean, b.r.sd);
      const z = zScore(b.value, b.r.mean, b.r.sd);
      const whole = Math.min(99, Math.max(1, Math.round(p)));
      const sds = Math.abs(z) < 0.05 ? 'Right on the average.' : `${Math.abs(z).toFixed(1)} SD ${z > 0 ? 'above' : 'below'} the average.`;
      const lo = b.r.mean - Z90 * b.r.sd;
      const hi = b.r.mean + Z90 * b.r.sd;
      const where = p > 99 ? 'more than 99' : p < 1 ? 'fewer than 1' : `about ${whole}`;
      return `
      <div class="pct">
        <div class="pct-head">
          <span class="pct-name">${b.name}</span>
          <span class="pct-value">${percentileLabel(p)}</span>
          <span class="pct-unit">percentile${b.r.sdBorrowed ? ' <b class="tag">estimate</b>' : ''}</span>
        </div>
        <p class="pct-line">${b.more} than ${where} in 100 men in this sample. ${sds}</p>
        <div class="chart" id="chart-${i}"></div>
        <p class="fine">Bell curve modelled from the study's average and spread. Nine men in ten fall between ${num(lo, u)} and ${len(hi, u)}.${
          b.r.sdBorrowed ? ` ${ref.study.label} gives no spread, so Veale 2015's is used.` : ''
        }</p>
      </div>`;
    })
    .join('');
  blocks.forEach((b, i) =>
    renderDistribution($(`chart-${i}`), { name: b.name, mean: b.r.mean, sd: b.r.sd, value: b.value, unit: u }),
  );
}

/** Tick marks behind each slider, in the unit shown, with a notch at the reference average. */
function drawTapes(ref: Reference): void {
  const limits = LIMITS[state.firmness];
  drawTape(el.lenTicks, limits.length, ref.length.mean);
  drawTape(el.girthTicks, limits.girth, ref.girth.mean);
}

function drawTape(svg: HTMLElement, [lo, hi]: [number, number], refCm: number): void {
  const w = svg.clientWidth;
  if (!w) return;
  const inset = 13;
  const x = (cm: number) => inset + ((cm - lo) / (hi - lo)) * (w - inset * 2);
  const step = state.unit === 'cm' ? 1 : CM_PER_IN / 2;
  const major = state.unit === 'cm' ? 5 : 2;
  let out = '';
  const first = Math.ceil(lo / step - 1e-9);
  for (let i = first; i * step <= hi + 1e-9; i++) {
    const big = i % major === 0;
    const tx = x(i * step).toFixed(1);
    out += `<line x1="${tx}" x2="${tx}" y1="0" y2="${big ? 12 : 6}"/>`;
    if (big) out += `<text x="${tx}" y="25" text-anchor="middle">${state.unit === 'cm' ? i : i / 2}</text>`;
  }
  const rx = x(clamp(refCm, [lo, hi]));
  out += `<path class="notch" d="M${(rx - 5).toFixed(1)},0h10l-5,8z"/>`;
  svg.setAttribute('viewBox', `0 0 ${w} 30`);
  svg.innerHTML = out;
}

render();

// A small hello on first load: both models sway once, which also shows they can be touched.
if (stage && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  setTimeout(() => stage!.nudge(0.8), 450);
}
