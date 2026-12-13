import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource-variable/jetbrains-mono/index.css';
import './styles.css';

import { BustMode } from './modes/bust';
import type { App, Mode } from './modes/mode';
import { PenisMode } from './modes/penis';
import { PROPS } from './scene/props';
import { Stage } from './scene/stage';
import { clear, defaults, load, save, type AppState, type ModeId } from './state';
import { mark, pick } from './ui/kit';
import {
  askFingerprint,
  canShare,
  fingerprintAvailable,
  isPlain,
  privacyAvailable,
  purgeCaptures,
  remindersAvailable,
  setPlain,
  setReminder,
  setSecure,
  shareFile,
  sharePicture,
} from './native';
import { chosen, lang, LANGS, setLang, t, translateDom, type Lang } from './i18n';
import { toCsv } from './lib/export';
import { screenGravity, Tilt } from './lib/tilt';
import { backupAll, openCodeIn, showText } from './ui/codes';
import { drawSummary } from './ui/summary';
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
  guides: $<HTMLInputElement>('guides'),
  prop: $<HTMLSelectElement>('prop'),
  trueToggle: $<HTMLButtonElement>('true-toggle'),
  hideToggle: $<HTMLButtonElement>('hide-toggle'),
  hide: $<HTMLInputElement>('hide'),
  trueState: $('true-state'),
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
  summary() {
    const mode = modes[app.state.mode];
    const css = getComputedStyle(document.documentElement);
    const page = drawSummary({
      heading: 'Calibre',
      date: new Date().toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }),
      picture: stage ? stage.snapshot([], false) : null,
      sections: mode.summary(),
      foot: mode.smallPrint(),
      fonts: { display: css.getPropertyValue('--font-display'), body: css.getPropertyValue('--font-body') },
    });
    showPicture(page.toDataURL('image/png'), t('Your summary'), 'calibre-summary.png');
  },
  exportSaved() {
    // The mark at the start tells a spreadsheet the file is UTF-8, so names with accents survive.
    const csv = '\ufeff' + toCsv(app.state.saved);
    const byHand = () =>
      showText(t('Your saved sets'), t('Copy this and paste it into a spreadsheet, or into a file whose name ends in .csv.'), csv.slice(1));
    if (canShare()) {
      void shareFile('calibre.csv', csv).then((ok) => {
        if (!ok) byHand();
      });
    } else if ('claude' in window) {
      // Inside the Claude viewer a page cannot hand over a file.
      byHand();
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = 'calibre.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
  },
  restore(state) {
    // The PIN belongs to this phone, and so does the size of its screen.
    const keep = { lock: app.state.lock, pxPerCm: app.state.pxPerCm ?? state.pxPerCm, trueSize: false };
    app.state = state;
    // Start the cards afresh, so nothing of the old state lingers in them.
    mounted = null;
    app.update((s) => Object.assign(s, keep));
  },
};

const modes: Record<ModeId, Mode> = { penis: new PenisMode(app), bust: new BustMode(app) };
let mounted: ModeId | null = null;

// The markup of the page is written in English: put it into the language in use before anything is added to it.
document.documentElement.lang = lang;
translateDom(document.body);

const language = $<HTMLSelectElement>('lang');
language.innerHTML =
  `<option value="">${t('Same as the phone')}</option>` + LANGS.map((l) => `<option value="${l.id}">${l.name}</option>`).join('');
language.value = chosen ? lang : '';
language.addEventListener('change', () => setLang((language.value || null) as Lang | null));

el.mode.innerHTML = Object.values(modes)
  .map((m) => `<button type="button" data-v="${m.id}">${m.label}</button>`)
  .join('');

pick(el.mode, (v) => app.update((s) => (s.mode = v as ModeId)));
pick(el.unit, (v) => app.update((s) => (s.unit = v as AppState['unit'])));
pick(el.views, (v) => modes[app.state.mode].setView(v));
el.guides.addEventListener('change', () => app.update((s) => (s.guides = el.guides.checked)));

