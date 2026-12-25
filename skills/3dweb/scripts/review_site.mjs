// Run from a local project with Playwright. No purchases or form submissions.
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const rawArgs = process.argv.slice(2), pos = [];
let statesMode = false, comparePath = null;
for (let i = 0; i < rawArgs.length; i++) {
  if (rawArgs[i] === '--states') statesMode = true;
  else if (rawArgs[i] === '--compare' && rawArgs[i + 1]) comparePath = rawArgs[++i];
  else pos.push(rawArgs[i]);
}
const [target, folder, channel] = pos;
if (!target || !folder || (channel && !['chrome', 'msedge'].includes(channel))) {
  console.error('node review_site.mjs index.html|http://localhost:PORT carpeta-nueva [chrome|msedge] [--states] [--compare prev/report.json]');
  process.exit(1);
}
const url = /^https?:\/\//i.test(target) ? new URL(target) : pathToFileURL(resolve(target));
if (url.protocol !== 'file:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
  throw Error('Usa una página local de desarrollo');
}

function shortUrl(raw) {
  try {
    const parsed = new URL(raw);
    const tail = parsed.pathname.split('/').filter(Boolean).slice(-2).join('/');
    return (parsed.protocol === 'file:' ? tail : parsed.host + '/' + tail).slice(0, 72);
  } catch {
    return String(raw || '').slice(0, 72);
  }
}

async function loadPlaywright() {
  const candidates = [resolve('package.json'), import.meta.url];
  for (const base of candidates) {
    try {
      return createRequire(base)('playwright');
    } catch { /* try next resolver */ }
  }
  try {
    return await import('playwright');
  } catch {
    throw Error('No se encontró playwright (instala playwright en el proyecto o en NODE_PATH)');
  }
}

async function isCanvasBlank(page) {
  const loc = page.locator('canvas:visible').first();
  if (!await loc.count()) return false;
  const png = await loc.screenshot({ animations: 'disabled', timeout: 8000 });
  const b64 = png.toString('base64');
  return page.evaluate(async (data) => {
    const blob = await (await fetch('data:image/png;base64,' + data)).blob();
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    g.drawImage(bmp, 0, 0, 32, 32);
    bmp.close();
    const px = g.getImageData(0, 0, 32, 32).data;
    let diff = 0;
    for (let i = 4; i < px.length; i += 4) {
      if (Math.abs(px[i] - px[0]) + Math.abs(px[i + 1] - px[1]) + Math.abs(px[i + 2] - px[2]) > 12) diff++;
    }
    return diff < 16;
  }, b64);
}

const STATE_SELECTORS = [
  '[data-step]:not([aria-current="step"])',
  '[data-chapter]:not([aria-current="true"])',
  'input[type="radio"][name="finish"]:not(:checked)',
  '[role="tab"]:not([aria-selected="true"])',
  '[role="radio"]:not([aria-checked="true"])',
  '[data-accordion-panel][data-active="false"]',
  '[data-hotspot]',
  '[data-stagger-trigger][aria-expanded="false"]',
  'button[data-fx][aria-pressed="false"]',
  'button[data-fx="line"]:not([aria-current="true"])',
];

async function findStateControl(page) {
  for (const selector of STATE_SELECTORS) {
    const loc = page.locator(selector);
    const n = await loc.count();
    for (let i = 0; i < Math.min(n, 6); i++) {
      const cand = loc.nth(i);
      if (await cand.isVisible() && await cand.isEnabled()) {
        return { locator: cand, selector };
      }
    }
  }
  return null;
}

const VIEWS = [
  ['escritorio', 1440, 960, { phone: false, reduced: false, noWebGL: false }],
  ['movil', 390, 844, { phone: true, reduced: false, noWebGL: false }],
  ['reducido', 1440, 960, { phone: false, reduced: true, noWebGL: false }],
  ['sin-webgl', 360, 800, { phone: true, reduced: true, noWebGL: true }],
];

