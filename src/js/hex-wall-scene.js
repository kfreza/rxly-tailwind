// CTA 3D hexagon wall scene, loaded on demand by hex-wall.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { motionPaused } from './motion.js';

const FRAME_MS = 1000 / 30; // slow breathing/glow motion: 30fps looks the same, half the GPU work

const SETTINGS = {
  glowCount: 6, // tiles lit at once
  glowHold: [2.2, 4.8], // seconds a tile stays lit (random within)
  glowGap: [0.4, 1.1], // seconds between new tiles lighting
  glowStart: 2.4, // seconds after the build starts before the first glow
  breathe: 0.32, // height of the breathing wave (world units)
  floor: '#0042b8', // panel colour behind the tiles
  tile: '#1d4cb0',
  maxPixelRatio: 1.5,
};

// Desktop panel 1818×609 px = 29.8 × 10 world units; y +5 is top.
const FW = 29.8, VH = 10, R = 1.16, L = 6, FLOOR = 0.04, HR = R * 0.86; // HR leaves a hairline seam between tiles
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const easeBack = (p) => { const c = 1.4; p -= 1; return 1 + (c + 1) * p * p * p + c * p * p; };
const pick = (a) => a[(Math.random() * a.length) | 0];
const between = ([a, b]) => a + Math.random() * (b - a);

// Seeded Figma-like layout: dense on the right, thinning toward the copy.
function buildLayout() {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tiles = [];
  const add = (row, col, r) => {
    const x = R * Math.sqrt(3) * (col + 0.5 * (row & 1)), y = R * 1.5 * row, u = x / FW, v = (5 - y) / VH;
    const m = sm(0.56, 0.78, u + (r() - 0.5) * 0.14 - Math.max(0, v - 0.85) * 0.1);
    tiles.push({ x, y, u, v, m, n: r(), lone: false });
  };
  for (let row = -6; row <= 6; row++) for (let col = -2; col <= 17; col++) add(row, col, rnd);
  // extra rows above and below for tall (phone) panels
  let seed2 = 11;
  const rnd2 = () => (seed2 = (seed2 * 16807) % 2147483647) / 2147483647;
  for (let row = -11; row <= 11; row++) if (Math.abs(row) > 6) for (let col = -2; col <= 17; col++) add(row, col, rnd2);

  const near = (u, v) => tiles.reduce((best, t) => ((t.u - u) ** 2 * 9 + (t.v - v) ** 2 < (best.u - u) ** 2 * 9 + (best.v - v) ** 2 ? t : best));
  [[0.72, 0.05], [0.66, 0.36], [0.99, 0.2], [0.89, 0.72], [0.65, 0.8], [0.37, 0.82]].forEach(([u, v]) => { const t = near(u, v); t.m = Math.max(t.m, 0.75); t.raised = true; });
  // fill single gaps inside the cluster
  tiles.forEach((t) => { const ns = tiles.filter((o) => o !== t && Math.hypot(o.x - t.x, o.y - t.y) < R * 2.1); if (t.m < 0.3 && ns.filter((o) => o.m > 0.3).length >= 4) t.m = 0.3; });
  const live = tiles.filter((t) => t.m > 0.04);
  live.forEach((t) => { t.b0 = t.m * (0.3 + 2.0 * t.n) + (t.raised ? 0.35 : 0); t.delay = (1 - t.u) * 1.6 + rnd() * 0.45; });
  const nb = live.map((t) => live.filter((o) => o !== t && Math.hypot(o.x - t.x, o.y - t.y) < R * 2.1));
  // smooth heights so no tile sits in a deep well
  live.forEach((t, i) => { const ns = nb[i], avg = ns.reduce((a, o) => a + o.b0, 0) / (ns.length || 1), mx = Math.max(0, ...ns.map((o) => o.b0)); t.b = Math.max(0.65 * t.b0 + 0.35 * avg, mx - 0.8, 0.12); });
  return { live, nbi: nb.map((ns) => ns.map((o) => live.indexOf(o))) };
}

