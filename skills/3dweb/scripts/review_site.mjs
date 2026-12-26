// Run from a local project with Playwright. No purchases or form submissions.
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

export const USAGE = 'node review_site.mjs index.html|http://localhost:PORT carpeta-nueva [chrome|msedge] [--states] [--compare prev/report.json]';

export function parseSiteArgs(argv) {
  const pos = [];
  let statesMode = false;
  let comparePath = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--states') {
      statesMode = true;
    } else if (arg === '--compare') {
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) throw Error(USAGE);
      comparePath = next;
      i++;
    } else if (arg.startsWith('-')) {
      throw Error(USAGE);
    } else {
      pos.push(arg);
    }
  }
  const [target, folder, channel] = pos;
  if (!target || !folder || pos.length > 3 || (channel && !['chrome', 'msedge'].includes(channel))) {
    throw Error(USAGE);
  }
  const url = /^https?:\/\//i.test(target) ? new URL(target) : pathToFileURL(resolve(target));
  if (url.protocol !== 'file:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw Error('Usa una página local de desarrollo');
  }
  return { target, folder, channel, statesMode, comparePath, url };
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

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

export function decodePngRgba(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw Error('PNG no válido');
  }
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let compression = 0;
  let filterMethod = 0;
  let interlace = 0;
  let plte = null;
  let trns = null;
  const idatChunks = [];

  let offset = 8;
  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buf.length) throw Error('Chunk PNG truncado');
    if (type === 'IHDR') {
      if (len < 13) throw Error('IHDR PNG no válido');
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      compression = buf[dataStart + 10];
      filterMethod = buf[dataStart + 11];
      interlace = buf[dataStart + 12];
    } else if (type === 'PLTE') {
      plte = buf.subarray(dataStart, dataEnd);
    } else if (type === 'tRNS') {
      trns = buf.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  const channelMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelMap[colorType];
  if (!(width > 0 && height > 0) || !channels || compression !== 0 || filterMethod !== 0 || interlace !== 0 ||
      (bitDepth !== 8 && bitDepth !== 16) || (colorType === 3 && (!plte || bitDepth !== 8)) || !idatChunks.length) {
    throw Error('Formato PNG no soportado');
  }

  const bps = bitDepth === 16 ? 2 : 1;
  const bpp = channels * bps;
  const stride = width * bpp;
  const raw = inflateSync(Buffer.concat(idatChunks));
  if (raw.length < height * (stride + 1)) throw Error('Datos PNG incompletos');

  const rgba = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  let curr = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const rowOff = y * (stride + 1);
    const filter = raw[rowOff];
    const srcStart = rowOff + 1;
    if (filter === 0) {
      curr.set(raw.subarray(srcStart, srcStart + stride));
    } else if (filter === 1) {
      for (let i = 0; i < stride; i++) {
        curr[i] = (raw[srcStart + i] + (i >= bpp ? curr[i - bpp] : 0)) & 0xff;
      }
    } else if (filter === 2) {
      for (let i = 0; i < stride; i++) {
        curr[i] = (raw[srcStart + i] + prev[i]) & 0xff;
      }
    } else if (filter === 3) {
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? curr[i - bpp] : 0;
        const b = prev[i];
        curr[i] = (raw[srcStart + i] + ((a + b) >> 1)) & 0xff;
      }
    } else if (filter === 4) {
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? curr[i - bpp] : 0;
        const b = prev[i];
        const c = i >= bpp ? prev[i - bpp] : 0;
        curr[i] = (raw[srcStart + i] + paethPredictor(a, b, c)) & 0xff;
      }
    } else {
      throw Error(`Filtro PNG no soportado: ${filter}`);
    }

    const rowOut = y * width * 4;
    if (colorType === 6 && bps === 1) {
      rgba.set(curr, rowOut);
    } else {
      for (let x = 0; x < width; x++) {
        const si = x * bpp;
        const di = rowOut + x * 4;
        if (colorType === 6) {
          rgba[di] = curr[si];
          rgba[di + 1] = curr[si + 2];
          rgba[di + 2] = curr[si + 4];
          rgba[di + 3] = curr[si + 6];
        } else if (colorType === 2) {
          rgba[di] = curr[si];
          rgba[di + 1] = curr[si + bps];
          rgba[di + 2] = curr[si + 2 * bps];
          rgba[di + 3] = 255;
        } else if (colorType === 0) {
          const g = curr[si];
          rgba[di] = g;
          rgba[di + 1] = g;
          rgba[di + 2] = g;
          rgba[di + 3] = 255;
        } else if (colorType === 4) {
          const g = curr[si];
          rgba[di] = g;
          rgba[di + 1] = g;
          rgba[di + 2] = g;
          rgba[di + 3] = curr[si + bps];
        } else if (colorType === 3) {
          const p = curr[si];
          rgba[di] = plte[p * 3] ?? 0;
          rgba[di + 1] = plte[p * 3 + 1] ?? 0;
          rgba[di + 2] = plte[p * 3 + 2] ?? 0;
          rgba[di + 3] = trns && p < trns.length ? trns[p] : 255;
        }
      }
    }

    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return { width, height, data: rgba };
}

