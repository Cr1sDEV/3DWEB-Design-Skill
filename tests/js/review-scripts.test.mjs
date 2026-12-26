import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

import {
  parseGlbArgs,
  validateGlbBuffer,
  resolvePackagePath as resolveGlbPackagePath,
  findPackageRoot,
} from '../../skills/3dweb/scripts/review_glb.mjs';
import {
  parseSiteArgs,
  resolvePackagePath,
  parseColorLuma,
  hasTransitionAll,
  countCoexistingTopBars,
  decodePngRgba,
  analyzePngBlank,
  selectCanvasesToCheck,
  analyzeCraftMetrics,
  compareReports,
} from '../../skills/3dweb/scripts/review_site.mjs';

const REVIEW_SITE = resolve('skills/3dweb/scripts/review_site.mjs');
const REVIEW_GLB = resolve('skills/3dweb/scripts/review_glb.mjs');
const MODEL_STATS = resolve('skills/3dweb/scripts/model_stats.py');
const PYTHON = process.env.PYTHON || 'python3';

function runCmd(bin, args) {
  try {
    const stdout = execFileSync(bin, args, { encoding: 'utf8', stdio: 'pipe' });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return { status: err.status, stderr: String(err.stderr || ''), stdout: String(err.stdout || '') };
  }
}

function runNodeFail(script, args) {
  const res = runCmd(process.execPath, [script, ...args]);
  assert.notEqual(res.status, 0, `expected ${script} to fail`);
  return res;
}

function buildGlb(doc, binChunk = null) {
  const jsonRaw = Buffer.from(typeof doc === 'string' ? doc : JSON.stringify(doc), 'utf8');
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
  const jsonPadded = Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]);

  let binPart = Buffer.alloc(0);
  if (binChunk) {
    const binPad = (4 - (binChunk.length % 4)) % 4;
    const binPadded = Buffer.concat([binChunk, Buffer.alloc(binPad, 0)]);
    const binHdr = Buffer.alloc(8);
    binHdr.writeUInt32LE(binPadded.length, 0);
    binHdr.write('BIN\0', 4, 'ascii');
    binPart = Buffer.concat([binHdr, binPadded]);
  }

  const total = 20 + jsonPadded.length + binPart.length;
  const header = Buffer.alloc(20);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  header.writeUInt32LE(jsonPadded.length, 12);
  header.write('JSON', 16, 'ascii');
  return Buffer.concat([header, jsonPadded, binPart]);
}

function makePngHeader(width, height) {
  const buf = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8; // bitDepth
  buf[25] = 6; // RGBA
  return buf;
}

function makeJpegHeader(width, height) {
  // SOI + APP0 (16 bytes) + SOF0 (length 11, precision 8, height, width)
  const buf = Buffer.alloc(2 + 2 + 16 + 2 + 11);
  let o = 0;
  buf[o++] = 0xff; buf[o++] = 0xd8; // SOI
  buf[o++] = 0xff; buf[o++] = 0xe0; // APP0
  buf.writeUInt16BE(16, o); o += 16;
  buf[o++] = 0xff; buf[o++] = 0xc0; // SOF0
  buf.writeUInt16BE(11, o); o += 2;
  buf[o++] = 8; // precision
  buf.writeUInt16BE(height, o); o += 2;
  buf.writeUInt16BE(width, o);
  return buf;
}