// ── Moving with the phone: tilt it and the models lean, shake it and they shake ──

const motion = { row: $('motion-row'), box: $<HTMLInputElement>('motion') };
const tilt = new Tilt();
let lastReading = 0;
// An iPhone reports the fall where others report the force against it, and asks its owner before a
// page may read the sensor at all: nothing arrives until then, so there the setting is offered unasked.
const falls = /iPhone|iPad|iPod/.test(navigator.userAgent);
const asks = (globalThis.DeviceMotionEvent as { requestPermission?: () => Promise<string> } | undefined)?.requestPermission;
if (asks && falls) motion.row.hidden = false;
addEventListener('devicemotion', (e) => {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null || a.y === null || a.z === null) return;
  // Only a device that has the sensor is offered the setting.
  motion.row.hidden = false;
  if (!app.state.motion) return;
  const now = performance.now();
  const dt = lastReading ? (now - lastReading) / 1000 : 0;
  lastReading = now;
  const falling = screenGravity({ x: a.x, y: a.y, z: a.z }, screen.orientation?.angle ?? 0, falls);
  if (tilt.read(falling, dt)) stage?.lean(tilt.lean.x, tilt.lean.y, tilt.lean.z);
});
motion.box.addEventListener('change', () => {
  const on = motion.box.checked;
  if (on && asks) void asks.call(DeviceMotionEvent).catch(() => undefined);
  app.update((s) => (s.motion = on));
  if (!on && tilt.rest()) stage?.lean(0, 0, 0);
});
// A tap on a model gives a short buzz, where the phone can.
if (stage) {
  stage.onTap = () => {
    if (!app.state.motion) return;
    try {
      navigator.vibrate?.(12);
    } catch {
      // Not every browser allows it.
    }
  };
}

el.prop.innerHTML =
  `<option value="">${t('None')}</option>` + PROPS.map((p) => `<option value="${p.id}">${p.label}</option>`).join('');
el.prop.addEventListener('change', () => app.update((s) => (s.prop = el.prop.value || null)));

el.hide.addEventListener('change', () => app.update((s) => (s.hideNumbers = el.hide.checked)));
el.hideToggle.addEventListener('click', () => app.update((s) => (s.hideNumbers = !s.hideNumbers)));

// ── A picture of the comparison, to keep or send ───────────────────────────

const picture = {
  box: $('picture-sheet'),
  img: $<HTMLImageElement>('picture-img'),
  help: $('picture-help'),
  download: $<HTMLAnchorElement>('picture-download'),
  share: $<HTMLButtonElement>('picture-share'),
  /** What the file is called when it is saved or shared. */
  name: 'calibre.png',
};
/** Put a picture in the sheet that offers it for saving or sending. */
function showPicture(url: string, title: string, name: string): void {
  $('picture-title').textContent = title;
  picture.name = name;
  picture.download.download = name;
  picture.img.src = url;
  // Inside the Claude viewer a page cannot start a download, so only the picture itself is offered there.
  const framed = 'claude' in window;
  picture.share.hidden = !canShare();
  picture.download.hidden = canShare() || framed;
  picture.download.href = url;
  picture.help.textContent = canShare()
    ? t('Share it, or save it to your photos from the share sheet.')
    : framed
      ? t('Press and hold the picture (or right-click it) to save it.')
      : t('Download it, or press and hold the picture to save it.');
  picture.box.hidden = false;
}
$('picture').addEventListener('click', () => {
  if (!stage) return;
  // With numbers hidden the picture carries none either.
  const hidden = app.state.hideNumbers;
  const url = stage.snapshot(hidden ? [] : [...modes[app.state.mode].caption(), 'Calibre'], hidden).toDataURL('image/png');
  showPicture(url, t('Your picture'), 'calibre.png');
});
$('picture-close').addEventListener('click', () => (picture.box.hidden = true));
picture.share.addEventListener('click', async () => {
  if (!(await sharePicture(picture.img.src, picture.name))) {
    picture.help.textContent = t('The share sheet did not open. Press and hold the picture to save it instead.');
  }
});