export function analyzePngBlank(pngBuffer) {
  const { width, height, data } = decodePngRgba(pngBuffer);
  const gw = 32;
  const gh = 32;
  const grid = new Uint8Array(gw * gh * 4);

  if (width >= gw && height >= gh) {
    const sums = new Float64Array(gw * gh * 4);
    const counts = new Uint32Array(gw * gh);
    const stepX = width > 1024 ? 2 : 1;
    const stepY = height > 1024 ? 2 : 1;
    for (let y = 0; y < height; y += stepY) {
      const gy = Math.min(gh - 1, Math.floor((y * gh) / height));
      const rowOff = y * width * 4;
      for (let x = 0; x < width; x += stepX) {
        const gx = Math.min(gw - 1, Math.floor((x * gw) / width));
        const cell = gy * gw + gx;
        const c4 = cell * 4;
        const si = rowOff + x * 4;
        sums[c4] += data[si];
        sums[c4 + 1] += data[si + 1];
        sums[c4 + 2] += data[si + 2];
        sums[c4 + 3] += data[si + 3];
        counts[cell]++;
      }
    }
    for (let cell = 0; cell < gw * gh; cell++) {
      const n = counts[cell] || 1;
      const c4 = cell * 4;
      grid[c4] = Math.round(sums[c4] / n);
      grid[c4 + 1] = Math.round(sums[c4 + 1] / n);
      grid[c4 + 2] = Math.round(sums[c4 + 2] / n);
      grid[c4 + 3] = Math.round(sums[c4 + 3] / n);
    }
  } else {
    for (let gy = 0; gy < gh; gy++) {
      const sy = Math.min(height - 1, Math.floor((gy * height) / gh));
      for (let gx = 0; gx < gw; gx++) {
        const sx = Math.min(width - 1, Math.floor((gx * width) / gw));
        const si = (sy * width + sx) * 4;
        const di = (gy * gw + gx) * 4;
        grid[di] = data[si];
        grid[di + 1] = data[si + 1];
        grid[di + 2] = data[si + 2];
        grid[di + 3] = data[si + 3];
      }
    }
  }

  let diff = 0;
  for (let i = 4; i < grid.length; i += 4) {
    const delta = Math.abs(grid[i] - grid[0]) +
      Math.abs(grid[i + 1] - grid[1]) +
      Math.abs(grid[i + 2] - grid[2]) +
      Math.abs(grid[i + 3] - grid[3]);
    if (delta > 12) diff++;
  }
  return diff < 16;
}

export function selectCanvasesToCheck(canvasInfos) {
  const nonZero = (canvasInfos || []).filter((c) => !c.zeroSized);
  if (!nonZero.length) return [];
  const chosen = [];
  const seen = new Set();
  const byArea = [...nonZero].sort((a, b) => b.area - a.area);
  // Largest visible canvas (covers main 2D or 3D canvas)
  chosen.push(byArea[0]);
  seen.add(byArea[0].domIndex);
  // Plus all visible WebGL canvases (up to 4 largest)
  for (const c of byArea) {
    if (c.isWebGL && !seen.has(c.domIndex) && chosen.length < 5) {
      chosen.push(c);
      seen.add(c.domIndex);
    }
  }
  return chosen;
}

