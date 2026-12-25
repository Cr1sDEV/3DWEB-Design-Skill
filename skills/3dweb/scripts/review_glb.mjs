// Local six-view inspection, with no web server. Run from the project's directory.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [input, output, channel] = process.argv.slice(2);

async function loadDeps() {
  for (const base of [resolve('package.json'), import.meta.url]) {
    try {
      const req = createRequire(base);
      const { chromium } = req('playwright');
      const root = resolve(dirname(req.resolve('three')), '..');
      return { chromium, root };
    } catch { /* try next resolver */ }
  }
  const { chromium } = await import('playwright');
  const threeEntry = fileURLToPath(import.meta.resolve('three'));
  const root = resolve(dirname(threeEntry), '..');
  return { chromium, root };
}

async function review() {
  if (!input || !/\.png$/i.test(output || '') || (channel && !['chrome','msedge'].includes(channel)))
    throw Error('node review_glb.mjs modelo.glb vistas.png [chrome|msedge]');
  if (existsSync(output)) throw Error('Ya existe ' + output);
  const bytes = await readFile(input);
  if (bytes.length < 20 || bytes.toString('ascii',0,4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length ||
      bytes.toString('ascii',16,20) !== 'JSON') throw Error('Se requiere GLB 2.0');
  const doc = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  for (const part of [...(doc.buffers || []), ...(doc.images || [])])
    if (part.uri != null && !/^data:/i.test(part.uri)) throw Error('Se requiere GLB autocontenido');
  if (doc.extensionsRequired?.some(e => ['KHR_draco_mesh_compression','KHR_texture_basisu'].includes(e)))
    throw Error('Prueba Draco y KTX2 en el visor del proyecto con sus decodificadores');
  const { chromium, root } = await loadDeps();
  const browser = await chromium.launch({channel});
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    const origin = 'https://preview.invalid';
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => {
      if (m.type() === 'error' || /couldn.t load texture|unknown extension/i.test(m.text()))
        errors.push(m.text().slice(0,180));
    });
    await page.route('**/*', async route => {
      const { origin: host, pathname: path } = new URL(route.request().url());
      if (host !== origin) return route.abort();
      if (path === '/') return route.fulfill({contentType:'text/html', body:
        '<!doctype html><script type="importmap">{"imports":{"three":"/build/three.module.js","three/addons/":"/examples/jsm/"}}</script>'});
      if (path === '/asset.glb') return route.fulfill({body:bytes,contentType:'model/gltf-binary'});
      if (/^\/(build|examples\/jsm)\/(?:[\w-]+\/)*[\w.-]+\.js$/.test(path)) {
        const file = resolve(root, '.' + path);
        if (existsSync(file)) return route.fulfill({path:file,contentType:'application/javascript'});
      }
      return route.abort();
    });
    await page.goto(origin);
    const png = await page.evaluate(async meshopt => {
      const T = await import('three');
      const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
      const {RoomEnvironment} = await import('three/addons/environments/RoomEnvironment.js');
      const loader = new GLTFLoader();
      if (meshopt) {
        const {MeshoptDecoder} = await import('three/addons/libs/meshopt_decoder.module.js');
        loader.setMeshoptDecoder(MeshoptDecoder);
      }
      const {scene: model} = await loader.loadAsync('/asset.glb');
      model.traverse(n => { if (n.isLight) n.visible = false; });
      const box = new T.Box3().setFromObject(model, true);
      const {center, radius} = box.getBoundingSphere(new T.Sphere());
      if (!(radius > 0 && isFinite(radius))) throw Error('Modelo sin volumen visible medible');
      const scene = new T.Scene();
      scene.add(model);
      const size = 384;
      const renderer = new T.WebGLRenderer({antialias:true, preserveDrawingBuffer:true});
      renderer.setSize(size,size);
      renderer.toneMapping = T.AgXToneMapping ?? T.ACESFilmicToneMapping;
      scene.background = new T.Color(0x93979c);
      const pmrem = new T.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const envRT = pmrem.fromScene(room, 0.04);
      scene.environment = envRT.texture;
      room.dispose();
      pmrem.dispose();
      const key = new T.DirectionalLight(0xffffff,1.7);
      key.position.set(-3,4,2);
      scene.add(key);
      const camera = new T.PerspectiveCamera(32,1,radius*0.01,radius*12);
      const distance = radius*1.06 / Math.sin(T.MathUtils.degToRad(camera.fov/2));
      const clay = new T.MeshStandardMaterial({color:0xaaaaaa,metalness:0,roughness:0.78});
      const sheet = document.createElement('canvas');
      sheet.width = size*3;
      sheet.height = (size+26)*2;
      const ctx = sheet.getContext('2d');
      ctx.font = '14px sans-serif';
      const views = [
        [0,0,1,'+Z'], [1,0,0,'+X'], [0,0,-1,'−Z'],
        [1,.48,1,'3/4'], [-1,.48,1,'3/4 opuesto'], [1,.48,1,'3/4 · arcilla']
      ];
      try {
        for (const [i,[x,y,z,label]] of views.entries()) {
          camera.position.set(x,y,z).setLength(distance).add(center);
          camera.lookAt(center);
          if (i === 5) scene.overrideMaterial = clay;
          renderer.render(scene,camera);
          if (!renderer.info.render.calls) throw Error('La escena no dibuja objetos');
          const left = i%3*size, top = Math.floor(i/3)*(size+26);
          ctx.drawImage(renderer.domElement,left,top);
          ctx.fillStyle='#181a1e';
          ctx.fillRect(left,top+size,size,26);
          ctx.fillStyle='#fff';
          ctx.fillText(label,left+10,top+size+18);
        }
        return sheet.toDataURL('image/png').split(',')[1];
      } finally {
        clay.dispose();
        envRT.dispose();
        renderer.dispose();
      }
    }, !!doc.extensionsUsed?.some(e => /meshopt_compression$/.test(e)));
    if (errors.length) throw Error(errors[0]);
    await writeFile(output, Buffer.from(png,'base64'), {flag:'wx'});
    console.log('6 vistas · ' + output);
  } finally {
    await browser.close();
  }
}

review().catch(e => {console.error(String(e.message).split('\n').slice(0,2).join('\n')); process.exitCode=1;});
