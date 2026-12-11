import type { SummarySection } from '../modes/mode';

/** A page of A4 at 150 dots to the inch: enough to print, small enough to send. */
const W = 1240;
const H = 1754;
const MARGIN = 84;
const INK = '#12181d';
const SOFT = '#56626c';
const LINE = '#d5dbe0';

/** Break text into lines no wider than `max`, measuring with the context's current font. */
export function wrap(measure: (s: string) => number, text: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/**
 * One page that says what is on screen: the picture, then each block of
 * names and values, then the small print. It is always dark on white, whatever
 * the app's theme, because it is meant for paper.
 */
export function drawSummary(o: {
  heading: string;
  date: string;
  picture: HTMLCanvasElement | null;
  sections: SummarySection[];
  foot: string;
  fonts: { display: string; body: string };
}): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const inner = W - 2 * MARGIN;
  const measure = (s: string) => ctx.measureText(s).width;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  let y = MARGIN + 44;
  ctx.fillStyle = INK;
  ctx.font = `700 52px ${o.fonts.display}`;
  ctx.fillText(o.heading, MARGIN, y);
  ctx.font = `500 22px ${o.fonts.body}`;
  ctx.fillStyle = SOFT;
  ctx.textAlign = 'right';
  ctx.fillText(o.date, W - MARGIN, y);
  ctx.textAlign = 'left';
  y += 28;
  ctx.fillStyle = LINE;
  ctx.fillRect(MARGIN, y, inner, 2);
  y += 30;

  if (o.picture) {
    // As wide as the page allows, but never more than a third of its height.
    const scale = Math.min(inner / o.picture.width, 560 / o.picture.height);
    const w = o.picture.width * scale;
    const h = o.picture.height * scale;
    ctx.drawImage(o.picture, MARGIN + (inner - w) / 2, y, w, h);
    y += h + 44;
  }

  // The small print is set first from the bottom up, so the blocks above know where to stop.
  ctx.font = `400 17px ${o.fonts.body}`;
  const footLines = wrap(measure, o.foot, inner);
  const footTop = H - MARGIN - footLines.length * 24;

  for (const s of o.sections) {
    if (y > footTop - 90) break;
    ctx.fillStyle = INK;
    ctx.font = `700 26px ${o.fonts.display}`;
    ctx.fillText(s.title, MARGIN, y);
    y += 16;
    for (const [name, value] of s.rows) {
      if (y > footTop - 50) break;
      y += 30;
      ctx.font = `500 21px ${o.fonts.body}`;
      ctx.fillStyle = SOFT;
      ctx.fillText(name, MARGIN, y);
      ctx.fillStyle = INK;
      ctx.font = `600 21px ${o.fonts.body}`;
      // A long value runs on to further lines under itself.
      const lines = wrap(measure, value, inner - 400);
      lines.forEach((l, i) => ctx.fillText(l, MARGIN + 400, y + i * 28));
      y += (lines.length - 1) * 28;
    }
    if (s.note && y < footTop - 60) {
      y += 34;
      ctx.font = `400 18px ${o.fonts.body}`;
      ctx.fillStyle = SOFT;
      for (const l of wrap(measure, s.note, inner).slice(0, 4)) {
        ctx.fillText(l, MARGIN, y);
        y += 25;
      }
      y -= 25;
    }
    y += 52;
  }

  ctx.font = `400 17px ${o.fonts.body}`;
  ctx.fillStyle = SOFT;
  footLines.forEach((l, i) => ctx.fillText(l, MARGIN, footTop + 20 + i * 24));
  return canvas;
}