export function compareReports(prev, curr) {
  const regressions = [];
  for (const [k, cur] of Object.entries(curr.views || {})) {
    const old = prev?.views?.[k];
    if (!old) continue;
    if ((cur.errors?.length || 0) > (old.errors?.length || 0)) {
      regressions.push(`${k}: +${cur.errors.length - old.errors.length} errores`);
    }
    if ((cur.overflow || 0) > (old.overflow || 0) + 1) {
      regressions.push(`${k}: overflow ${old.overflow}->${cur.overflow}`);
    }
    if (cur.canvasBlank && !old.canvasBlank) {
      regressions.push(`${k}: canvas vacío`);
    }
    if ((cur.broken || 0) > (old.broken || 0)) {
      regressions.push(`${k}: +${cur.broken - old.broken} img rotas`);
    }
    if ((cur.unnamed || 0) > (old.unnamed || 0)) {
      regressions.push(`${k}: +${cur.unnamed - old.unnamed} controles sin nombre`);
    }
  }
  if (prev?.states?.changed === true && !curr?.states?.changed) {
    regressions.push('estados: dejó de cambiar tras interacción');
  }
  if (prev?.states?.tested === true && curr?.states?.tested === true) {
    if ((curr.states.overflow || 0) > (prev.states.overflow || 0) + 1) {
      regressions.push(`estados: overflow ${prev.states.overflow || 0}->${curr.states.overflow || 0}`);
    }
    if ((curr.states.errors?.length || 0) > (prev.states.errors?.length || 0)) {
      regressions.push(`estados: +${curr.states.errors.length - (prev.states.errors?.length || 0)} errores`);
    }
    if (prev.states.canvasChanged === true && curr.states.canvasChanged === false) {
      regressions.push('estados: canvas dejó de actualizarse');
    }
  }
  return regressions;
}

async function inspectCanvasesBlank(page, canvasInfos) {
  if (!canvasInfos.length) return false;
  // Visible WebGL canvas with 0 draw calls is definitively blank (even over CSS gradients)
  if (canvasInfos.some((c) => c.isWebGL && c.drawCalls === 0)) {
    return true;
  }
  const targets = selectCanvasesToCheck(canvasInfos);
  if (!targets.length) return false;
  for (const target of targets) {
    const loc = page.locator('canvas').nth(target.domIndex);
    const box = await loc.boundingBox();
    if (!box || box.width < 1 || box.height < 1) continue;
    const png = await loc.screenshot({ animations: 'disabled', timeout: 8000 });
    if (analyzePngBlank(png)) return true;
  }
  return false;
}

