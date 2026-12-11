import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import './styles.css';

import { BustMode } from './modes/bust';
import type { App, Mode } from './modes/mode';
import { PenisMode } from './modes/penis';
import { Stage } from './scene/stage';
import { clear, defaults, load, save, TONES, type AppState, type ModeId } from './state';
import { mark, pick } from './ui/kit';
import { BUILD, checkForUpdate, isApp, type UpdateState } from './update';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const el = {
  mode: $('mode'),
  unit: $('unit'),
  views: $('views'),
  legend: $('legend'),
  hint: $('hint'),
  panel: $('mode-panel'),
  scroller: $('panel'),
  tones: $('tones'),
  guides: $<HTMLInputElement>('guides'),
  sources: $('sources'),
  smallPrint: $('small-print'),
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

// ── State and modes ─────────────────────────────────────────────────────────

const app: App = {
  state: load(),
  kit: stage?.kit ?? null,
  update(change) {
    change(app.state);
    save(app.state);
    render();
  },
};

const modes: Record<ModeId, Mode> = { penis: new PenisMode(app), bust: new BustMode(app) };
let mounted: ModeId | null = null;

el.mode.innerHTML = Object.values(modes)
  .map((m) => `<button type="button" data-v="${m.id}">${m.label}</button>`)
  .join('');
el.tones.innerHTML = TONES.map(
  (t, i) => `<button type="button" data-v="${t}" style="--tone:${t}" aria-label="Tone ${i + 1} of ${TONES.length}"></button>`,
).join('');

pick(el.mode, (v) => app.update((s) => (s.mode = v as ModeId)));
pick(el.unit, (v) => app.update((s) => (s.unit = v as AppState['unit'])));
pick(el.views, (v) => modes[app.state.mode].setView(v));
pick(el.tones, (v) => app.update((s) => (s.tone = v)));
el.guides.addEventListener('change', () => app.update((s) => (s.guides = el.guides.checked)));
el.reset.addEventListener('click', () => {
  clear();
  const mode = app.state.mode;
  app.state = defaults();
  app.update((s) => (s.mode = mode));
});

function render(): void {
  const s = app.state;
  const mode = modes[s.mode];

  // Switching mode swaps the cards, the view buttons and the models on the stage.
  if (mounted !== s.mode) {
    const first = mounted === null;
    mounted = s.mode;
    mode.mount(el.panel);
    el.views.innerHTML = mode.views.map((v) => `<button type="button" data-v="${v.id}">${v.label}</button>`).join('');
    el.sources.innerHTML = mode
      .sources()
      .map((src) => `<li><a href="${src.url}" target="_blank" rel="noopener noreferrer">${src.title}</a><span>${src.cite}</span></li>`)
      .join('');
    el.smallPrint.textContent = mode.smallPrint();
    if (!first) el.scroller.scrollTop = 0;
    if (stage && mode.exhibit) stage.show(mode.exhibit);
  }

  mark(el.mode, s.mode);
  mark(el.unit, s.unit);
  mark(el.tones, s.tone);
  mark(el.views, mode.view());
  el.guides.checked = s.guides;
  el.hint.textContent = mode.hint();
  const versus = mode.referenceLabel();
  el.legend.innerHTML =
    `<span><i class="sw sw-you"></i>You</span>` + (versus ? `<span><i class="sw sw-ref"></i>${versus}</span>` : '');

  // A mode shows this control only for the view that needs it.
  $('scrub').hidden = true;
  mode.render();
  stage?.setGuides(s.guides);
}

render();

// A small hello on first load: the models sway once, which also shows they can be touched.
if (stage && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  setTimeout(() => stage!.nudge(0.8), 450);
}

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
    } else if (s.build && s.url) {
      // A newer build exists but would not download: say so, and leave a way to get it by hand.
      const url = s.url;
      build.textContent = `Build ${BUILD}. Build ${s.build} is out but could not be fetched (${s.reason}).`;
      show(`Build ${s.build} could not be downloaded.`, 'Get the APK', () => window.open(url, '_blank'));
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