function makeWebpVp8xHeader(width, height) {
  const buf = Buffer.alloc(30);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(22, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  const w = width - 1;
  const h = height - 1;
  buf[24] = w & 0xff; buf[25] = (w >> 8) & 0xff; buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff; buf[28] = (h >> 8) & 0xff; buf[29] = (h >> 16) & 0xff;
  return buf;
}

function makeKtx2Header(width, height) {
  const buf = Buffer.alloc(32);
  Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32LE(width, 20);
  buf.writeUInt32LE(height, 24);
  return buf;
}

// Build a valid compressed PNG buffer with configurable colorType (2=RGB, 6=RGBA) and scanline filter (0..4)
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function encodePng(width, height, rgba, { colorType = 6, filter = 0 } = {}) {
  const bpp = colorType === 2 ? 3 : 4;
  const stride = width * bpp;
  const rows = [];
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const raw = new Uint8Array(stride);
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4;
      const di = x * bpp;
      raw[di] = rgba[si];
      raw[di + 1] = rgba[si + 1];
      raw[di + 2] = rgba[si + 2];
      if (bpp === 4) raw[di + 3] = rgba[si + 3];
    }
    const filtered = Buffer.alloc(stride + 1);
    filtered[0] = filter;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? raw[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) pred = paeth(a, b, c);
      filtered[i + 1] = (raw[i] - pred) & 0xff;
    }
    rows.push(filtered);
    prev = raw;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const idat = deflateSync(Buffer.concat(rows));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('review_site.mjs & review_glb.mjs validation', () => {
  it('review_site rejects missing args, invalid channel, and non-local URLs', () => {
    const r1 = runNodeFail(REVIEW_SITE, []);
    assert.equal(r1.status, 1);
    assert.match(r1.stderr, /review_site\.mjs/);

    const r2 = runNodeFail(REVIEW_SITE, ['index.html', 'out', 'safari']);
    assert.equal(r2.status, 1);

    const r3 = runNodeFail(REVIEW_SITE, ['https://example.com', 'out']);
    assert.notEqual(r3.status, 0);
    assert.match(r3.stderr, /local/);

    const r4 = runNodeFail(REVIEW_SITE, ['index.html', 'out', '--compare']);
    assert.equal(r4.status, 1);
    assert.match(r4.stderr, /review_site\.mjs/);
  });

  it('review_site refuses to overwrite an existing report.json', () => {
    const dir = mkdtempSync(join(tmpdir(), '3dweb-review-'));
    try {
      writeFileSync(join(dir, 'report.json'), '{}');
      const res = runNodeFail(REVIEW_SITE, ['examples/sonda/index.html', dir]);
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /Ya existe/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('review_glb rejects invalid args, non-GLB payloads, truncated chunks, external URIs, and Draco/KTX2 without decoders', () => {
    const dir = mkdtempSync(join(tmpdir(), '3dweb-glb-'));
    try {
      const r1 = runNodeFail(REVIEW_GLB, []);
      assert.equal(r1.status, 1);
      assert.match(r1.stderr, /review_glb\.mjs/);

      const bad = join(dir, 'bad.glb');
      writeFileSync(bad, 'not-a-glb');
      const r2 = runNodeFail(REVIEW_GLB, [bad, join(dir, 'out.png')]);
      assert.equal(r2.status, 1);
      assert.match(r2.stderr, /GLB 2\.0/);

      // Truncated JSON chunk length (chunkLen > bytes.length - 20, even though total == bytes.length)
      const truncBody = Buffer.from('{"asset":{"version":"2.0"}} ');
      const truncHeader = Buffer.alloc(20);
      truncHeader.write('glTF', 0, 'ascii');
      truncHeader.writeUInt32LE(2, 4);
      truncHeader.writeUInt32LE(20 + truncBody.length, 8);
      truncHeader.writeUInt32LE(truncBody.length + 64, 12); // corrupt oversized JSON chunk length
      truncHeader.write('JSON', 16, 'ascii');
      const truncPath = join(dir, 'trunc-json.glb');
      writeFileSync(truncPath, Buffer.concat([truncHeader, truncBody]));
      const rTrunc = runNodeFail(REVIEW_GLB, [truncPath, join(dir, 'out.png')]);
      assert.equal(rTrunc.status, 1);
      assert.match(rTrunc.stderr, /GLB 2\.0/);

      // Truncated BIN chunk length
      const jsonOk = Buffer.from('{"asset":{"version":"2.0"}} ');
      const binHdrBad = Buffer.alloc(8);
      binHdrBad.writeUInt32LE(512, 0); // claims 512 bytes, only 4 follow
      binHdrBad.write('BIN\0', 4, 'ascii');
      const binPayloadShort = Buffer.alloc(4);
      const binTotal = 20 + jsonOk.length + 8 + binPayloadShort.length;
      const binGlbHdr = Buffer.alloc(20);
      binGlbHdr.write('glTF', 0, 'ascii');
      binGlbHdr.writeUInt32LE(2, 4);
      binGlbHdr.writeUInt32LE(binTotal, 8);
      binGlbHdr.writeUInt32LE(jsonOk.length, 12);
      binGlbHdr.write('JSON', 16, 'ascii');
      const truncBinPath = join(dir, 'trunc-bin.glb');
      writeFileSync(truncBinPath, Buffer.concat([binGlbHdr, jsonOk, binHdrBad, binPayloadShort]));
      const rTruncBin = runNodeFail(REVIEW_GLB, [truncBinPath, join(dir, 'out.png')]);
      assert.equal(rTruncBin.status, 1);
      assert.match(rTruncBin.stderr, /GLB 2\.0/);

      // Draco required extension
      const dracoPath = join(dir, 'draco.glb');
      writeFileSync(dracoPath, buildGlb({
        asset: { version: '2.0' },
        extensionsRequired: ['KHR_draco_mesh_compression'],
      }));
      const r3 = runNodeFail(REVIEW_GLB, [dracoPath, join(dir, 'out.png')]);
      assert.equal(r3.status, 1);
      assert.match(r3.stderr, /Draco/);

      // KTX2 required extension
      const ktx2Path = join(dir, 'ktx2.glb');
      writeFileSync(ktx2Path, buildGlb({
        asset: { version: '2.0' },
        extensionsRequired: ['KHR_texture_basisu'],
      }));
      const rKtx = runNodeFail(REVIEW_GLB, [ktx2Path, join(dir, 'out.png')]);
      assert.equal(rKtx.status, 1);
      assert.match(rKtx.stderr, /Draco/);

      // External URI rejected
      const extPath = join(dir, 'external.glb');
      writeFileSync(extPath, buildGlb({
        asset: { version: '2.0' },
        images: [{ uri: 'albedo.png' }],
      }));
      const rExt = runNodeFail(REVIEW_GLB, [extPath, join(dir, 'out.png')]);
      assert.equal(rExt.status, 1);
      assert.match(rExt.stderr, /autocontenido/);

      // Existing output PNG or JSON report refused
      const existingPng = join(dir, 'exists.png');
      writeFileSync(existingPng, 'x');
      const rExists = runNodeFail(REVIEW_GLB, [dracoPath, existingPng]);
      assert.equal(rExists.status, 1);
      assert.match(rExists.stderr, /Ya existe/);

      const existingJson = join(dir, 'audit.json');
      writeFileSync(existingJson, '{}');
      const rJsonExists = runNodeFail(REVIEW_GLB, [dracoPath, join(dir, 'fresh.png'), '--report', existingJson]);
      assert.equal(rJsonExists.status, 1);
      assert.match(rJsonExists.stderr, /Ya existe/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('review_glb parseGlbArgs & validateGlbBuffer handle --grid, --json, and --report in any position', () => {
    assert.deepEqual(parseGlbArgs(['a.glb', 'out.png']), {
      input: 'a.glb', output: 'out.png', channel: undefined, grid: false, jsonOut: null,
    });
    assert.deepEqual(parseGlbArgs(['--grid', 'a.glb', 'out.png', 'chrome']), {
      input: 'a.glb', output: 'out.png', channel: 'chrome', grid: true, jsonOut: null,
    });
    assert.deepEqual(parseGlbArgs(['--json', 'a.glb', 'out.png']), {
      input: 'a.glb', output: 'out.png', channel: undefined, grid: false, jsonOut: 'out.json',
    });
    assert.deepEqual(parseGlbArgs(['a.glb', 'out.png', '--json', 'custom.json', '--grid']), {
      input: 'a.glb', output: 'out.png', channel: undefined, grid: true, jsonOut: 'custom.json',
    });
    assert.deepEqual(parseGlbArgs(['a.glb', 'out.png', '--report', 'dir/rep.json']), {
      input: 'a.glb', output: 'out.png', channel: undefined, grid: false, jsonOut: 'dir/rep.json',
    });
    assert.throws(() => parseGlbArgs(['a.glb', 'out.png', '--report']), /review_glb\.mjs/);
    assert.throws(() => parseGlbArgs(['a.glb', 'out.png', '--unknown']), /review_glb\.mjs/);
    assert.throws(() => parseGlbArgs(['a.glb', 'out.jpg']), /review_glb\.mjs/);

    const validBuf = buildGlb({ asset: { version: '2.0' } });
    assert.equal(validateGlbBuffer(validBuf).asset.version, '2.0');
    assert.throws(() => validateGlbBuffer(Buffer.alloc(10)), /GLB 2\.0/);
  });
});

describe('review_site.mjs pure helpers (PNG blank detection, canvas selection, --compare)', () => {
  it('parseSiteArgs validates local URLs, --states, --craft, and --compare', () => {
    const parsed = parseSiteArgs(['http://localhost:5173', 'out', 'chrome', '--states', '--craft', '--compare', 'prev/report.json']);
    assert.equal(parsed.statesMode, true);
    assert.equal(parsed.craftMode, true);
    assert.equal(parsed.comparePath, 'prev/report.json');
    assert.equal(parsed.channel, 'chrome');
    assert.equal(parsed.url.hostname, 'localhost');

    const defaultCraft = parseSiteArgs(['index.html', 'out']);
    assert.equal(defaultCraft.craftMode, false);

    assert.throws(() => parseSiteArgs(['http://192.168.1.5:3000', 'out']), /local/);
    assert.throws(() => parseSiteArgs(['index.html', 'out', '--bogus']), /review_site\.mjs/);
  });

  it('resolvePackagePath & findPackageRoot resolve CJS, multi-entry, and ESM-only packages via NODE_PATH', () => {
    const dir = mkdtempSync(join(tmpdir(), '3dweb-nodepath-'));
    try {
      const cjsDir = join(dir, 'custom-libs', 'fake-pw-pkg');
      mkdirSync(cjsDir, { recursive: true });
      writeFileSync(join(cjsDir, 'package.json'), JSON.stringify({ name: 'fake-pw-pkg', main: 'index.js' }));
      writeFileSync(join(cjsDir, 'index.js'), 'module.exports = { ok: true };\n');

      const esmDir = join(dir, 'esm-libs', 'fake-three-esm');
      mkdirSync(join(esmDir, 'build'), { recursive: true });
      writeFileSync(
        join(esmDir, 'package.json'),
        JSON.stringify({ name: 'fake-three-esm', type: 'module', exports: { '.': { import: './build/index.mjs' } } }),
      );
      writeFileSync(join(esmDir, 'build', 'index.mjs'), 'export const ok = true;\n');

      const expectedCjs = join(cjsDir, 'index.js');
      const expectedEsm = join(esmDir, 'build', 'index.mjs');
      const multiNodePath = [join(dir, 'empty-dir'), join(dir, 'custom-libs'), join(dir, 'esm-libs')].join(delimiter);

      assert.equal(resolvePackagePath('fake-pw-pkg', { envNodePath: multiNodePath }), expectedCjs);
      assert.equal(resolveGlbPackagePath('fake-pw-pkg', { envNodePath: multiNodePath }), expectedCjs);
      assert.equal(resolvePackagePath('fake-three-esm', { envNodePath: multiNodePath }), expectedEsm);
      assert.equal(resolveGlbPackagePath('fake-three-esm', { envNodePath: multiNodePath }), expectedEsm);
      assert.equal(findPackageRoot(expectedEsm), esmDir);
      assert.equal(resolvePackagePath('definitely-nonexistent-3dweb-pkg', { envNodePath: '' }), null);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('parseColorLuma, hasTransitionAll, and countCoexistingTopBars handle modern CSS and edge cases accurately', () => {
    assert.equal(parseColorLuma('transparent'), null);
    assert.equal(parseColorLuma('rgba(0, 0, 0, 0)'), null);
    assert.equal(parseColorLuma('color(srgb 0.1 0.1 0.1 / 0)'), null);
    assert.equal(parseColorLuma('oklch(0.2 0.01 240 / 0)'), null);
    assert.ok(parseColorLuma('rgb(255, 255, 255)') > 0.99);
    assert.ok(parseColorLuma('color(srgb 0.086 0.094 0.114 / 0.14)') < 0.12);
    assert.ok(Math.abs(parseColorLuma('oklch(0.15 0.02 250 / 0.9)') - 0.15) < 1e-6);
    assert.ok(Math.abs(parseColorLuma('oklch(80% 0.02 250)') - 0.8) < 1e-6);

    assert.equal(hasTransitionAll('all', '0s'), false);
    assert.equal(hasTransitionAll('opacity, transform', '0.2s, 0.2s'), false);
    assert.equal(hasTransitionAll('all', '0.18s'), true);
    assert.equal(hasTransitionAll('opacity, color, transform, all', '0s, 0.2s'), true);
    assert.equal(hasTransitionAll('opacity, all', '0.2s, 0s'), false);

    // Two independent non-overlapping sticky section headers must NOT trigger stackedStickyCount >= 2
    assert.equal(countCoexistingTopBars([
      { position: 'sticky', top: 0, containerTop: 0, containerBottom: 600 },
      { position: 'sticky', top: 0, containerTop: 600, containerBottom: 1200 },
    ]), 1);
    // Two overlapping sticky bars inside the same parent container MUST trigger 2
    assert.equal(countCoexistingTopBars([
      { position: 'sticky', top: 0, containerTop: 0, containerBottom: 2000 },
      { position: 'sticky', top: 48, containerTop: 0, containerBottom: 2000 },
    ]), 2);
    // Fixed header + sticky subbar anywhere below it MUST trigger 2
    assert.equal(countCoexistingTopBars([
      { position: 'fixed', top: 0, containerTop: 0, containerBottom: 64 },
      { position: 'sticky', top: 48, containerTop: 800, containerBottom: 1600 },
    ]), 2);
    // Two fixed top bars MUST trigger 2
    assert.equal(countCoexistingTopBars([
      { position: 'fixed', top: 0, containerTop: 0, containerBottom: 48 },
      { position: 'fixed', top: 48, containerTop: 0, containerBottom: 96 },
    ]), 2);
  });

  it('analyzeCraftMetrics flags AI-slop clichés, emojis, purple gradient H1, structural/mobile issues, and passes clean editorial snapshots', () => {
    const clean = analyzeCraftMetrics({
      width: 1440,
      bodyFontSize: 17,
      bodyFontFamily: '"Instrument Sans", system-ui, sans-serif',
      h1FontSize: 58,
      h1FontFamily: '"Newsreader", Georgia, serif',
      h1TextWrap: 'balance',
      gradientH1: false,
      aiPurpleGlow: false,
      aboveFoldHeroFail: false,
      clicheTexts: [
        'Lámpara de mesa en cerámica mate y latón torneado.',
        'No es solo decorativo, es lavable y resistente a la humedad.',
        'Fabricada en lotes de 40 piezas en Valparaíso.',
      ],
      uiEmojiTexts: ['Lámpara de mesa', 'Ver acabados', 'Encargar'],
      tinyTextNodes: 0,
      wideProseCount: 0,
      centeredProse: 0,
      totalProse: 5,
      heroPillCount: 1,
      uniformCardCount: 3,
      glassCardCount: 0,
      cardInCardCount: 0,
      rawTopBars: [
        { position: 'sticky', top: 0, containerTop: 0, containerBottom: 500 },
        { position: 'sticky', top: 0, containerTop: 500, containerBottom: 1000 },
      ],
      rawControlTransitions: [['all', '0s'], ['opacity, transform', '0.2s, 0.2s']],
      missingImgDimensions: 0,
    });
    assert.equal(clean.ok, true);
    assert.deepEqual(clean.issues, []);
    assert.deepEqual(clean.warnings, []);
    assert.equal(clean.stackedStickyCount, 1);
    assert.equal(clean.transitionAllCount, 0);
    assert.ok(clean.h1BodyRatio > 3);

    // Structural "It's not just X, it's Y" emits a soft warning rather than exit-2 hard fail on honest copy
    const softCopy = analyzeCraftMetrics({
      bodyFontSize: 16,
      h1FontSize: 52,
      h1TextWrap: 'balance',
      clicheTexts: ["It's not just a café, it's a neighborhood roastery."],
    });
    assert.equal(softCopy.ok, true);
    assert.ok(softCopy.warnings.some((m) => /fórmula retórica/.test(m)));

    const slop = analyzeCraftMetrics({
      width: 1440,
      bodyFontSize: 16,
      bodyFontFamily: 'Arial, sans-serif',
      h1FontSize: 24,
      h1FontFamily: 'Arial, sans-serif',
      h1TextWrap: 'wrap',
      gradientH1: true,
      aiPurpleGlow: true,
      aboveFoldHeroFail: true,
      clicheTexts: [
        'Eleva tu negocio al siguiente nivel con soluciones integrales.',
        'Todo en un solo lugar para una experiencia sin fricciones.',
        'No es solo un CRM, es tu copiloto. Di adiós a las hojas de cálculo.',
        'Reimagina tu flujo: a true game-changer. Say goodbye to manual ops.',
      ],
      uiEmojiTexts: ['🚀 Lanza ahora', '✨ Magia IA', '💡 Empieza gratis', '🔥 Ver más'],
      tinyTextNodes: 6,
      wideProseCount: 3,
      centeredProse: 4,
      totalProse: 5,
      heroPillCount: 8,
      uniformCardCount: 12,
      glassCardCount: 6,
      cardInCardCount: 3,
      stackedStickyCount: 2,
      transitionAllCount: 5,
      missingImgDimensions: 2,
    });
    assert.equal(slop.ok, false);
    assert.ok(slop.cliches.length >= 6);
    assert.ok(slop.cliches.includes('di adiós a'));
    assert.ok(slop.cliches.includes('reimagina …'));
    assert.ok(slop.cliches.includes('game-changer'));
    assert.ok(slop.cliches.includes('say goodbye to'));
    assert.ok(slop.warnings.some((m) => /no es solo/.test(m)));
    assert.equal(slop.uiEmojiCount, 4);
    assert.ok(slop.issues.some((m) => /copy cliché/.test(m)));
    assert.ok(slop.issues.some((m) => /emojis decorativos/.test(m)));
    assert.ok(slop.issues.some((m) => /background-clip: text/.test(m)));
    assert.ok(slop.issues.some((m) => /estética IA genérica/.test(m)));
    assert.ok(slop.issues.some((m) => /por debajo del primer pliegue/.test(m)));
    assert.ok(slop.issues.some((m) => /escala tipográfica débil/.test(m)));
    assert.ok(slop.issues.some((m) => /<12 px/.test(m)));
    assert.ok(slop.issues.some((m) => />82 ch/.test(m)));
    assert.ok(slop.issues.some((m) => /monotonía centrada/.test(m)));
    assert.ok(slop.issues.some((m) => /exceso de pastillas/.test(m)));
    assert.ok(slop.issues.some((m) => /tarjetas anidadas/.test(m)));
    assert.ok(slop.issues.some((m) => /barras fijas\/sticky apiladas/.test(m)));
    assert.ok(slop.issues.some((m) => /transition: all/.test(m)));
    assert.ok(slop.warnings.some((m) => /muro de tarjetas/.test(m)));
    assert.ok(slop.warnings.some((m) => /glassmorphism/.test(m)));
    assert.ok(slop.warnings.some((m) => /width\/height/.test(m)));
    assert.ok(slop.warnings.some((m) => /text-wrap: balance/.test(m)));
    assert.ok(slop.warnings.some((m) => /tipografía genérica/.test(m)));

    const mobileClean = analyzeCraftMetrics({ mobile: true, width: 390, mobileSmallInputs: 0, mobileEdgeCramp: 0 });
    assert.equal(mobileClean.ok, true);
    assert.equal(mobileClean.mobile, true);
    assert.deepEqual(mobileClean.issues, []);
    assert.deepEqual(mobileClean.warnings, []);

    const mobileBad = analyzeCraftMetrics({ mobile: true, width: 390, mobileSmallInputs: 2, mobileEdgeCramp: 2 });
    assert.equal(mobileBad.ok, false);
    assert.ok(mobileBad.issues.some((m) => /<16 px/.test(m)));
    assert.ok(mobileBad.warnings.some((m) => /borde móvil/.test(m)));
  });

  it('decodePngRgba & analyzePngBlank work in pure Node across all 5 PNG filters and RGB/RGBA', () => {
    const w = 40;
    const h = 40;
    const solid = new Uint8Array(w * h * 4);
    for (let i = 0; i < solid.length; i += 4) {
      solid[i] = 28; solid[i + 1] = 32; solid[i + 2] = 40; solid[i + 3] = 255;
    }
    const patterned = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const bright = ((x + y) % 8) < 4;
        patterned[i] = bright ? 220 : 20;
        patterned[i + 1] = bright ? 160 : 30;
        patterned[i + 2] = bright ? 80 : 40;
        patterned[i + 3] = 255;
      }
    }

    for (const filter of [0, 1, 2, 3, 4]) {
      for (const colorType of [2, 6]) {
        const solidPng = encodePng(w, h, solid, { colorType, filter });
        const decodedSolid = decodePngRgba(solidPng);
        assert.equal(decodedSolid.width, w);
        assert.equal(decodedSolid.height, h);
        assert.equal(decodedSolid.data[0], 28);
        assert.equal(analyzePngBlank(solidPng), true, `solid PNG should be blank (filter=${filter}, colorType=${colorType})`);

        const patPng = encodePng(w, h, patterned, { colorType, filter });
        const decodedPat = decodePngRgba(patPng);
        assert.equal(decodedPat.data[0], 220);
        assert.equal(analyzePngBlank(patPng), false, `patterned PNG should not be blank (filter=${filter}, colorType=${colorType})`);
      }
    }

    // Small <32x32 PNG and transparent-alpha shape
    const smallBlank = encodePng(8, 8, new Uint8Array(8 * 8 * 4));
    assert.equal(analyzePngBlank(smallBlank), true);

    const alphaShape = new Uint8Array(16 * 16 * 4);
    for (let y = 4; y < 12; y++) {
      for (let x = 4; x < 12; x++) {
        alphaShape[(y * 16 + x) * 4 + 3] = 255;
      }
    }
    assert.equal(analyzePngBlank(encodePng(16, 16, alphaShape)), false);
    assert.throws(() => decodePngRgba(Buffer.from('not-png')), /PNG/);
  });

  it('selectCanvasesToCheck skips 0x0 canvases and checks largest visible + all WebGL canvases', () => {
    assert.deepEqual(selectCanvasesToCheck([{ domIndex: 0, area: 0, zeroSized: true, isWebGL: false }]), []);

    const picked = selectCanvasesToCheck([
      { domIndex: 0, area: 1000, zeroSized: false, isWebGL: false },  // small 2D grain first in DOM
      { domIndex: 1, area: 0, zeroSized: true, isWebGL: true },       // 0x0 skipped from screenshot
      { domIndex: 2, area: 600000, zeroSized: false, isWebGL: true }, // main WebGL hero
      { domIndex: 3, area: 40000, zeroSized: false, isWebGL: true },  // secondary WebGL widget
    ]);
    assert.deepEqual(picked.map((c) => c.domIndex), [2, 3]);

    // When largest is 2D and a smaller WebGL canvas exists, both are inspected
    const mixed = selectCanvasesToCheck([
      { domIndex: 0, area: 500000, zeroSized: false, isWebGL: false },
      { domIndex: 1, area: 90000, zeroSized: false, isWebGL: true },
    ]);
    assert.deepEqual(mixed.map((c) => c.domIndex), [0, 1]);
  });

  it('compareReports detects view, states, and --craft regressions (desktop and mobile)', () => {
    const base = {
      views: {
        escritorio: {
          overflow: 0, broken: 0, unnamed: 0, canvasBlank: false, errors: [],
          craft: { ok: true, issues: [], warnings: [] },
        },
        movil: {
          overflow: 0, broken: 0, unnamed: 0, canvasBlank: false, errors: [],
          craft: { ok: true, mobile: true, issues: [], warnings: [] },
        },
      },
      states: { tested: true, changed: true, canvasChanged: true, overflow: 0, errors: [] },
    };
    assert.deepEqual(compareReports(base, structuredClone(base)), []);

    const regressedState = structuredClone(base);
    regressedState.states.changed = false;
    regressedState.states.canvasChanged = false;
    const regs = compareReports(base, regressedState);
    assert.ok(regs.some((r) => /estados: dejó de cambiar/.test(r)));
    assert.ok(regs.some((r) => /canvas dejó de actualizarse/.test(r)));

    const missingState = { ...structuredClone(base), states: { tested: false } };
    assert.ok(compareReports(base, missingState).some((r) => /estados: dejó de cambiar/.test(r)));

    const regressedView = structuredClone(base);
    regressedView.views.escritorio.canvasBlank = true;
    regressedView.views.escritorio.errors = ['webglcontextlost'];
    const vRegs = compareReports(base, regressedView);
    assert.ok(vRegs.some((r) => /canvas vacío/.test(r)));
    assert.ok(vRegs.some((r) => /\+1 errores/.test(r)));

    const regressedCraft = structuredClone(base);
    regressedCraft.views.escritorio.craft = { ok: false, issues: ['copy cliché de IA: eleva tu …'], warnings: [] };
    regressedCraft.views.movil.craft = { ok: false, mobile: true, issues: ['1 campo(s) de formulario en móvil con fuente <16 px'], warnings: [] };
    assert.deepEqual(compareReports(base, regressedCraft), []);
    const craftRegs = compareReports(base, regressedCraft, { craftMode: true });
    assert.ok(craftRegs.some((r) => /escritorio: \+1 alertas de oficio/.test(r)));
    assert.ok(craftRegs.some((r) => /movil: \+1 alertas de oficio/.test(r)));
  });
});

describe('model_stats.py extended audit metrics & --strict mode', () => {
  it('computes world bounds, geometry, texture headers (BIN + data URI), PBR, and passes --strict on clean GLB', () => {
    const dir = mkdtempSync(join(tmpdir(), '3dweb-model-clean-'));
    try {
      const pngBytes = makePngHeader(512, 256);
      const jpegBytes = makeJpegHeader(256, 128);
      const webpBytes = makeWebpVp8xHeader(128, 64);
      const ktx2Bytes = makeKtx2Header(256, 256);

      const binChunk = Buffer.concat([pngBytes, ktx2Bytes]);
      const doc = {
        asset: { version: '2.0' },
        extensionsUsed: ['KHR_texture_basisu'],
        scenes: [{ nodes: [0] }],
        scene: 0,
        nodes: [
          { translation: [0, 1, 0], children: [1] },
          { scale: [2, 2, 2], mesh: 0 },
        ],
        meshes: [{
          primitives: [{
            attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
            indices: 3,
            material: 0,
          }],
        }],
        accessors: [
          { count: 24, min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
          { count: 24 },
          { count: 24 },
          { count: 36 },
        ],
        materials: [{
          pbrMetallicRoughness: {
            baseColorTexture: { index: 0 },
            metallicFactor: 0.2,
            roughnessFactor: 0.65,
          },
        }],
        textures: [{ source: 0 }, { source: 1 }, { source: 2 }, { source: 3 }],
        images: [
          { bufferView: 0, mimeType: 'image/png' },
          { bufferView: 1, mimeType: 'image/ktx2' },
          { uri: 'data:image/jpeg;base64,' + jpegBytes.toString('base64') },
          { uri: 'data:image/webp;base64,' + webpBytes.toString('base64') },
        ],
        buffers: [{ byteLength: binChunk.length }],
        bufferViews: [
          { buffer: 0, byteOffset: 0, byteLength: pngBytes.length },
          { buffer: 0, byteOffset: pngBytes.length, byteLength: ktx2Bytes.length },
        ],
      };

      const glbPath = join(dir, 'clean.glb');
      writeFileSync(glbPath, buildGlb(doc, binChunk));

      const res = runCmd(PYTHON, [MODEL_STATS, '--strict', glbPath]);
      assert.equal(res.status, 0, res.stderr + res.stdout);
      const stats = JSON.parse(res.stdout);

      // Legacy 12 keys intact
      for (const k of [
        'file_bytes', 'external_uris_excluded', 'meshes', 'primitives',
        'triangles_by_mesh_total', 'heaviest_meshes', 'largest_image_views',
        'required_extensions', 'materials', 'images', 'textures', 'animations',
      ]) {
        assert.ok(k in stats, `missing legacy key ${k}`);
      }
      assert.equal(stats.triangles_by_mesh_total, 12);
      assert.equal(stats.external_uris_excluded, 0);
      assert.equal(stats.largest_image_views.length, 3);

      // World bounds: local [-0.5..0.5] * scale 2 + translate Y=1 -> [-1..1] x [0..2] x [-1..1]
      assert.deepEqual(stats.bounds.min, [-1, 0, -1]);
      assert.deepEqual(stats.bounds.max, [1, 2, 1]);
      assert.deepEqual(stats.bounds.size, [2, 2, 2]);
      assert.deepEqual(stats.bounds.center, [0, 1, 0]);
      assert.equal(stats.bounds.max_extent, 2);
      assert.equal(stats.bounds.grounded_y0, true);
      assert.equal(stats.bounds.centered_xz, true);
      assert.equal(stats.bounds.extreme_scale, false);
      assert.equal(stats.bounds.has_nan_bounds, false);
      assert.equal(stats.bounds.negative_scale_nodes, 0);

      // Geometry
      assert.deepEqual(stats.geometry, {
        scene_triangles: 12,
        scene_draw_calls: 1,
        vertices_by_mesh_total: 24,
        missing_normals: 0,
        missing_uvs_for_textured: 0,
        unindexed_primitives: 0,
        unused_meshes: 0,
        unused_materials: 0,
      });

      // Texture headers parsed from both BIN chunk and data: URIs
      assert.equal(stats.textures_detail.inspected, 4);
      assert.equal(stats.textures_detail.max_texture_dim, 512);
      assert.equal(stats.textures_detail.oversized_textures, 0);
      assert.ok(stats.textures_detail.estimated_gpu_bytes > 0);
      assert.deepEqual(stats.textures_detail.formats, { png: 1, ktx2: 1, jpeg: 1, webp: 1 });

      // PBR & warnings
      assert.deepEqual(stats.pbr, {
        alpha_blend_materials: 0,
        double_sided_blend: 0,
        double_sided_materials: 0,
        unlit_materials: 0,
        used_extensions: ['KHR_texture_basisu'],
        mirror_plastic_materials: 0,
      });
      assert.deepEqual(stats.warnings, []);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('handles minimal glTF without primitives, indices, POSITION, scenes, or min/max without KeyError', () => {
    const dir = mkdtempSync(join(tmpdir(), '3dweb-model-min-'));
    try {
      const gltfPath = join(dir, 'minimal.gltf');
      writeFileSync(gltfPath, JSON.stringify({
        asset: { version: '2.0' },
        meshes: [
          {}, // missing primitives key
          { primitives: [{}] }, // missing indices and attributes/POSITION
        ],
        nodes: [{ children: [1] }, { children: [0] }], // cyclic nodes guarded
      }));
      const res = runCmd(PYTHON, [MODEL_STATS, gltfPath]);
      assert.equal(res.status, 0, res.stderr + res.stdout);
      const stats = JSON.parse(res.stdout);
      assert.equal(stats.meshes, 2);
      assert.equal(stats.primitives, 1);
      assert.equal(stats.triangles_by_mesh_total, 0);
      assert.equal(stats.bounds.min, null);
      assert.equal(stats.bounds.grounded_y0, null);
      assert.equal(stats.bounds.has_nan_bounds, false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('detects critical defects, emits warnings, exits 0 by default and non-zero with --strict', () => {
    const dir = mkdtempSync(join(tmpdir(), '3dweb-model-defects-'));
    try {
      const hugePng = makePngHeader(4096, 4096);
      const doc = {
        asset: { version: '2.0' },
        scenes: [{ nodes: [0] }],
        nodes: [
          { scale: [-1, 1, 1], translation: [15, 2.5, 0], mesh: 0 },
        ],
        meshes: [
          {
            primitives: [
              // Missing NORMAL, missing TEXCOORD_0 for textured mat 0, unindexed
              { attributes: { POSITION: 0 }, material: 0 },
              // Unlit mat 1 should NOT count as missing_normals
              { attributes: { POSITION: 0 }, indices: 1, material: 1 },
            ],
          },
          { primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }, // unused mesh
        ],
        accessors: [
          { count: 9, min: [0, 0, 0], max: [0.002, 0.002, 0.002] }, // extreme small scale
          { count: 9 },
        ],
        materials: [
          {
            alphaMode: 'BLEND',
            doubleSided: true,
            pbrMetallicRoughness: {
              baseColorTexture: { index: 0 },
              metallicFactor: 0.9,
              roughnessFactor: 0.0,
            },
          },
          { extensions: { KHR_materials_unlit: {} } },
          { name: 'unused-mat' },
        ],
        textures: [{ source: 0 }],
        images: [{ bufferView: 0, mimeType: 'image/png' }],
        buffers: [{ byteLength: hugePng.length }],
        bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: hugePng.length }],
      };

      const glbPath = join(dir, 'defects.glb');
      writeFileSync(glbPath, buildGlb(doc, hugePng));

      // Default mode exits 0 for valid glTF
      const defaultRes = runCmd(PYTHON, [MODEL_STATS, glbPath]);
      assert.equal(defaultRes.status, 0, defaultRes.stderr);
      const stats = JSON.parse(defaultRes.stdout);

      assert.equal(stats.bounds.grounded_y0, false);
      assert.equal(stats.bounds.centered_xz, false);
      assert.equal(stats.bounds.extreme_scale, true);
      assert.equal(stats.bounds.negative_scale_nodes, 1);

      assert.equal(stats.geometry.missing_normals, 2); // prim 0 of mesh 0 + prim 0 of unused mesh 1 (unlit prim 1 excluded)
      assert.equal(stats.geometry.missing_uvs_for_textured, 1);
      assert.equal(stats.geometry.unindexed_primitives, 1);
      assert.equal(stats.geometry.unused_meshes, 1);
      assert.equal(stats.geometry.unused_materials, 1);

      assert.equal(stats.textures_detail.max_texture_dim, 4096);
      assert.equal(stats.textures_detail.oversized_textures, 1);

      assert.equal(stats.pbr.alpha_blend_materials, 1);
      assert.equal(stats.pbr.double_sided_blend, 1);
      assert.equal(stats.pbr.double_sided_materials, 1);
      assert.equal(stats.pbr.unlit_materials, 1);
      assert.equal(stats.pbr.mirror_plastic_materials, 1);
      assert.ok(stats.warnings.length >= 8, `expected rich warnings, got: ${JSON.stringify(stats.warnings)}`);

      // --strict exits non-zero while still emitting valid JSON
      const strictRes = runCmd(PYTHON, [MODEL_STATS, '--strict', glbPath]);
      assert.notEqual(strictRes.status, 0);
      assert.equal(JSON.parse(strictRes.stdout).pbr.double_sided_blend, 1);

      // NaN bounds caught cleanly and serialized as valid JSON
      const nanPath = join(dir, 'nan.gltf');
      writeFileSync(nanPath, '{"asset":{"version":"2.0"},"nodes":[{"mesh":0}],"meshes":[{"primitives":[{"attributes":{"POSITION":0,"NORMAL":0},"indices":0}]}],"accessors":[{"count":3,"min":[NaN,0,0],"max":[1,1,1]}]}');
      const nanRes = runCmd(PYTHON, [MODEL_STATS, '--strict', nanPath]);
      assert.notEqual(nanRes.status, 0);
      const nanStats = JSON.parse(nanRes.stdout);
      assert.equal(nanStats.bounds.has_nan_bounds, true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
