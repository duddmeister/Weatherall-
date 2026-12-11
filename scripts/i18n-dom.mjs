// Lists the text that sits in the page's markup (index.html and the cards each mode builds), by
// running the app and asking it. Writes src/i18n/dom-keys.json.
//
//   npm run build && npx vite preview --port 4173 &
//   node scripts/i18n-dom.mjs
//
// Needs Playwright with a Chromium; it is not one of the project's dependencies.

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'src/i18n/dom-keys.json');

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ locale: 'en-US' })).newPage();
await page.goto((process.argv[2] ?? 'http://localhost:4173/') + '?i18n=collect');
await page.waitForTimeout(1500);
// Each mode's cards are written when it is first shown.
await page.click('#mode button[data-v="bust"]');
await page.waitForTimeout(500);
await page.click('#mode button[data-v="penis"]');
await page.waitForTimeout(500);
const keys = await page.evaluate(() => [...globalThis.__i18n].sort());
await browser.close();
writeFileSync(out, JSON.stringify(keys, null, 1) + '\n');
console.log(`${keys.length} keys written to ${out}`);