// ── Real size: match a bank card to the screen once, then show the models at their true size ──

const CARD = { width: 5.398, height: 8.56 };
const sheet = {
  box: $('calibrate'),
  outline: $('card-outline'),
  range: $<HTMLInputElement>('calibrate-range'),
};
const sizeOutline = () => {
  const px = Number(sheet.range.value);
  sheet.outline.style.width = `${(CARD.width * px).toFixed(1)}px`;
  sheet.outline.style.height = `${(CARD.height * px).toFixed(1)}px`;
};
const openCalibrate = () => {
  // A first guess: phones report about 63 CSS pixels to the centimetre, desktop screens about 38.
  sheet.range.value = String(app.state.pxPerCm ?? (matchMedia('(pointer: coarse)').matches ? 63 : 37.8));
  sizeOutline();
  sheet.box.hidden = false;
  sheet.range.focus();
};
sheet.range.addEventListener('input', sizeOutline);
$('calibrate-cancel').addEventListener('click', () => (sheet.box.hidden = true));
$('calibrate-done').addEventListener('click', () => {
  sheet.box.hidden = true;
  app.update((s) => {
    s.pxPerCm = Number(sheet.range.value);
    s.trueSize = true;
  });
});
$('calibrate-open').addEventListener('click', openCalibrate);
el.trueToggle.addEventListener('click', () => {
  if (app.state.trueSize) app.update((s) => (s.trueSize = false));
  else if (app.state.pxPerCm) app.update((s) => (s.trueSize = true));
  else openCalibrate();
});
el.reset.addEventListener('click', () => {
  clear();
  const mode = app.state.mode;
  const keep = { lock: app.state.lock, pxPerCm: app.state.pxPerCm };
  app.state = defaults();
  // Start the cards afresh too, so nothing half-chosen lingers in them.
  mounted = null;
  app.update((s) => Object.assign(s, keep, { mode }));
});

// ── The comparison view: out of the way while reading, or the whole screen ──

const frame = $('app');
const opener = $<HTMLButtonElement>('stage-open');
const fullToggle = $<HTMLButtonElement>('full-toggle');
/** The layout with the models above the cards, where the models take room the cards could use. */
const stacked = matchMedia('(max-width: 899px)');
let small = false;
let full = false;

/** The stage's usual height in pixels: a fixed figure can be eased to and from the strip, a share of the screen cannot. */
const sizeStage = () => frame.style.setProperty('--stage-full', `${Math.round(Math.max(260, frame.clientHeight * 0.47))}px`);
sizeStage();
addEventListener('resize', sizeStage);

/** For a moment after the stage changes size the cards move under the finger by themselves: that is not scrolling. */
let hush = 0;
let run = 0;
let lastTop = 0;

function setSmall(on: boolean): void {
  if (on === small) return;
  small = on;
  frame.classList.toggle('is-min', on);
  opener.hidden = !on;
  hush = performance.now() + 320;
  run = 0;
  stage?.setCompact(on);
  stage?.setGuides(app.state.guides && !on);
}

function setFull(on: boolean): void {
  if (on === full) return;
  full = on;
  if (on) setSmall(false);
  frame.classList.toggle('is-full', on);
  fullToggle.setAttribute('aria-pressed', String(on));
  const label = on ? t('Leave full screen') : t('Full screen');
  fullToggle.setAttribute('aria-label', label);
  fullToggle.title = label;
}