async function captureLargestCanvasPng(page) {
  const bestIndex = await page.evaluate(() => {
    const shown = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
    let best = -1;
    let bestArea = 0;
    const all = [...document.querySelectorAll('canvas')];
    for (let i = 0; i < all.length; i++) {
      const c = all[i];
      if (!shown(c)) continue;
      const r = c.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const area = r.width * r.height;
      if (area > bestArea) {
        bestArea = area;
        best = i;
      }
    }
    return best;
  });
  if (bestIndex < 0) return { index: -1, png: null };
  const loc = page.locator('canvas').nth(bestIndex);
  const box = await loc.boundingBox();
  if (!box || box.width < 1 || box.height < 1) return { index: -1, png: null };
  const png = await loc.screenshot({ animations: 'disabled', timeout: 8000 });
  return { index: bestIndex, png };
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

export async function runReviewSite(argv = process.argv.slice(2)) {
  const { folder, channel, statesMode, comparePath, url } = parseSiteArgs(argv);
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
      } else {
        await page.addInitScript(() => {
          const store = new WeakMap();
          const state = { contextLostEvents: [] };
          const origGetContext = HTMLCanvasElement.prototype.getContext;
          const DRAW_FNS = [
            'drawArrays', 'drawElements',
            'drawArraysInstanced', 'drawElementsInstanced',
            'drawRangeElements', 'drawArraysInstancedANGLE', 'drawElementsInstancedANGLE',
            'multiDrawArraysWEBGL', 'multiDrawElementsWEBGL',
            'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL',
          ];
          const hookDraws = (ctx, rec) => {
            if (!ctx || rec.hooked) return;
            rec.hooked = true;
            for (const fn of DRAW_FNS) {
              if (typeof ctx[fn] === 'function') {
                const orig = ctx[fn];
                ctx[fn] = function (...a) {
                  rec.drawCalls++;
                  return orig.apply(this, a);
                };
              }
            }
            const origGetExt = ctx.getExtension;
            if (typeof origGetExt === 'function') {
              ctx.getExtension = function (name) {
                const ext = origGetExt.call(this, name);
                if (ext && typeof ext === 'object') {
                  for (const fn of DRAW_FNS) {
                    if (typeof ext[fn] === 'function' && !ext[fn].__reviewSiteWrapped) {
                      const orig = ext[fn];
                      const wrapped = function (...a) {
                        rec.drawCalls++;
                        return orig.apply(this, a);
                      };
                      wrapped.__reviewSiteWrapped = true;
                      ext[fn] = wrapped;
                    }
                  }
                }
                return ext;
              };
            }
          };
          HTMLCanvasElement.prototype.getContext = function (type, ...args) {
            const ctx = origGetContext.call(this, type, ...args);
            const kind = String(type || '').toLowerCase();
            let rec = store.get(this);
            if (!rec) {
              rec = { type: null, drawCalls: 0, contextLost: false, hooked: false, lostListener: false };
              store.set(this, rec);
            }
            if (ctx) {
              if (/^webgl2?$|experimental-webgl/.test(kind)) {
                rec.type = kind.includes('2') ? 'webgl2' : 'webgl';
                hookDraws(ctx, rec);
                if (!rec.lostListener) {
                  rec.lostListener = true;
                  this.addEventListener('webglcontextlost', () => {
                    rec.contextLost = true;
                    const tag = this.id ? `#${this.id}` : 'canvas';
                    state.contextLostEvents.push(`webglcontextlost (${tag})`);
                  });
                }
              } else if (!rec.type) {
                rec.type = kind;
              }
            }
            return ctx;
          };
          Object.defineProperty(window, '__reviewSiteTelemetry', {
            value: { store, state },
            configurable: true,
          });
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

      // Capture top-of-page view before any canvas locator screenshot can scroll the document
      const image = await page.screenshot({ animations: 'disabled', timeout: 12000 });

      const evalResult = await page.evaluate(() => {
        const shown = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
        const visible = (query) => [...document.querySelectorAll(query)].filter(shown);
        const unnamed = visible('button,a[href],[role="button"]').filter((e) =>
          !e.innerText.trim() && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') &&
          !e.title && !e.querySelector('img[alt]:not([alt=""])'));

        const telemetry = window.__reviewSiteTelemetry;
        const allCanvases = [...document.querySelectorAll('canvas')];
        const canvasInfos = [];
        let webglCount = 0;
        let totalDrawCalls = 0;
        let contextLostCount = 0;
        let zeroSized = 0;
        let distortedAspect = 0;
        let default300x150 = 0;
        const dprRatios = [];

        for (let domIndex = 0; domIndex < allCanvases.length; domIndex++) {
          const c = allCanvases[domIndex];
          if (!shown(c)) continue;
          const rect = c.getBoundingClientRect();
          const w = rect.width;
          const h = rect.height;
          const isZero = w < 1 || h < 1;
          const rec = telemetry?.store?.get(c);
          const ctxType = rec?.type || null;
          const isWebGL = ctxType === 'webgl' || ctxType === 'webgl2';
          const drawCalls = rec?.drawCalls || 0;
          const contextLost = Boolean(rec?.contextLost);

          if (isZero) zeroSized++;
          if (isWebGL) {
            webglCount++;
            totalDrawCalls += drawCalls;
          }
          if (contextLost) contextLostCount++;
          if (!isZero) {
            if (c.width === 300 && c.height === 150 && (Math.abs(w - 300) > 20 || Math.abs(h - 150) > 20)) {
              default300x150++;
            }
            if (c.width > 0 && c.height > 0) {
              const bufAspect = c.width / c.height;
              const cssAspect = w / h;
              const ratio = Math.max(bufAspect / cssAspect, cssAspect / bufAspect);
              if (ratio > 1.15) distortedAspect++;
              if (dprRatios.length < 6) dprRatios.push(Number((c.width / w).toFixed(2)));
            }
          }
          canvasInfos.push({
            domIndex,
            area: w * h,
            zeroSized: isZero,
            isWebGL,
            drawCalls,
            contextLost,
          });
        }

        const contextLostEvents = telemetry?.state?.contextLostEvents
          ? [...telemetry.state.contextLostEvents]
          : [];

        return {
          stats: {
            width: innerWidth,
            overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
            canvas: canvasInfos.length,
            broken: visible('img').filter((i) => i.complete && !i.naturalWidth).length,
            unnamed: unnamed.length,
          },
          canvases: {
            count: canvasInfos.length,
            webglCount,
            drawCalls: totalDrawCalls,
            contextLost: contextLostCount,
            zeroSized,
            distortedAspect,
            default300x150,
            dprRatios,
          },
          canvasInfos,
          contextLostEvents,
        };
      });

      for (const msg of evalResult.contextLostEvents) {
        errors.add(msg.slice(0, 140));
      }

      const { stats, canvases, canvasInfos } = evalResult;
      const canvasBlank = !opts.noWebGL && stats.canvas
        ? await inspectCanvasesBlank(page, canvasInfos)
        : false;
      await writeFile(join(folder, `${label}.png`), image, { flag: 'wx' });
      const entry = { ...stats, canvasBlank, errors: [...errors].slice(0, 8), canvases };
      report.views[label] = entry;
      console.log(label, JSON.stringify(entry));
      if (stats.overflow > 1 || stats.broken || stats.unnamed || canvasBlank || errors.size) process.exitCode = 2;

      if (statesMode && label === 'escritorio') {
        const found = await findStateControl(page);
        if (found) {
          // Scroll to the control FIRST so scrolling itself never causes false-positive before/after diffs
          await found.locator.scrollIntoViewIfNeeded();
          await page.waitForTimeout(150);
          const beforeShot = await page.screenshot({ animations: 'disabled', timeout: 12000 });
          const beforeCanvasCapture = await captureLargestCanvasPng(page);
          await found.locator.scrollIntoViewIfNeeded();
          let clickError = null;
          try {
            await found.locator.click({ timeout: 5000 });
          } catch (err) {
            clickError = String(err.message || err).split('\n')[0].slice(0, 140);
            errors.add(`click ${found.selector}: ${clickError}`);
          }
          await page.waitForTimeout(950);

          const shot = await page.screenshot({ animations: 'disabled', timeout: 12000 });
          let afterCanvas = null;
          if (beforeCanvasCapture.index >= 0 && beforeCanvasCapture.png) {
            const afterLoc = page.locator('canvas').nth(beforeCanvasCapture.index);
            const afterBox = await afterLoc.boundingBox().catch(() => null);
            if (afterBox && afterBox.width >= 1 && afterBox.height >= 1) {
              afterCanvas = await afterLoc.screenshot({ animations: 'disabled', timeout: 8000 });
            }
          }
          await writeFile(join(folder, 'estados.png'), shot, { flag: 'wx' });
          const ov = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - innerWidth));
          const canvasChanged = beforeCanvasCapture.png && afterCanvas
            ? Buffer.compare(beforeCanvasCapture.png, afterCanvas) !== 0
            : null;
          const pageChanged = Buffer.compare(beforeShot, shot) !== 0;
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
      const regressions = compareReports(prev, report);
      console.log('comparacion', JSON.stringify({ regressions }));
      if (regressions.length) process.exitCode = 2;
    }
    return report;
  } finally {
    await browser.close();
  }
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
  }
}

if (isMainModule()) {
  runReviewSite().catch((err) => {
    console.error(err?.message || String(err));
    process.exitCode = 1;
  });
}