const reportFile = join(folder, 'report.json');
if (existsSync(reportFile)) {
  throw Error(`Ya existe ${reportFile}; elige una carpeta nueva para no sobrescribir la referencia`);
}

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel });
const report = { target: url.href, views: {}, states: null };
try {
  await mkdir(folder, { recursive: true });
  for (const [label, width, height, opts] of VIEWS) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: opts.phone,
      hasTouch: opts.phone,
      reducedMotion: opts.reduced ? 'reduce' : 'no-preference',
      serviceWorkers: 'block',
    });
    if (opts.noWebGL) {
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return /webgl/i.test(type) ? null : get.call(this, type, ...args);
        };
      });
    }
    const errors = new Set();
    page.on('pageerror', (e) => errors.add(e.message.slice(0, 140)));
    page.on('console', (m) => { if (m.type() === 'error') errors.add(m.text().slice(0, 140)); });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.add(`${r.status()} ${r.request().resourceType()} ${shortUrl(r.url())}`);
    });
    page.on('requestfailed', (req) => {
      const reason = req.failure()?.errorText || 'failed';
      if (reason === 'net::ERR_ABORTED') return;
      errors.add(`net ${req.resourceType()} ${shortUrl(req.url())} (${reason})`.slice(0, 140));
    });

    await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.evaluate(() => Promise.race([document.fonts.ready.then(() => true), new Promise((r) => setTimeout(r, 3500))]));
    await page.waitForTimeout(1450);

    const stats = await page.evaluate(() => {
      const shown = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
      const visible = (query) => [...document.querySelectorAll(query)].filter(shown);
      const unnamed = visible('button,a[href],[role="button"]').filter((e) =>
        !e.innerText.trim() && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') &&
        !e.title && !e.querySelector('img[alt]:not([alt=""])'));
      return {
        width: innerWidth,
        overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
        canvas: visible('canvas').length,
        broken: visible('img').filter((i) => i.complete && !i.naturalWidth).length,
        unnamed: unnamed.length,
      };
    });
    const canvasBlank = !opts.noWebGL && stats.canvas ? await isCanvasBlank(page) : false;
    const image = await page.screenshot({ animations: 'disabled', timeout: 12000 });
    await writeFile(join(folder, `${label}.png`), image, { flag: 'wx' });
    const entry = { ...stats, canvasBlank, errors: [...errors].slice(0, 8) };
    report.views[label] = entry;
    console.log(label, JSON.stringify(entry));
    if (stats.overflow > 1 || stats.broken || stats.unnamed || canvasBlank || errors.size) process.exitCode = 2;

    if (statesMode && label === 'escritorio') {
      const found = await findStateControl(page);
      if (found) {
        const canvasLoc = page.locator('canvas:visible').first();
        const hasCanvas = await canvasLoc.count() > 0;
        const beforeCanvas = hasCanvas ? await canvasLoc.screenshot({ animations: 'disabled', timeout: 8000 }) : null;
        await found.locator.scrollIntoViewIfNeeded();
        let clickError = null;
        try {
          await found.locator.click({ timeout: 5000 });
        } catch (err) {
          clickError = String(err.message || err).split('\n')[0].slice(0, 140);
          errors.add(`click ${found.selector}: ${clickError}`);
        }
        await page.waitForTimeout(950);
        const afterCanvas = hasCanvas ? await canvasLoc.screenshot({ animations: 'disabled', timeout: 8000 }) : null;
        const shot = await page.screenshot({ animations: 'disabled', timeout: 12000 });
        await writeFile(join(folder, 'estados.png'), shot, { flag: 'wx' });
        const ov = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
        const canvasChanged = beforeCanvas && afterCanvas ? Buffer.compare(beforeCanvas, afterCanvas) !== 0 : null;
        const pageChanged = Buffer.compare(image, shot) !== 0;
        const changed = !clickError && (canvasChanged === true || pageChanged);
        report.states = {
          tested: true,
          control: found.selector,
          changed,
          canvasChanged,
          overflow: ov,
          errors: [...errors].slice(0, 8),
        };
        console.log('estados', JSON.stringify(report.states));
        if (ov > 1 || !changed || errors.size) process.exitCode = 2;
      } else {
        report.states = { tested: false };
      }
    }
    await page.close();
  }
  await writeFile(reportFile, JSON.stringify(report, null, 2));
  if (comparePath) {
    const prev = JSON.parse(await readFile(resolve(comparePath), 'utf8'));
    const regressions = [];
    for (const [k, cur] of Object.entries(report.views)) {
      const old = prev.views?.[k];
      if (!old) continue;
      if (cur.errors.length > old.errors.length) regressions.push(`${k}: +${cur.errors.length - old.errors.length} errores`);
      if (cur.overflow > old.overflow + 1) regressions.push(`${k}: overflow ${old.overflow}->${cur.overflow}`);
      if (cur.canvasBlank && !old.canvasBlank) regressions.push(`${k}: canvas vacío`);
      if (cur.broken > old.broken) regressions.push(`${k}: +${cur.broken - old.broken} img rotas`);
      if (cur.unnamed > old.unnamed) regressions.push(`${k}: +${cur.unnamed - old.unnamed} controles sin nombre`);
    }
    console.log('comparacion', JSON.stringify({ regressions }));
    if (regressions.length) process.exitCode = 2;
  }
} finally {
  await browser.close();
}