el.scroller.addEventListener(
  'scroll',
  () => {
    const top = el.scroller.scrollTop;
    const moved = top - lastTop;
    lastTop = top;
    if (!stacked.matches || full || app.state.trueSize) return;
    if (performance.now() < hush) return;
    if (top < 12) return setSmall(false);
    // A steady run one way, not a wobble of the thumb.
    run = moved > 0 === run > 0 ? run + moved : moved;
    if (run > 40) setSmall(true);
    else if (run < -40) setSmall(false);
  },
  { passive: true },
);
stacked.addEventListener('change', () => setSmall(false));
opener.addEventListener('click', () => setSmall(false));
fullToggle.addEventListener('click', () => setFull(!full));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && full) setFull(false);
});

// ── The cards as tabs: one section at a time, and a row of names to move between them ──

const tabs = $('tabs');
/** Every section there is: the mode's own, then the ones every mode shares. */
const sections = (): HTMLElement[] => [...el.scroller.querySelectorAll<HTMLElement>(':scope > #mode-panel > .card, :scope > .card, :scope > .foot')];
const sectionId = (section: HTMLElement): string => section.getAttribute('aria-labelledby') ?? section.id;
/** A section's short name for its tab: one it gives itself, or else its heading. */
const sectionName = (section: HTMLElement): string =>
  (section.querySelector('.tab-name') ?? section.querySelector('h2'))?.textContent?.trim() ?? '';

function buildTabs(): void {
  tabs.innerHTML = sections()
    .map((section) => {
      const id = sectionId(section);
      section.setAttribute('role', 'tabpanel');
      return `<button type="button" role="tab" id="tab-${id}" data-v="${id}">${sectionName(section)}</button>`;
    })
    .join('');
}

/** Show the section whose tab is chosen, or the first if that one is not there. */
function showTab(): void {
  const all = sections();
  const want = app.state.tab[app.state.mode];
  const open = all.some((section) => sectionId(section) === want) ? want : sectionId(all[0]);
  for (const section of all) section.classList.toggle('is-off', sectionId(section) !== open);
  for (const tab of tabs.querySelectorAll<HTMLButtonElement>('button')) {
    const on = tab.dataset.v === open;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    // Keep the chosen one in sight in the row, without moving the page.
    if (on && tabs.dataset.open !== open) {
      const left = tab.offsetLeft - tabs.offsetLeft;
      if (left < tabs.scrollLeft + 24 || left + tab.offsetWidth > tabs.scrollLeft + tabs.clientWidth - 24) {
        tabs.scrollLeft = left - (tabs.clientWidth - tab.offsetWidth) / 2;
      }
    }
  }
  tabs.dataset.open = open;
}

const openTab = (id: string) => {
  if (app.state.tab[app.state.mode] === id) return;
  app.update((s) => (s.tab[s.mode] = id));
  // A new section starts at its top, with the models back in view above it.
  el.scroller.scrollTop = 0;
  setSmall(false);
};
pick(tabs, openTab);
// Left and right move along the row, as tabs do.
tabs.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const all = [...tabs.querySelectorAll<HTMLButtonElement>('button')];
  const at = all.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
  const next = all[(at + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
  if (!next) return;
  e.preventDefault();
  openTab(next.dataset.v!);
  tabs.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
});

