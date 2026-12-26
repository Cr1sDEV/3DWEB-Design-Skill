// Run from a local project with Playwright. No purchases or form submissions.
import { createRequire } from 'node:module';
import { delimiter, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';

export const USAGE = 'node review_site.mjs index.html|http://localhost:PORT carpeta-nueva [chrome|msedge] [--states] [--craft] [--compare prev/report.json]';

export function parseSiteArgs(argv) {
  const pos = [];
  let statesMode = false;
  let craftMode = false;
  let comparePath = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--states') {
      statesMode = true;
    } else if (arg === '--craft') {
      craftMode = true;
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
  return { target, folder, channel, statesMode, craftMode, comparePath, url };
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

function resolveEsmPkgEntry(pkgDir) {
  const pkgJsonPath = join(pkgDir, 'package.json');
  if (!existsSync(pkgJsonPath)) return null;
  try {
    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    const pickExport = (exp) => {
      if (typeof exp === 'string') return exp;
      if (exp && typeof exp === 'object') {
        const rootExp = exp['.'] ?? exp;
        if (typeof rootExp === 'string') return rootExp;
        if (rootExp && typeof rootExp === 'object') {
          return pickExport(rootExp.import ?? rootExp.default ?? rootExp.require ?? rootExp.node);
        }
      }
      return null;
    };
    const rel = pickExport(pkg.exports) || pkg.module || pkg.main || 'index.js';
    const candidate = resolve(pkgDir, rel);
    return existsSync(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function resolvePackagePath(
  specifier,
  { envNodePath = process.env.NODE_PATH, bases = [resolve('package.json'), import.meta.url] } = {},
) {
  for (const base of bases) {
    try {
      return createRequire(base).resolve(specifier);
    } catch { /* try next resolver */ }
  }
  const extraPaths = String(envNodePath || '')
    .split(delimiter)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => resolve(entry));
  if (extraPaths.length) {
    const req = createRequire(bases[0] || resolve('package.json'));
    try {
      return req.resolve(specifier, { paths: extraPaths });
    } catch { /* try direct NODE_PATH entries */ }
    for (const dir of extraPaths) {
      const direct = join(dir, specifier);
      try {
        return req.resolve(direct);
      } catch { /* try ESM package entry */ }
      const esmDirect = resolveEsmPkgEntry(direct) || resolveEsmPkgEntry(join(dir, 'node_modules', specifier));
      if (esmDirect) return esmDirect;
    }
  }
  return null;
}

async function loadPlaywright() {
  const resolved = resolvePackagePath('playwright');
  if (resolved) {
    try {
      return createRequire(resolve('package.json'))(resolved);
    } catch {
      return await import(pathToFileURL(resolved).href);
    }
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

export function parseColorLuma(str) {
  const s = String(str || '').trim();
  if (!s || s === 'transparent' || s === 'none') return null;
  let m = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i);
  if (m) {
    const a = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    if (!(a > 0)) return null;
    return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
  }
  m = s.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/i);
  if (m) {
    const a = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
    if (!(a > 0)) return null;
    return 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
  }
  m = s.match(/oklch\(\s*([\d.]+%?)\s+[\d.]+\s+[\d.]+(?:deg|rad|grad|turn)?(?:\s*\/\s*([\d.]+%?))?\s*\)/i);
  if (m) {
    const a = m[2] === undefined ? 1 : (m[2].endsWith('%') ? parseFloat(m[2]) / 100 : parseFloat(m[2]));
    if (!(a > 0)) return null;
    const l = m[1].endsWith('%') ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
    return Number.isFinite(l) ? l : null;
  }
  return null;
}

export function hasTransitionAll(transitionProperty, transitionDuration) {
  const props = String(transitionProperty || '').split(',').map((s) => s.trim()).filter(Boolean);
  const durs = String(transitionDuration || '').split(',').map((s) => parseFloat(s) || 0);
  if (!props.length || !durs.length) return false;
  return props.some((prop, idx) => prop === 'all' && durs[idx % durs.length] > 0);
}

export function countCoexistingTopBars(bars = []) {
  const fixed = [];
  const sticky = [];
  for (const bar of bars) {
    if (!bar) continue;
    if (bar.position === 'fixed') fixed.push(bar);
    else if (bar.position === 'sticky') sticky.push(bar);
  }
  let maxSticky = 0;
  if (sticky.length) {
    const events = [];
    for (const s of sticky) {
      const start = Number.isFinite(s.containerTop) ? s.containerTop : 0;
      const end = Number.isFinite(s.containerBottom) ? s.containerBottom : start + 10000;
      if (end <= start) continue;
      events.push([start, 1], [end - 2, -1]);
    }
    events.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
    let active = 0;
    for (const [, delta] of events) {
      active += delta;
      if (active > maxSticky) maxSticky = active;
    }
    if (maxSticky === 0 && sticky.length > 0) maxSticky = 1;
  }
  return fixed.length + maxSticky;
}

const AI_COPY_PATTERNS = [
  { label: 'lleva tu … al siguiente nivel', re: /\blleva\s+tu\b[^.!?]{0,48}\bsiguiente\s+nivel\b/i },
  { label: 'eleva tu …', re: /\beleva\s+tu\b/i },
  { label: 'revoluciona tu …', re: /\brevoluciona\s+(?:tu|la\s+forma)\b/i },
  { label: 'potencia tu …', re: /\bpotencia\s+tu\b/i },
  { label: 'transforma tu experiencia', re: /\btransforma\s+tu\s+(?:experiencia|negocio|futuro)\b/i },
  { label: 'soluciones integrales', re: /\bsoluciones\s+integrales\b/i },
  { label: 'todo en un solo lugar', re: /\btodo\s+en\s+un\s+solo\s+lugar\b/i },
  { label: 'descubre el futuro de', re: /\bdescubre\s+el\s+futuro\s+de\b/i },
  { label: 'sin fricciones', re: /\bexperiencia\s+sin\s+fricciones\b/i },
  { label: 'di adiós a', re: /\bdi\s+adi[oó]s\s+a\b/i },
  { label: 'reimagina …', re: /\breimagina(?:r|mos)?\s+(?:tu|el|la|los|las)\b/i },
  { label: 'cutting-edge / next-gen', re: /\b(?:cutting[- ]edge|next[- ]gen(?:eration)?)\b/i },
  { label: 'seamless experience', re: /\bseamless\s+(?:experience|workflow|integration)\b/i },
  { label: 'unlock the power', re: /\bunlock\s+the\s+(?:full\s+)?power\b/i },
  { label: 'say goodbye to', re: /\bsay\s+goodbye\s+to\b/i },
  { label: 'reimagine …', re: /\breimagine\s+(?:your|the|how)\b/i },
  { label: 'game-changer', re: /\bgame[- ]changer\b/i },
  { label: 'lorem ipsum', re: /\blorem\s+ipsum\b/i },
  { label: 'placeholder persona/marca', re: /\b(?:john\s+doe|jane\s+doe|acme\s+corp)\b/i },
];

const AI_SOFT_COPY_PATTERNS = [
  { label: 'no es solo … es …', re: /\bno\s+es\s+solo\b[^.!?\n]{1,42}[,;—–:-]\s*es\s+(?:un|una|el|la|tu)\b/i },
  { label: "it's not just … it's …", re: /\bit['’]s\s+not\s+just\b[^.!?\n]{1,42}[,;—–:-]\s*it['’]s\s+(?:a|an|the|your)\b/i },
];

const UI_DECOR_EMOJI_RE = /[🚀✨💡🔥⚡🎯🌟💎🤖📈🎉🏆💥🧠]/gu;
const GENERIC_FALLBACK_FONT_RE = /^(?:arial|helvetica|times new roman|dejavu sans|liberation sans|sans-serif|serif)$/i;

export function analyzeCraftMetrics(snapshot = {}) {
  const mobileSmallInputs = Math.max(0, Number(snapshot.mobileSmallInputs) || 0);
  const mobileEdgeCramp = Math.max(0, Number(snapshot.mobileEdgeCramp) || 0);

  if (snapshot.mobile === true) {
    const issues = [];
    const warnings = [];
    if (mobileSmallInputs > 0) {
      issues.push(`${mobileSmallInputs} campo(s) de formulario en móvil con fuente <16 px (dispara zoom iOS)`);
    }
    if (mobileEdgeCramp >= 2) {
      warnings.push(`${mobileEdgeCramp} bloques de texto pegados al borde móvil (<8 px)`);
    } else if (mobileEdgeCramp === 1) {
      warnings.push('1 bloque de texto pegado al borde móvil (<8 px)');
    }
    return {
      ok: issues.length === 0,
      mobile: true,
      mobileSmallInputs,
      mobileEdgeCramp,
      issues,
      warnings,
    };
  }

  const bodyFontSize = Number(snapshot.bodyFontSize) || 0;
  const h1FontSize = Number(snapshot.h1FontSize) || 0;
  const h1BodyRatio = bodyFontSize > 0 && h1FontSize > 0
    ? Number((h1FontSize / bodyFontSize).toFixed(2))
    : null;

  const cliches = [];
  const softCliches = [];
  const clicheTexts = Array.isArray(snapshot.clicheTexts) ? snapshot.clicheTexts : [];
  const combinedCopy = clicheTexts.join('\n');
  for (const { label, re } of AI_COPY_PATTERNS) {
    if (re.test(combinedCopy)) cliches.push(label);
  }
  for (const { label, re } of AI_SOFT_COPY_PATTERNS) {
    if (re.test(combinedCopy)) softCliches.push(label);
  }

  let uiEmojiCount = Number.isFinite(Number(snapshot.uiEmojiCount))
    ? Number(snapshot.uiEmojiCount)
    : 0;
  if (Array.isArray(snapshot.uiEmojiTexts) && snapshot.uiEmojiTexts.length) {
    uiEmojiCount = 0;
    for (const txt of snapshot.uiEmojiTexts) {
      const m = String(txt || '').match(UI_DECOR_EMOJI_RE);
      if (m) uiEmojiCount += m.length;
    }
  }

  const gradientH1 = Boolean(snapshot.gradientH1);
  const aiPurpleGlow = Boolean(snapshot.aiPurpleGlow);
  const tinyTextNodes = Math.max(0, Number(snapshot.tinyTextNodes) || 0);
  const wideProseCount = Math.max(0, Number(snapshot.wideProseCount) || 0);
  const totalProse = Math.max(0, Number(snapshot.totalProse) || 0);
  const centeredProse = Math.max(0, Number(snapshot.centeredProse) || 0);
  const centeredProseRatio = totalProse > 0
    ? Number((centeredProse / totalProse).toFixed(2))
    : 0;
  const heroPillCount = Math.max(0, Number(snapshot.heroPillCount) || 0);
  const uniformCardCount = Math.max(0, Number(snapshot.uniformCardCount) || 0);
  const glassCardCount = Math.max(0, Number(snapshot.glassCardCount) || 0);
  const cardInCardCount = Math.max(0, Number(snapshot.cardInCardCount) || 0);
  const stackedStickyCount = Array.isArray(snapshot.rawTopBars)
    ? countCoexistingTopBars(snapshot.rawTopBars)
    : Math.max(0, Number(snapshot.stackedStickyCount) || 0);
  const transitionAllCount = Array.isArray(snapshot.rawControlTransitions)
    ? snapshot.rawControlTransitions.filter(([p, d]) => hasTransitionAll(p, d)).length
    : Math.max(0, Number(snapshot.transitionAllCount) || 0);
  const aboveFoldHeroFail = Boolean(snapshot.aboveFoldHeroFail);
  const missingImgDimensions = Math.max(0, Number(snapshot.missingImgDimensions) || 0);

  const issues = [];
  const warnings = [];

  if (cliches.length) {
    issues.push(`copy cliché de IA: ${cliches.slice(0, 3).join(', ')}`);
  }
  if (softCliches.length) {
    warnings.push(`fórmula retórica repetida de IA: ${softCliches.join(', ')}`);
  }
  if (uiEmojiCount >= 3) {
    issues.push(`${uiEmojiCount} emojis decorativos en titulares/botones`);
  } else if (uiEmojiCount > 0) {
    warnings.push(`${uiEmojiCount} emoji(s) decorativo(s) en titulares/botones`);
  }
  if (gradientH1) {
    issues.push('h1 usa degradado recortado (background-clip: text)');
  }
  if (aiPurpleGlow) {
    issues.push('estética IA genérica (fondo oscuro + degradado morado/índigo-cian)');
  }
  if (aboveFoldHeroFail) {
    issues.push('h1 queda por debajo del primer pliegue en escritorio');
  }
  if (h1BodyRatio !== null && h1BodyRatio < 1.8) {
    issues.push(`escala tipográfica débil (h1/body = ${h1BodyRatio}× < 1.8×)`);
  } else if (h1BodyRatio !== null && h1BodyRatio < 2.2) {
    warnings.push(`escala h1/body moderada (${h1BodyRatio}×; ideal ≥2.4×)`);
  }
  if (tinyTextNodes >= 4) {
    issues.push(`${tinyTextNodes} textos legibles <12 px`);
  } else if (tinyTextNodes > 0) {
    warnings.push(`${tinyTextNodes} texto(s) <12 px`);
  }
  if (wideProseCount >= 2) {
    issues.push(`${wideProseCount} párrafos demasiado anchos (>82 ch)`);
  } else if (wideProseCount === 1) {
    warnings.push('1 párrafo supera 82 ch de medida');
  }
  if (totalProse >= 4 && centeredProseRatio >= 0.75) {
    issues.push(`monotonía centrada (${Math.round(centeredProseRatio * 100)}% de párrafos centrados)`);
  }
  if (heroPillCount > 6) {
    issues.push(`exceso de pastillas en portada (${heroPillCount} > 6)`);
  } else if (heroPillCount > 3) {
    warnings.push(`varias pastillas en portada (${heroPillCount})`);
  }
  if (cardInCardCount >= 2) {
    issues.push(`${cardInCardCount} tarjetas anidadas dentro de otra tarjeta`);
  } else if (cardInCardCount === 1) {
    warnings.push('1 tarjeta anidada dentro de otra tarjeta');
  }
  if (stackedStickyCount >= 2) {
    issues.push(`${stackedStickyCount} barras fijas/sticky apiladas en top: 0`);
  }
  if (transitionAllCount >= 4) {
    issues.push(`${transitionAllCount} controles usan transition: all`);
  } else if (transitionAllCount > 0) {
    warnings.push(`${transitionAllCount} control(es) usa(n) transition: all`);
  }
  if (mobileSmallInputs > 0) {
    issues.push(`${mobileSmallInputs} campo(s) de formulario en móvil con fuente <16 px (dispara zoom iOS)`);
  }
  if (mobileEdgeCramp > 0) {
    warnings.push(`${mobileEdgeCramp} bloque(s) de texto pegado(s) al borde móvil (<8 px)`);
  }
  if (uniformCardCount >= 9) {
    warnings.push(`posible muro de tarjetas idénticas (${uniformCardCount})`);
  }
  if (glassCardCount >= 5) {
    warnings.push(`abuso de glassmorphism (${glassCardCount} paneles con blur)`);
  }
  if (missingImgDimensions > 0) {
    warnings.push(`${missingImgDimensions} imagen(es) visible(s) sin width/height ni aspect-ratio`);
  }
  if (h1FontSize > 0 && snapshot.h1TextWrap && snapshot.h1TextWrap !== 'balance') {
    warnings.push('h1 sin text-wrap: balance');
  }

  const primaryFont = (raw) => String(raw || '').split(',')[0].replace(/['"]/g, '').trim();
  const h1Font = primaryFont(snapshot.h1FontFamily);
  const bodyFont = primaryFont(snapshot.bodyFontFamily);
  if (h1Font && bodyFont && h1Font.toLowerCase() === bodyFont.toLowerCase() && GENERIC_FALLBACK_FONT_RE.test(h1Font)) {
    warnings.push(`tipografía genérica sin emparejamiento display/cuerpo (${h1Font})`);
  }

  return {
    ok: issues.length === 0,
    h1BodyRatio,
    cliches,
    uiEmojiCount,
    gradientH1,
    aiPurpleGlow,
    aboveFoldHeroFail,
    tinyTextNodes,
    wideProseCount,
    centeredProseRatio,
    heroPillCount,
    uniformCardCount,
    glassCardCount,
    cardInCardCount,
    stackedStickyCount,
    transitionAllCount,
    missingImgDimensions,
    mobileSmallInputs,
    mobileEdgeCramp,
    issues,
    warnings,
  };
}

export function compareReports(prev, curr, { craftMode = false } = {}) {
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
    if (craftMode && cur.craft && old.craft && (cur.craft.issues?.length || 0) > (old.craft.issues?.length || 0)) {
      regressions.push(`${k}: +${cur.craft.issues.length - old.craft.issues.length} alertas de oficio`);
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
  const { folder, channel, statesMode, craftMode, comparePath, url } = parseSiteArgs(argv);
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

      const craftScope = label === 'escritorio' ? 'desktop' : (label === 'movil' ? 'mobile' : null);
      const evalResult = await page.evaluate((craftModeScope) => {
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

        const isVisuallyHidden = (el, cs) => {
          const r = el.getBoundingClientRect();
          if (r.width <= 1 && r.height <= 1) return true;
          if (cs.opacity === '0' || cs.clip === 'rect(0px, 0px, 0px, 0px)' || cs.clipPath === 'inset(50%)') return true;
          return false;
        };

        let craftSnapshot = null;
        if (craftModeScope === 'mobile') {
          const isInHiddenOverlayOrScroller = (el) => {
            if (el.closest('[aria-hidden="true"],dialog:not([open]),[data-lead-drawer]:not([data-open="true"]),[data-stagger-drawer]:not([data-open="true"])')) {
              return true;
            }
            let p = el.parentElement;
            while (p && p !== document.body && p !== document.documentElement) {
              const pcs = getComputedStyle(p);
              if (/^(?:auto|scroll|hidden|clip)$/.test(pcs.overflowX) && p.scrollWidth > p.clientWidth + 2) {
                return true;
              }
              p = p.parentElement;
            }
            return false;
          };
          let mobileSmallInputs = 0;
          for (const el of visible('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="submit"]):not([type="button"]):not([type="reset"]),select,textarea').slice(0, 120)) {
            const cs = getComputedStyle(el);
            if (isVisuallyHidden(el, cs) || isInHiddenOverlayOrScroller(el)) continue;
            if ((parseFloat(cs.fontSize) || 16) < 15.5) mobileSmallInputs++;
          }
          let mobileEdgeCramp = 0;
          for (const el of visible('h1,h2,p').slice(0, 120)) {
            if (el.closest('header,nav,footer,[data-sticky-dock],[data-marquee]')) continue;
            if (isInHiddenOverlayOrScroller(el)) continue;
            if (el.innerText.trim().length < 24) continue;
            const cs = getComputedStyle(el);
            if (isVisuallyHidden(el, cs)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 100 || r.right <= 0 || r.left >= innerWidth) continue;
            const textLeft = r.left + (parseFloat(cs.paddingLeft) || 0);
            const textRightGap = (innerWidth - r.right) + (parseFloat(cs.paddingRight) || 0);
            if (textLeft < 7.5 || textRightGap < 7.5) mobileEdgeCramp++;
          }
          craftSnapshot = {
            mobile: true,
            width: innerWidth,
            mobileSmallInputs,
            mobileEdgeCramp,
          };
        } else if (craftModeScope === 'desktop') {
          const parseColor = (str) => {
            const s = String(str || '').trim();
            if (!s || s === 'transparent' || s === 'none') return null;
            let m = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i);
            if (m) {
              const a = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
              if (!(a > 0)) return null;
              return (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
            }
            m = s.match(/color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/i);
            if (m) {
              const a = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
              if (!(a > 0)) return null;
              return 0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3]);
            }
            m = s.match(/oklch\(\s*([\d.]+%?)\s+[\d.]+\s+[\d.]+(?:deg|rad|grad|turn)?(?:\s*\/\s*([\d.]+%?))?\s*\)/i);
            if (m) {
              const a = m[2] === undefined ? 1 : (m[2].endsWith('%') ? parseFloat(m[2]) / 100 : parseFloat(m[2]));
              if (!(a > 0)) return null;
              const l = m[1].endsWith('%') ? parseFloat(m[1]) / 100 : parseFloat(m[1]);
              return Number.isFinite(l) ? l : null;
            }
            return null;
          };
          const hasDarkGradientStop = (bgImg) => {
            if (!/gradient\(/i.test(bgImg || '')) return false;
            const matches = [...String(bgImg).matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/gi)];
            return matches.some((m) => {
              if (m[4] !== undefined && Number(m[4]) < 0.6) return false;
              const l = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255;
              return l < 0.14;
            });
          };
          const hasPurpleGradient = (bgImg) => {
            if (!/gradient\(/i.test(bgImg || '')) return false;
            const matches = [...String(bgImg).matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/gi)];
            let purple = false;
            let cyanOrPink = false;
            for (const m of matches) {
              const r = Number(m[1]), g = Number(m[2]), b = Number(m[3]);
              if (r >= 70 && r <= 205 && g >= 35 && g <= 135 && b >= 200 && b - g >= 65) purple = true;
              if ((b >= 180 && g >= 140 && r <= 90) || (r >= 200 && b >= 160 && g <= 110)) cyanOrPink = true;
            }
            return purple && (cyanOrPink || matches.length >= 2);
          };

          const bodyCs = getComputedStyle(document.body);
          const h1 = visible('h1').find((el) => !isVisuallyHidden(el, getComputedStyle(el))) || null;
          const h1Cs = h1 ? getComputedStyle(h1) : null;
          const h1Rect = h1 ? h1.getBoundingClientRect() : null;
          const aboveFoldHeroFail = Boolean(h1 && h1Cs && h1Rect && h1Rect.top >= innerHeight - 20);
          const gradientH1 = Boolean(
            h1Cs &&
            (h1Cs.backgroundClip === 'text' || h1Cs.webkitBackgroundClip === 'text') &&
            /gradient\(/i.test(h1Cs.backgroundImage) &&
            (h1Cs.color === 'rgba(0, 0, 0, 0)' || h1Cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)'),
          );

          const heroCandidates = [document.documentElement, document.body, ...visible('main, section, header').slice(0, 4)];
          let aiPurpleGlow = false;
          for (const el of heroCandidates) {
            const cs = getComputedStyle(el);
            const luma = parseColor(cs.backgroundColor);
            const isDarkSurface = (luma !== null && luma < 0.16) || hasDarkGradientStop(cs.backgroundImage);
            if (isDarkSurface && hasPurpleGradient(cs.backgroundImage)) {
              aiPurpleGlow = true;
              break;
            }
          }

          const clicheTexts = visible('h1,h2,h3,p,blockquote')
            .slice(0, 120)
            .map((e) => e.innerText.trim())
            .filter(Boolean);
          const uiEmojiTexts = visible('h1,h2,h3,button,a[href],[role="button"],[class*="badge"],[class*="pill"]')
            .slice(0, 120)
            .map((e) => e.innerText.trim())
            .filter(Boolean);

          let tinyTextNodes = 0;
          for (const el of visible('p,li,a,button,span,label,small,td,th,dd,dt').slice(0, 400)) {
            const hasDirectText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
            if (!hasDirectText) continue;
            const cs = getComputedStyle(el);
            if (isVisuallyHidden(el, cs)) continue;
            if (parseFloat(cs.fontSize) < 11.5) tinyTextNodes++;
          }

          let wideProseCount = 0;
          let centeredProse = 0;
          let totalProse = 0;
          for (const p of visible('p').slice(0, 120)) {
            const txt = p.innerText.trim();
            if (txt.length < 90) continue;
            const cs = getComputedStyle(p);
            if (isVisuallyHidden(p, cs)) continue;
            const r = p.getBoundingClientRect();
            const fs = parseFloat(cs.fontSize) || 16;
            totalProse++;
            if (cs.textAlign === 'center') centeredProse++;
            if (r.width / (fs * 0.52) > 82) wideProseCount++;
          }

          let heroPillCount = 0;
          for (const el of visible('span,div,p').slice(0, 260)) {
            if (el.closest('header,nav,button,a')) continue;
            const txt = el.innerText.trim();
            if (!txt || txt.length > 42 || el.children.length > 2) continue;
            const r = el.getBoundingClientRect();
            if (r.top < 0 || r.top > innerHeight || r.height < 16 || r.height > 42 || r.width < 36 || r.width > 260) continue;
            const cs = getComputedStyle(el);
            const rad = parseFloat(cs.borderTopLeftRadius) || 0;
            const hasBgOrBorder = (parseColor(cs.backgroundColor) !== null) || (parseFloat(cs.borderTopWidth) > 0 && parseColor(cs.borderTopColor) !== null);
            if (rad >= 16 && hasBgOrBorder) heroPillCount++;
          }

          const cardClusters = new Map();
          let glassCardCount = 0;
          for (const el of visible('article,section > div > div,section li').slice(0, 220)) {
            if (el.closest('header,nav,aside,[data-sticky-dock]')) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 140 || r.height < 90 || r.width > 560) continue;
            const cs = getComputedStyle(el);
            const rad = Math.round(parseFloat(cs.borderTopLeftRadius) || 0);
            const hasShadow = Boolean(cs.boxShadow && cs.boxShadow !== 'none' && !/^\s*inset\b/i.test(cs.boxShadow));
            const hasBorder = parseFloat(cs.borderTopWidth) > 0 && parseColor(cs.borderTopColor) !== null;
            const hasBlur = /blur\(/i.test(cs.backdropFilter || cs.webkitBackdropFilter || '');
            if (hasBlur) glassCardCount++;
            if (rad >= 8 && (hasShadow || hasBorder)) {
              const key = `${Math.round(rad / 4) * 4}:${hasShadow ? 1 : 0}:${hasBorder ? 1 : 0}`;
              cardClusters.set(key, (cardClusters.get(key) || 0) + 1);
            }
          }
          const uniformCardCount = cardClusters.size ? Math.max(...cardClusters.values()) : 0;

          const cardNodes = new Map();
          const cardCandidates = [...visible('article,li').slice(0, 200), ...visible('div').slice(0, 500)];
          for (const el of cardCandidates) {
            if (cardNodes.has(el)) continue;
            if (el.closest('header,nav,dialog,table,form,fieldset,[data-sticky-dock],[data-accordion-gallery],[data-before-after],[role="tabpanel"]')) continue;
            if (el.matches('[data-craft-media]')) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 140 || r.height < 80 || r.width > 680) continue;
            const cs = getComputedStyle(el);
            if (isVisuallyHidden(el, cs)) continue;
            const rad = parseFloat(cs.borderTopLeftRadius) || 0;
            const hasShadow = Boolean(cs.boxShadow && cs.boxShadow !== 'none' && !/^\s*inset\b/i.test(cs.boxShadow));
            const hasAllBorders =
              parseFloat(cs.borderTopWidth) > 0 &&
              parseFloat(cs.borderRightWidth) > 0 &&
              parseFloat(cs.borderBottomWidth) > 0 &&
              parseFloat(cs.borderLeftWidth) > 0 &&
              parseColor(cs.borderTopColor) !== null;
            if (rad >= 6 && (hasAllBorders || hasShadow)) {
              cardNodes.set(el, r);
            }
          }
          let cardInCardCount = 0;
          for (const [el, r] of cardNodes) {
            let p = el.parentElement;
            while (p) {
              if (cardNodes.has(p)) {
                const pr = cardNodes.get(p);
                if (pr.width - r.width >= 12 || pr.height - r.height >= 12) {
                  cardInCardCount++;
                }
                break;
              }
              p = p.parentElement;
            }
          }

          const topPinned = [];
          for (const el of visible('header,nav,div,section,aside').slice(0, 320)) {
            if (el.matches('[data-scroll-progress]')) continue;
            const cs = getComputedStyle(el);
            if (isVisuallyHidden(el, cs)) continue;
            if (cs.position !== 'sticky' && cs.position !== 'fixed') continue;
            const topPx = cs.top === 'auto' ? NaN : parseFloat(cs.top);
            if (!Number.isFinite(topPx) || topPx < -4 || topPx > 120) continue;
            const r = el.getBoundingClientRect();
            if (r.height < 24 || r.height > 140 || r.width < innerWidth * 0.5) continue;
            if (cs.position === 'fixed' && (r.top < -4 || r.top > 140)) continue;
            if (topPinned.some((item) => item.el.contains(el))) continue;
            for (let i = topPinned.length - 1; i >= 0; i--) {
              if (el.contains(topPinned[i].el)) topPinned.splice(i, 1);
            }
            const parentRect = (el.parentElement || document.body).getBoundingClientRect();
            topPinned.push({
              el,
              position: cs.position,
              top: topPx,
              rectTop: r.top,
              containerTop: parentRect.top + scrollY,
              containerBottom: parentRect.bottom + scrollY,
            });
          }
          const rawTopBars = topPinned.map(({ position, top, rectTop, containerTop, containerBottom }) => ({
            position,
            top,
            rectTop,
            containerTop,
            containerBottom,
          }));

          const rawControlTransitions = [];
          for (const el of visible('a[href],button,[role="button"],input,select,textarea,summary').slice(0, 160)) {
            const cs = getComputedStyle(el);
            if (isVisuallyHidden(el, cs)) continue;
            rawControlTransitions.push([cs.transitionProperty || '', cs.transitionDuration || '']);
          }

          let missingImgDimensions = 0;
          for (const img of visible('img').slice(0, 120)) {
            const r = img.getBoundingClientRect();
            if (r.width < 48 || r.height < 48) continue;
            const hasAttr = parseInt(img.getAttribute('width') || '', 10) > 0 && parseInt(img.getAttribute('height') || '', 10) > 0;
            const cs = getComputedStyle(img);
            const container = img.parentElement?.tagName === 'PICTURE' ? img.parentElement.parentElement : img.parentElement;
            const parentCs = container ? getComputedStyle(container) : null;
            const hasAr = (cs.aspectRatio && cs.aspectRatio !== 'auto') || (parentCs?.aspectRatio && parentCs.aspectRatio !== 'auto');
            const isBoxConstrained = cs.position === 'absolute' || (
              (cs.objectFit === 'cover' || cs.objectFit === 'contain') &&
              parentCs &&
              (parentCs.height !== 'auto' || parentCs.maxHeight !== 'none')
            );
            if (!hasAttr && !hasAr && !isBoxConstrained) missingImgDimensions++;
          }

          craftSnapshot = {
            width: innerWidth,
            bodyFontSize: parseFloat(bodyCs.fontSize) || 16,
            bodyFontFamily: bodyCs.fontFamily || '',
            h1FontSize: h1Cs ? parseFloat(h1Cs.fontSize) || 0 : 0,
            h1FontFamily: h1Cs ? h1Cs.fontFamily || '' : '',
            h1TextWrap: h1Cs ? h1Cs.textWrap || '' : '',
            gradientH1,
            aiPurpleGlow,
            aboveFoldHeroFail,
            clicheTexts,
            uiEmojiTexts,
            tinyTextNodes,
            wideProseCount,
            centeredProse,
            totalProse,
            heroPillCount,
            uniformCardCount,
            glassCardCount,
            cardInCardCount,
            rawTopBars,
            rawControlTransitions,
            missingImgDimensions,
          };
        }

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
          craftSnapshot,
        };
      }, craftScope);

      for (const msg of evalResult.contextLostEvents) {
        errors.add(msg.slice(0, 140));
      }

      const { stats, canvases, canvasInfos, craftSnapshot } = evalResult;
      const canvasBlank = !opts.noWebGL && stats.canvas
        ? await inspectCanvasesBlank(page, canvasInfos)
        : false;
      await writeFile(join(folder, `${label}.png`), image, { flag: 'wx' });
      const entry = { ...stats, canvasBlank, errors: [...errors].slice(0, 8), canvases };
      if (craftSnapshot) {
        entry.craft = analyzeCraftMetrics(craftSnapshot);
      }
      report.views[label] = entry;
      console.log(label, JSON.stringify(entry));
      if (stats.overflow > 1 || stats.broken || stats.unnamed || canvasBlank || errors.size) process.exitCode = 2;
      if (craftMode && entry.craft) {
        console.log(label === 'escritorio' ? 'oficio' : `oficio-${label}`, JSON.stringify(entry.craft));
        if (!entry.craft.ok) process.exitCode = 2;
      }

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
      const regressions = compareReports(prev, report, { craftMode });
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