export function mountHexWall(panel, reduced) {
  const img = panel.querySelector('img');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'pointer-events-none absolute inset-0 -z-10 size-full';
  const shade = document.createElement('div');
  shade.className = 'pointer-events-none absolute inset-0 -z-10';
  shade.style.background = 'radial-gradient(120% 90% at 30% 20%,rgba(30,110,255,.10),transparent 60%),linear-gradient(180deg,transparent 55%,rgba(0,10,60,.28))';

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false }); // composer target already has 4x MSAA
  } catch {
    return; // no WebGL: keep the still image
  }
  if (img) (img.closest('picture') ?? img).after(canvas, shade);
  else panel.prepend(canvas, shade);
  canvas.style.opacity = '0';

  const { live, nbi } = buildLayout();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, SETTINGS.maxPixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#003ba2');
  const camera = new THREE.PerspectiveCamera(30, 3, 1, 140);

  scene.add(new THREE.AmbientLight(0xffffff, 0.24));
  const sun = new THREE.DirectionalLight(0xffffff, 1.0);
  sun.position.set(6, 14, 16);
  sun.target.position.set(18, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); // re-rendered every frame; half-size map with half the blur radius
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 22, bottom: -22, near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 7;
  sun.shadow.blurSamples = 8;
  renderer.shadowMap.autoUpdate = false; // refreshed every other frame in frame()
  renderer.shadowMap.needsUpdate = true;
  scene.add(sun, sun.target);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 140), new THREE.MeshLambertMaterial({ color: SETTINGS.floor }));
  floor.position.set(FW / 2, 0, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // Pointy-top hexagon prism with soft bevel; top face at z = 0
  const shape = new THREE.Shape();
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    k ? shape.lineTo(HR * Math.cos(a), HR * Math.sin(a)) : shape.moveTo(HR * Math.cos(a), HR * Math.sin(a));
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.13, bevelSegments: 8, curveSegments: 1 });
  geo.translate(0, 0, -L - 0.16);
  const aGlow = new THREE.InstancedBufferAttribute(new Float32Array(live.length), 1);
  geo.setAttribute('aGlow', aGlow);

  // Figma glow: cyan centre fading to blue rim, sides darker
  const mat = new THREE.MeshStandardMaterial({ color: SETTINGS.tile, roughness: 0.6, metalness: 0.05 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying vec2 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvLocal = position.xy;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nvarying vec2 vLocal;')
      // three pinned to 0.147: output_fragment was renamed in r154, this fails silently
      .replace(
        '#include <output_fragment>',
        `#include <output_fragment>
        float gk = clamp(vGlow, 0.0, 1.6);
        float rr = clamp(length(vLocal) / ${(HR + 0.13).toFixed(3)}, 0.0, 1.0);
        vec3 gcol = mix(vec3(0.0, 0.74, 0.95), vec3(0.0, 0.55, 0.92), smoothstep(0.3, 1.0, rr));
        gcol *= mix(0.62, 1.0, clamp(normal.z, 0.0, 1.0));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gcol, smoothstep(0.0, 1.0, min(gk, 1.0)));`,
      );
  };
  const mesh = new THREE.InstancedMesh(geo, mat, live.length);
  mesh.castShadow = mesh.receiveShadow = true;
  const M = new THREE.Matrix4();
  live.forEach((t, i) => { M.makeTranslation(t.x, t.y, FLOOR); mesh.setMatrixAt(i, M); });
  scene.add(mesh);
  const arr = mesh.instanceMatrix.array;

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 256), 0.42, 0.75, 0.42));

  // Camera pins the wall's right edge; tall phone panels see more rows
  let cand = [];
  const V = new THREE.Vector3();
  const resize = () => {
    const w = panel.clientWidth, h = panel.clientHeight;
    if (!w || !h) return;
    const aspect = w / h, vh = Math.max(VH, 12 / aspect), W = vh * aspect;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const cx = FW - W / 2 + (aspect < 1.2 ? 0.5 : 0), d = vh / 2 / Math.tan(Math.PI / 12);
    camera.position.set(cx, -1.6 * (vh / VH), d + 1);
    camera.lookAt(cx, 0, 1);
    camera.updateMatrixWorld();
    // tiles that may glow: raised tiles inside the view
    cand = live.map((t, i) => i).filter((i) => {
      if (live[i].m <= 0.3) return false;
      V.set(live[i].x, live[i].y, live[i].b).project(camera);
      return Math.abs(V.x) < 0.97 && Math.abs(V.y) < 0.97;
    });
    if (!running) render(); // keep the still frame sharp after a resize
  };

  let started = false, visible = false, running = false, raf = 0, last = 0, el = 0;
  let glows = [], nextGlow = SETTINGS.glowStart;
  const breathe = (t, tm) => Math.sin(tm * 0.7 + t.x * 0.32 + t.y * 0.22) * SETTINGS.breathe * t.m;

  const update = (dt) => {
    if (started) el += dt;
    // random glow: never two touching tiles at once
    if (started && el >= nextGlow && glows.length < SETTINGS.glowCount && cand.length) {
      const lit = new Set(glows.map((g) => g.i)), c = cand.filter((i) => !lit.has(i) && !nbi[i].some((j) => lit.has(j)));
      if (c.length) glows.push({ i: pick(c), at: el, hold: between(SETTINGS.glowHold) });
      nextGlow = el + between(SETTINGS.glowGap);
    }
    glows = glows.filter((g) => el - g.at < g.hold + 1.7);
    aGlow.array.fill(0);
    glows.forEach((g) => { const a = el - g.at; aGlow.array[g.i] = Math.max(aGlow.array[g.i], sm(0, 0.8, a) * (1 - sm(g.hold + 0.8, g.hold + 1.7, a))); });
    live.forEach((t, i) => {
      const p = Math.min(1, Math.max(0, (el - t.delay) / 1.0));
      const top = FLOOR + (t.b - FLOOR) * easeBack(p) + (el > 3.2 ? breathe(t, el) * Math.min(1, (el - 3.2) / 2) : 0);
      arr[i * 16 + 14] = Math.max(FLOOR, top);
    });
    mesh.instanceMatrix.needsUpdate = true;
    aGlow.needsUpdate = true;
  };
  const render = () => composer.render();

  let tick = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (now - last < FRAME_MS - 2) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    update(dt);
    if (tick++ % 2 === 0) renderer.shadowMap.needsUpdate = true;
    render();
  };
  // Before the build starts nothing moves: draw once instead of every frame.
  const play = () => {
    if (!started) {
      renderer.shadowMap.needsUpdate = true;
      render();
      return;
    }
    if (running || reduced.matches || motionPaused()) return;
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const pause = () => { running = false; cancelAnimationFrame(raf); };

  const ro = new ResizeObserver(resize);
  ro.observe(panel);
  resize();
  // draw flat tiles first, then swap the still image for the canvas
  update(0);
  render();
  canvas.style.transition = 'opacity .4s';
  canvas.style.opacity = '1';
  if (img) img.style.visibility = 'hidden';

  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible && e.intersectionRatio >= 0.35) started = true;
      visible ? play() : pause();
    },
    { threshold: [0, 0.35] },
  );
  io.observe(panel);

  // Pause control (motion.js): show the still image while paused.
  document.addEventListener('rxly:motion', (e) => {
    if (!canvas.isConnected) return; // torn down for reduced motion
    const paused = e.detail.paused;
    canvas.style.opacity = paused ? '0' : '1';
    if (img) img.style.visibility = paused ? '' : 'hidden';
    if (paused) pause();
    else if (visible) play();
  });

  // reduced motion switched on mid-visit: stop and bring the still image back
  reduced.addEventListener?.('change', () => {
    if (!reduced.matches) return;
    pause();
    io.disconnect();
    ro.disconnect();
    canvas.remove();
    shade.remove();
    if (img) img.style.visibility = '';
    renderer.dispose();
  });
}