/** The key over the models as it was last written. */
let drawnKey = '';
el.legend.addEventListener('change', (e) => {
  if (e.target instanceof HTMLSelectElement) modes[app.state.mode].choose(Number(e.target.value));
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
    buildTabs();
  }
  showTab();

  mark(el.mode, s.mode);
  mark(el.unit, s.unit);
  mark(el.views, mode.view());
  el.guides.checked = s.guides;
  motion.box.checked = s.motion;
  el.prop.value = s.prop ?? '';
  const real = s.trueSize && s.pxPerCm !== null;
  // Real size has the whole screen to itself already.
  if (real) setSmall(false);
  $('app').classList.toggle('is-true', real);
  $('app').classList.toggle('is-private', s.hideNumbers);
  $('labels').classList.toggle('is-private', s.hideNumbers);
  el.hide.checked = s.hideNumbers;
  if (s.theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = s.theme;
  theme.value = s.theme;
  secure.checked = s.secure;
  plain.checked = s.plain;
  remind.value = String(s.remind);
  el.hideToggle.setAttribute('aria-pressed', String(s.hideNumbers));
  el.hideToggle.textContent = s.hideNumbers ? t('Show numbers') : t('Hide numbers');
  $('pin-state').textContent = s.lock ? t('on') : t('off');
  $('pin-set').textContent = s.lock ? t('Change') : t('Set a PIN');
  $('pin-remove').hidden = !s.lock;
  el.trueToggle.setAttribute('aria-pressed', String(real));
  el.trueToggle.textContent = real ? t('Leave real size') : t('Real size');
  el.trueState.textContent = s.pxPerCm ? t('calibrated') : t('not calibrated yet');
  $('calibrate-open').textContent = s.pxPerCm ? t('Recalibrate') : t('Calibrate');
  el.hint.textContent = real ? t('Shown at real size. Drag to move around.') : mode.hint();
  stage?.setHintHeight(el.hint.offsetHeight);
  // Yours, then each comparison the view shows, in the order they stand and in their own colours.
  // A view with room for only one of several names it in a list, from which another can be picked.
  const versus = mode.legend();
  const choices = mode.choices();
  const swatch = (slot: number) => `<i class="sw sw-ref${slot ? slot + 1 : ''}"></i>`;
  const key =
    `<span><i class="sw sw-you"></i>${t('You')}</span>` +
    (choices
      ? `<label class="legend-pick">${swatch(versus[0].slot)}<select aria-label="${t('Which comparison this view shows')}">${choices
          .map((c) => `<option value="${c.slot}"${c.slot === versus[0].slot ? ' selected' : ''}>${c.name}</option>`)
          .join('')}</select></label>`
      : versus.map((x) => `<span>${swatch(x.slot)}<b>${x.name}</b></span>`).join(''));
  // Written only when it has changed, so that a list that is open is not pulled out from under a finger.
  if (key !== drawnKey) {
    const held = el.legend.contains(document.activeElement);
    el.legend.innerHTML = drawnKey = key;
    if (held) el.legend.querySelector('select')?.focus();
  }
  el.legend.classList.toggle('is-many', versus.length > 2);
  stage?.setLegendHeight(el.legend.offsetHeight);

  // A mode shows this control only for the view that needs it.
  $('scrub').hidden = true;
  mode.render();
  stage?.setGuides(s.guides && !small);
  stage?.setProp(s.prop, s.unit);
  stage?.setTrueScale(real ? s.pxPerCm : null);
}

// ── PIN lock ────────────────────────────────────────────────────────────────
// The PIN is kept only as a salted SHA-256. It guards the screen, not the storage.

const canHash = typeof crypto !== 'undefined' && !!crypto.subtle;
async function hashPin(salt: string, pin: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pin}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const validPin = (pin: string) => /^\d{4,8}$/.test(pin);

const lock = {
  box: $('lock'),
  pin: $<HTMLInputElement>('lock-pin'),
  msg: $('lock-msg'),
  forgot: $('lock-forgot'),
  finger: $<HTMLButtonElement>('lock-finger'),
};
let started = false;

/** On a phone with a fingerprint reader, that opens the lock too; the PIN always still works. */
async function tryFingerprint(): Promise<void> {
  if (lock.box.hidden || document.hidden) return;
  if (await askFingerprint()) unlock();
}
lock.finger.addEventListener('click', () => void tryFingerprint());
// ── Appearance, and what the numbers mean ───────────────────────────────────

const theme = $<HTMLSelectElement>('theme');
// Set straight away, so that even the lock screen comes up in the chosen colours.
if (app.state.theme !== 'auto') document.documentElement.dataset.theme = app.state.theme;
theme.addEventListener('change', () => app.update((s) => (s.theme = theme.value as AppState['theme'])));

el.panel.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('[data-help]')) $('help').hidden = false;
});
$('help-close').addEventListener('click', () => ($('help').hidden = true));

