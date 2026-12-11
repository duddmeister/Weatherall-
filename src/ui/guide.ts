import { clamp } from '../state';
import { decimals, fromCm, toCm, type Unit } from '../lib/units';
import { t } from '../i18n';

/** One step of a measuring guide: a drawing, what to do, and sometimes a number to write down. */
export interface GuideStep {
  title: string;
  text: string;
  /** An SVG drawing, from `art.ts`. */
  art: string;
  field?: {
    label: string;
    /** The value as it stands, in centimetres. */
    get(): number;
    set(cm: number): void;
    limits: [number, number];
  };
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * Walk through a set of steps in a sheet over the app. A step with a field
 * takes the measurement there and then, so the guide ends with the numbers in.
 */
export function openGuide(steps: GuideStep[], unit: Unit): void {
  const box = $('guide');
  const input = $<HTMLInputElement>('guide-input');
  const field = $('guide-field');
  let at = 0;

  const keep = () => {
    const f = steps[at].field;
    const v = Number(input.value.replace(',', '.'));
    if (f && input.value.trim() !== '' && Number.isFinite(v) && v > 0) f.set(clamp(toCm(v, unit), f.limits));
  };
  const show = () => {
    const s = steps[at];
    $('guide-count').textContent = t`Step ${at + 1} of ${steps.length}`;
    $('guide-title').textContent = s.title;
    $('guide-art').innerHTML = s.art;
    $('guide-text').textContent = s.text;
    field.hidden = !s.field;
    if (s.field) {
      $('guide-label').textContent = s.field.label;
      $('guide-unit').textContent = unit;
      input.step = unit === 'cm' ? '0.1' : '0.05';
      input.value = fromCm(s.field.get(), unit).toFixed(decimals(unit));
    }
    $('guide-back').hidden = at === 0;
    $('guide-next').textContent = at === steps.length - 1 ? t('Done') : t('Next');
  };
  const close = () => {
    box.hidden = true;
    $('guide-next').onclick = $('guide-back').onclick = $('guide-close').onclick = null;
    input.onchange = null;
  };

  input.onchange = keep;
  $('guide-next').onclick = () => {
    keep();
    if (at === steps.length - 1) close();
    else {
      at++;
      show();
    }
  };
  $('guide-back').onclick = () => {
    keep();
    at = Math.max(0, at - 1);
    show();
  };
  $('guide-close').onclick = () => {
    keep();
    close();
  };
  show();
  box.hidden = false;
}
