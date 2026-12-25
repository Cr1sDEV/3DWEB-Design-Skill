import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REVIEW_SITE = resolve('skills/3dweb/scripts/review_site.mjs');
const REVIEW_GLB = resolve('skills/3dweb/scripts/review_glb.mjs');

function runNodeFail(script, args) {
  try {
    execFileSync(process.execPath, [script, ...args], { encoding: 'utf8', stdio: 'pipe' });
    assert.fail(`expected ${script} to fail`);
  } catch (err) {
    return { status: err.status, stderr: String(err.stderr || ''), stdout: String(err.stdout || '') };
  }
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

  it('review_glb rejects invalid args, non-GLB payloads, and Draco/KTX2 without decoders', () => {
    const dir = mkdtempSync(join(tmpdir(), '3dweb-glb-'));
    try {
      const r1 = runNodeFail(REVIEW_GLB, []);
      assert.equal(r1.status, 1);

      const bad = join(dir, 'bad.glb');
      writeFileSync(bad, 'not-a-glb');
      const r2 = runNodeFail(REVIEW_GLB, [bad, join(dir, 'out.png')]);
      assert.equal(r2.status, 1);
      assert.match(r2.stderr, /GLB 2\.0/);

      const dracoDoc = Buffer.from(JSON.stringify({
        asset: { version: '2.0' },
        extensionsRequired: ['KHR_draco_mesh_compression'],
      }));
      const pad = (4 - (dracoDoc.length % 4)) % 4;
      const padded = Buffer.concat([dracoDoc, Buffer.alloc(pad, 0x20)]);
      const header = Buffer.alloc(20);
      header.write('glTF', 0, 'ascii');
      header.writeUInt32LE(2, 4);
      header.writeUInt32LE(20 + padded.length, 8);
      header.writeUInt32LE(padded.length, 12);
      header.write('JSON', 16, 'ascii');
      const dracoPath = join(dir, 'draco.glb');
      writeFileSync(dracoPath, Buffer.concat([header, padded]));

      const r3 = runNodeFail(REVIEW_GLB, [dracoPath, join(dir, 'out.png')]);
      assert.equal(r3.status, 1);
      assert.match(r3.stderr, /Draco/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