// ── What only the Android app can do: stay out of screenshots, go by a plain name, remind ──

const secure = $<HTMLInputElement>('secure');
const plain = $<HTMLInputElement>('plain');
const remind = $<HTMLSelectElement>('remind');
const nativeMsg = $('native-msg');
const tell = (text: string) => {
  nativeMsg.textContent = text;
  nativeMsg.hidden = !text;
};
if (privacyAvailable()) {
  $('secure-row').hidden = $('plain-row').hidden = $('plain-note').hidden = false;
  void setSecure(app.state.secure);
  // The phone knows which name the app is under; the saved setting follows it.
  void isPlain().then((on) => {
    if (on !== app.state.plain) app.update((s) => (s.plain = on));
  });
}
if (remindersAvailable()) $('remind-row').hidden = false;
secure.addEventListener('change', () => {
  app.update((s) => (s.secure = secure.checked));
  void setSecure(secure.checked);
});
plain.addEventListener('change', async () => {
  const on = plain.checked;
  tell('');
  if (await setPlain(on)) app.update((s) => (s.plain = on));
  else {
    plain.checked = !on;
    tell(t('The phone would not change the name and icon.'));
  }
});
remind.addEventListener('change', async () => {
  const months = Number(remind.value) as AppState['remind'];
  tell('');
  // The words on the reminder name neither the app nor what it measures.
  if (await setReminder(months, t('A reminder'), t('Time to update your numbers.'))) app.update((s) => (s.remind = months));
  else {
    remind.value = String(app.state.remind);
    tell(t('The phone did not allow the reminder. Check that notifications are allowed for this app.'));
  }
});

// ── Moving to another phone ─────────────────────────────────────────────────

$('backup-make').addEventListener('click', () => backupAll(app.state));
$('backup-restore').addEventListener('click', () =>
  openCodeIn({
    onSet: (saved) => app.update((s) => s.saved.push(saved)),
    onAll: (state) => app.restore(state),
  }),
);

// Nothing here keeps photographs: clear away any that a camera left with the app last time.
void purgeCaptures();

void fingerprintAvailable().then((yes) => {
  lock.finger.hidden = !yes;
  if (yes) void tryFingerprint();
});

/** Cover the app until the PIN is entered. Nothing is drawn underneath before the first unlock. */
function showLock(): void {
  // Under its plain name, the lock does not say what it is the lock of.
  $('lock-title').textContent = app.state.plain ? t('Locked') : t('Calibre is locked');
  $('app').hidden = true;
  lock.box.hidden = false;
  lock.pin.value = '';
  lock.msg.textContent = '';
  lock.forgot.textContent = t('Forgot it? Erase everything');
  delete lock.forgot.dataset.armed;
  lock.pin.focus();
  if (!lock.finger.hidden) void tryFingerprint();
}

function unlock(): void {
  lock.box.hidden = true;
  $('app').hidden = false;
  if (started) return;
  started = true;
  render();
  // A small hello on first load: the models sway once, which also shows they can be touched.
  if (stage && !matchMedia('(prefers-reduced-motion: reduce)').matches) setTimeout(() => stage!.nudge(0.8), 450);
}

$('lock-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const l = app.state.lock;
  if (!l || (await hashPin(l.salt, lock.pin.value)) === l.hash) unlock();
  else {
    lock.msg.textContent = t('That is not the PIN.');
    lock.pin.value = '';
    lock.pin.focus();
  }
});
lock.forgot.addEventListener('click', () => {
  // There is no way to recover a PIN; the only way back in is to start again.
  if (!lock.forgot.dataset.armed) {
    lock.forgot.dataset.armed = '1';
    lock.forgot.textContent = t('This deletes every saved number. Press again to erase.');
    return;
  }
  clear();
  app.state = defaults();
  save(app.state);
  mounted = null;
  started = false;
  unlock();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && app.state.lock && started) showLock();
  // Coming back to a locked app: offer the fingerprint straight away.
  else if (!document.hidden && !lock.box.hidden && !lock.finger.hidden) void tryFingerprint();
});

