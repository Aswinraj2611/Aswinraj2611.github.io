// Draws the 3D models. Each .stage element in the page gets one model, and the
// model follows that element as the page scrolls. The normal images stay in the
// page and are shown if WebGL is not available.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/environments/RoomEnvironment.js';

const canvas = document.getElementById('scene');
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');

const NAVY = 0x22355f, PALE = 0xe6ecf8, AMBER = 0xf2b45a, DARK = 0x111a2e;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const settle = t => 1 - Math.pow(1 - clamp(t), 4);

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch { /* The page keeps its normal images. */ }
if (renderer) start();

async function start() {
  await document.fonts.load('700 60px Archivo').catch(() => {});

  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-2, 4, 5);
  const warm = new THREE.DirectionalLight(AMBER, 1.8);
  warm.position.set(5, 1, -1);
  scene.add(key, warm);

  // One world unit is one CSS pixel at z = 0, so models can sit on page elements.
  const camera = new THREE.PerspectiveCamera(26, 1, 10, 10000);
  let W = 0, H = 0;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.z = H / 2 / Math.tan(THREE.MathUtils.degToRad(13));
    camera.near = camera.position.z / 10;
    camera.far = camera.position.z * 3;
    camera.updateProjectionMatrix();
  }

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function paint(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  }
  const flat = map => new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false });
  const solid = (color, metalness = 0, roughness = 0.5) =>
    new THREE.MeshStandardMaterial({ color, metalness, roughness });

  /* ---------- Keycaps ---------- */
  const capGeometry = {};
  function capShape(w) {
    if (capGeometry[w]) return capGeometry[w];
    const g = new RoundedBoxGeometry(w - 0.08, 0.6, 0.92, 5, 0.1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const inset = 0.2 * (p.getY(i) + 0.3) / 0.6;
      const hw = (w - 0.08) / 2;
      p.setX(i, p.getX(i) * (hw - inset * 0.6) / hw);
      p.setZ(i, p.getZ(i) * (0.46 - inset * 0.6) / 0.46 - inset * 0.12);
    }
    return capGeometry[w] = g;
  }
  const capMaterial = {
    navy: solid(NAVY, 0, 0.42), pale: solid(PALE, 0, 0.45),
    amber: solid(AMBER, 0, 0.42), dark: solid(0x3a4a70, 0, 0.5),
  };
  function keycap(label, tone, w = 1) {
    const cap = new THREE.Group();
    const body = new THREE.Mesh(capShape(w), capMaterial[tone]);
    const map = paint(256 * w, 256, (c, cw, ch) => {
      c.fillStyle = tone === 'pale' || tone === 'amber' ? '#101b33' : '#ffffff';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      let size = 92;
      do { c.font = `700 ${size -= 2}px Archivo, "Segoe UI", sans-serif`; }
      while (c.measureText(label).width > cw * 0.94);
      c.fillText(label, cw / 2, ch / 2);
    });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.36, 0.64), flat(map));
    top.rotation.x = -Math.PI / 2;
    top.position.set(0, 0.303, -0.024);
    cap.add(body, top);
    cap.userData.body = body;
    return cap;
  }

  /* ---------- Hero: photo with keycaps around it ---------- */
  function photoModel(img) {
    const group = new THREE.Group();
    const slab = new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.5, 0.2, 5, 0.09), solid(AMBER, 0, 0.4));
    const map = paint(1024, 1024, (c, w) => {
      c.beginPath(); c.roundRect(0, 0, w, w, 46); c.clip();
      c.drawImage(img, 0, 0, w, w);
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 2.36), flat(map));
    face.position.z = 0.102;
    group.add(slab, face);

    const caps = [
      ['Python', 'pale', -1.42, 1.12, 0.5, 0.62], ['JS', 'amber', 1.4, 1.2, 0.35, 0.55],
      ['SQL', 'navy', 1.55, 0.05, -0.3, 0.5], ['HTML', 'pale', 1.3, -1.2, 0.6, 0.66],
      ['Java', 'navy', -1.5, -0.98, 0.55, 0.6], ['CSS', 'amber', -1.62, 0.02, -0.4, 0.44],
      ['React', 'navy', -0.05, -1.62, 0.2, 0.5],
    ].map(([label, tone, x, y, z, size], i) => {
      const cap = keycap(label, tone);
      cap.userData.home = new THREE.Vector3(x, y, z);
      cap.userData.size = size;
      cap.userData.turn = [1.05 + (i % 3) * 0.12, (i % 2 ? -1 : 1) * 0.32, (i % 2 ? 1 : -1) * 0.16];
      group.add(cap);
      return cap;
    });

    return {
      group, width: 3.85, height: 3.85,
      update(p, time, pointer) {
        const life = still.matches ? 9 : time;
        group.rotation.y = pointer.x * 0.32 + p * 0.9 - 0.12 + (1 - settle(life / 1.6)) * -1.5;
        group.rotation.x = pointer.y * 0.2 - p * 0.35;
        caps.forEach((cap, i) => {
          const { home, size, turn } = cap.userData;
          const t = settle((life - 0.35 - i * 0.09) / 1.3);
          // Scrolling away pushes the keys outwards.
          const spread = 1 + (1 - t) * 1.6 + Math.max(0, -p) * 0.9;
          const bob = still.matches ? 0 : Math.sin(time * 0.9 + i * 1.7);
          cap.position.set(home.x * spread, home.y * spread + bob * 0.06, home.z + (1 - t) * 3);
          cap.rotation.set(turn[0] + bob * 0.08 + (1 - t) * 4, turn[1], turn[2] + (1 - t) * 3);
          cap.scale.setScalar(Math.max(0.001, size * t));
        });
      },
    };
  }

  /* ---------- Projects: a laptop that opens and shows the project ---------- */
  const metal = solid(0xb4bed0, 0.75, 0.34);
  const black = solid(0x0a0f1c, 0.1, 0.6);
  const shape = {
    base: new RoundedBoxGeometry(3.2, 0.13, 2.2, 4, 0.06),
    lid: new RoundedBoxGeometry(3.2, 2.12, 0.07, 4, 0.034),
    bezel: new THREE.PlaneGeometry(3.12, 2.04),
    screen: new THREE.PlaneGeometry(3.0, 1.9),
    key: new RoundedBoxGeometry(0.185, 0.04, 0.185, 2, 0.018),
    space: new RoundedBoxGeometry(1.0, 0.04, 0.185, 2, 0.018),
    pad: new THREE.PlaneGeometry(1.05, 0.62),
  };
  const keyMaterial = solid(0x18213a, 0, 0.6);
  const enterMaterial = solid(AMBER, 0, 0.5);
  const padMaterial = solid(0x98a3b8, 0.6, 0.45);

  function laptopModel(img, side, fill) {
    const group = new THREE.Group();
    const body = new THREE.Group();
    body.position.y = -0.8;
    group.add(body);
    body.add(new THREE.Mesh(shape.base, metal));

    const keys = new THREE.InstancedMesh(shape.key, keyMaterial, 13 * 4 - 1);
    const m = new THREE.Matrix4();
    let n = 0;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) {
      if (r === 2 && c === 12) continue; // The Enter key is added below.
      m.makeTranslation(-1.32 + c * 0.22, 0.075, -0.82 + r * 0.22);
      keys.setMatrixAt(n++, m);
    }
    keys.computeBoundingSphere();
    const enter = new THREE.Mesh(shape.key, enterMaterial);
    enter.position.set(1.32, 0.075, -0.38);
    const space = new THREE.Mesh(shape.space, keyMaterial);
    space.position.set(0, 0.075, 0.06);
    const pad = new THREE.Mesh(shape.pad, padMaterial);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(0, 0.067, 0.62);
    body.add(keys, enter, space, pad);

    const lid = new THREE.Group();
    lid.position.set(0, 0.1, -1.06);
    const shell = new THREE.Mesh(shape.lid, metal);
    shell.position.y = 1.07;
    const bezel = new THREE.Mesh(shape.bezel, black);
    bezel.position.set(0, 1.07, 0.037);
    const map = paint(1500, 950, (c, w, h) => {
      c.fillStyle = fill; c.fillRect(0, 0, w, h);
      const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const iw = img.naturalWidth * s;
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, (w - iw) / 2, 0, iw, img.naturalHeight * s);
    });
    const glass = flat(map);
    glass.transparent = false;
    const screen = new THREE.Mesh(shape.screen, glass);
    screen.position.set(0, 1.07, 0.041);
    lid.add(shell, bezel, screen);
    body.add(lid);

    return {
      group, width: 3.75, height: 2.9,
      update(p, time, pointer) {
        const at = still.matches ? 0 : p;
        const open = ease(1 - (at - 0.12) / 0.5);
        lid.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, -0.24, open);
        glass.color.setScalar(ease((open - 0.35) / 0.5));
        group.rotation.y = side * (0.3 + at * 1.1) + pointer.x * 0.12;
        group.rotation.x = 0.3 + clamp(at, 0, 1) * 0.55 + pointer.y * 0.06;
        group.position.y += still.matches ? 0 : Math.sin(time * 0.8 + side) * 4;
      },
    };
  }

  /* ---------- Skills: a keyboard whose keys drop into place ---------- */
  const caps = [];
  function keyboardModel() {
    const group = new THREE.Group();
    const board = new THREE.Mesh(new RoundedBoxGeometry(5.5, 0.4, 4.5, 5, 0.16), solid(0x1b2947, 0.2, 0.5));
    board.position.y = -0.32;
    const edge = new THREE.Mesh(new RoundedBoxGeometry(5.62, 0.12, 4.62, 4, 0.05), solid(AMBER, 0, 0.4));
    edge.position.y = -0.46;
    group.add(board, edge);
    [
      [['Python', 'amber'], ['Java', 'amber'], ['JavaScript', 'amber', 2], ['SQL', 'amber']],
      [['HTML', 'pale'], ['CSS', 'pale'], ['React', 'pale'], ['Node.js', 'pale'], ['Flask', 'pale']],
      [['REST APIs', 'pale'], ['MySQL', 'navy'], ['SQLite', 'navy'], ['Git', 'dark'], ['GitHub', 'dark']],
      [['VS Code', 'dark'], ['Postman', 'dark'], ['Linux', 'navy'], ['Docker', 'navy'], ['AWS', 'navy']],
    ].forEach((row, r) => {
      let x = -2.5;
      row.forEach(([label, tone, w = 1]) => {
        const cap = keycap(label, tone, w);
        cap.position.set(x + w / 2, 0, r - 1.5);
        x += w;
        cap.userData.order = (caps.length * 7) % 19;
        cap.userData.press = 0;
        cap.userData.body.userData.cap = cap;
        caps.push(cap);
        group.add(cap);
      });
    });
    let typed = null, nextType = 0;
    return {
      group, width: 6.6, height: 5.5,
      update(p, time, pointer, dt) {
        const at = still.matches ? 0 : p;
        group.rotation.x = 0.92 + clamp(at, -1, 1) * 0.35 + pointer.y * 0.08;
        group.rotation.y = -0.2 + at * 0.7 + pointer.x * 0.14;
        if (!still.matches && time > nextType) {
          typed = caps[Math.floor(Math.random() * caps.length)];
          nextType = time + 0.35 + Math.random() * 0.5;
        }
        const down = !still.matches && time < nextType - 0.25 ? typed : null;
        for (const cap of caps) {
          const u = cap.userData;
          const t = still.matches ? 1 : ease((0.72 - at - u.order * 0.012) / 0.42);
          const target = cap === held ? 1 : cap === down ? 0.7 : 0;
          u.press += (target - u.press) * Math.min(1, dt * 22);
          cap.position.y = 0.14 + (1 - t) * (3.2 + u.order * 0.12) - u.press * 0.2;
          cap.rotation.x = (1 - t) * (u.order % 2 ? 2.4 : -2);
          cap.rotation.z = (1 - t) * (u.order % 3 - 1) * 1.4;
          cap.scale.setScalar(Math.max(0.001, clamp(t * 3)));
        }
      },
    };
  }

  /* ---------- Put a model on each stage ---------- */
  const stages = [];
  for (const el of document.querySelectorAll('.stage')) {
    const img = el.querySelector('img');
    if (img) { img.loading = 'eager'; await img.decode().catch(() => {}); }
    const model = el.dataset.model === 'photo' ? photoModel(img)
      : el.dataset.model === 'keyboard' ? keyboardModel()
      : laptopModel(img, Number(el.dataset.side), el.dataset.fill);
    model.group.visible = false;
    scene.add(model.group);
    stages.push({ el, model });
  }

  /* ---------- Pointer ---------- */
  const aim = { x: 0, y: 0 }, pointer = { x: 0, y: 0 };
  const cursor = new THREE.Vector2(9, 9);
  const ray = new THREE.Raycaster();
  let held = null;
  addEventListener('pointermove', e => {
    cursor.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2);
    if (e.pointerType === 'mouse') { aim.x = cursor.x; aim.y = -cursor.y; }
  }, { passive: true });
  addEventListener('pointerdown', e => cursor.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2), { passive: true });
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') cursor.set(9, 9); }, { passive: true });
  addEventListener('pointercancel', () => cursor.set(9, 9), { passive: true });

  /* ---------- Drawing ---------- */
  const began = performance.now();
  let last = began, drewSomething = true;
  function draw(now) {
    const time = (now - began) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const follow = still.matches ? 0 : Math.min(1, dt * 5);
    pointer.x += (aim.x - pointer.x) * follow;
    pointer.y += (aim.y - pointer.y) * follow;

    let any = false;
    for (const { el, model } of stages) {
      const r = el.getBoundingClientRect();
      const show = r.bottom > -r.height * 0.3 && r.top < H + r.height * 0.3;
      model.group.visible = show;
      if (!show) continue;
      any = true;
      const cy = r.top + r.height / 2;
      model.group.position.set(r.left + r.width / 2 - W / 2, H / 2 - cy, 0);
      model.group.scale.setScalar(Math.min(r.width / model.width, r.height / model.height));
      if (el.dataset.model === 'keyboard') {
        ray.setFromCamera(cursor, camera);
        held = ray.intersectObjects(caps.map(c => c.userData.body))[0]?.object.userData.cap ?? null;
      }
      // 0 when the stage is in the middle of the window, 1 one window below it.
      model.update((cy - H / 2) / H, time, pointer, dt);
    }
    if (any || drewSomething) renderer.render(scene, camera);
    drewSomething = any;
  }

  function run() {
    renderer.setAnimationLoop(still.matches ? null : draw);
    if (still.matches) draw(performance.now());
  }
  const redraw = () => { if (still.matches) draw(performance.now()); };
  resize();
  addEventListener('resize', () => { resize(); redraw(); });
  addEventListener('scroll', redraw, { passive: true });
  still.addEventListener('change', run);
  canvas.addEventListener('webglcontextlost', () => {
    renderer.setAnimationLoop(null);
    root.classList.remove('has-3d');
  });
  run();
  root.classList.add('has-3d');
}