// Setting, changing and removing the PIN share one small form.
const pin = {
  box: $('pin-sheet'),
  title: $('pin-title'),
  help: $('pin-help'),
  a: $<HTMLInputElement>('pin-a'),
  b: $<HTMLInputElement>('pin-b'),
  msg: $('pin-msg'),
  ok: $('pin-ok'),
};
let removing = false;
const openPin = (remove: boolean) => {
  removing = remove;
  pin.title.textContent = remove ? t('Remove the PIN') : app.state.lock ? t('Change the PIN') : t('Set a PIN');
  pin.help.textContent = remove
    ? t('Enter the current PIN to turn the lock off.')
    : t('Four to eight digits. You will need it every time you open the app. There is no way to recover it.');
  pin.a.placeholder = remove ? t('Current PIN') : t('New PIN');
  pin.b.hidden = remove;
  pin.ok.textContent = remove ? t('Remove') : t('Save');
  pin.a.value = pin.b.value = '';
  pin.msg.textContent = '';
  pin.box.hidden = false;
  pin.a.focus();
};
$('pin-set').addEventListener('click', () => openPin(false));
$('pin-remove').addEventListener('click', () => openPin(true));
$('pin-cancel').addEventListener('click', () => (pin.box.hidden = true));
$('pin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (removing) {
    const l = app.state.lock;
    if (l && (await hashPin(l.salt, pin.a.value)) !== l.hash) {
      pin.msg.textContent = t('That is not the PIN.');
      return;
    }
    pin.box.hidden = true;
    app.update((s) => (s.lock = null));
    return;
  }
  if (!validPin(pin.a.value)) pin.msg.textContent = t('Use four to eight digits.');
  else if (pin.a.value !== pin.b.value) pin.msg.textContent = t('The two do not match.');
  else {
    const salt = newSalt();
    const hash = await hashPin(salt, pin.a.value);
    pin.box.hidden = true;
    app.update((s) => (s.lock = { salt, hash }));
  }
});
const newSalt = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
// Without the browser's hashing there is no safe way to keep a PIN, so the option is not offered.
$('pin-row').hidden = !canHash;

if (app.state.lock && canHash) showLock();
else unlock();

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
    build.textContent = t`Build ${BUILD}.`;
    if (s.kind === 'ready') {
      show(t`Build ${s.build} is downloaded and will be used next time you open the app.`, t('Use it now'), s.restart);
    } else if (s.kind === 'apk') {
      show(t`Build ${s.build} needs a new install. If it will not install over this one, uninstall first.`, t('Get the APK'), () =>
        window.open(s.url, '_blank'),
      );
    } else if (s.kind === 'downloading') {
      build.textContent = t`Build ${BUILD}. Downloading build ${s.build}…`;
    } else if (s.kind === 'checking') {
      build.textContent = t`Build ${BUILD}. Checking…`;
    } else if (s.kind === 'current') {
      build.textContent = t`Build ${BUILD}. Up to date.`;
    } else if (s.build && s.url) {
      // A newer build exists but would not download: say so, and leave a way to get it by hand.
      const url = s.url;
      build.textContent = t`Build ${BUILD}. Build ${s.build} is out but could not be fetched (${s.reason}).`;
      show(t`Build ${s.build} could not be downloaded.`, t('Get the APK'), () => window.open(url, '_blank'));
    } else {
      build.textContent = t`Build ${BUILD}. Could not check for updates (${s.reason}).`;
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
