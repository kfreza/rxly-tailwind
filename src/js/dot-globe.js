// Spinning dotted Earth on <canvas data-dot-globe> behind the FAQ dome.
import { motionPaused } from './motion.js';

const FRAME_MS = 1000 / 30; // a slow spin looks the same at 30fps; halves the redraw cost
const SIDES = 12;
const COS = Array.from({ length: SIDES }, (_, k) => Math.cos((k / SIDES) * 2 * Math.PI));
const SIN = Array.from({ length: SIDES }, (_, k) => Math.sin((k / SIDES) * 2 * Math.PI));

// Values measured from the Figma video fill (docs/BRIEF.md).
const SETTINGS = {
  speed: 21.67, // degrees/s; video does one turn per 16.6 s
  tilt: 12.5, // degrees the north pole leans toward the viewer
  dot: 0.011, // dot radius as a share of the globe radius
  color: '#424242',
  start: 0, // degrees; 0 = video's first frame, Asia in front
};

// Land bitmap, 2.65° × 3.333° cells, rows 71.5°N to 53°S; bit = land.
const MAP = {
  dLat: 2.65,
  cols: 108,
  phase: 3.25,
  top: 27,
  rows: [
    '00000000001cfe0000000000000',
    '0000000003fbff8000000000000',
    '0000000000e7ff800000000e030',
    '000000000a07ff80000000310de',
    'f80000000501ff80000078277ff',
    'fe00000020f8ff000000fe1f7ff',
    'fe000000721cff000001fc7ffff',
    'fe0007fffa5cfe000003fffffff',
    'd8000ffffff8f0800007fffffff',
    '30000ffffe0060800011dfffff8',
    '60000ffffc14000000397fffff4',
    '4000060fff1c0000005bffffff8',
    '0000040fffd60000000fffffff8',
    '00000007ffff0000001fffffff0',
    '00000003fff80000000f7fffff0',
    '00000001fffe0000003dbfffff0',
    '00000001fff800000038afffff0',
    '00000001fff0000000300fffffc',
    '00000001ffe00000000003ffff8',
    '00000000ffc00000001c07ffff0',
    '00000000ffc00000003f03cfff0',
    '0000000058400000003ff3e7ff0',
    '0000000058600000007ff9f9ff0',
    '000000001800000000fffdf8f60',
    '000000000f70000000fffef0e60',
    '000000000718000000ffffe0c00',
    '000000000180000000ffff80c00',
    '000000000088000000ffffc0400',
    '0000000000ff0000007fffc0000',
    '00000000003f8000001fffc0020',
    '00000000003fc0000003ff80010',
    '00000000003fe0000001ff00018',
    '00000000003ffc000001fe0000c',
    '00000000003ffc000000fe00006',
    '00000000001ffc000000fe00000',
    '00000000000ff8000001fe40004',
    '000000000007f8000001fe40004',
    '800000000007f8000000fc4000b',
    'c00000000007e0000000f800005',
    'c00000000007c0000000f800009',
    'c00000000007c00000003800007',
    '00000000000f800000000000005',
    '00000000000f000000000000000',
    '000000000007000000000000000',
    '00000000001e000000000000000',
    '000000000018000000000000000',
    '000000000010000000000000000',
    '000000000008000000000000000',
  ],
};

function landPoints() {
  const pts = [];
  const dLon = 360 / MAP.cols;
  MAP.rows.forEach((hex, r) => {
    const lat = ((MAP.top - r) * MAP.dLat * Math.PI) / 180;
    for (let c = 0; c < MAP.cols; c++) {
      const nib = parseInt(hex[c >> 2], 16);
      if (nib & (8 >> (c & 3))) pts.push([Math.sin(lat), Math.cos(lat), ((MAP.phase + c * dLon) * Math.PI) / 180]);
    }
  });
  return pts;
}

export function initDotGlobes() {
  const canvases = [...document.querySelectorAll('canvas[data-dot-globe]')];
  if (!canvases.length) return;
  const pts = landPoints();
  const tilt = (SETTINGS.tilt * Math.PI) / 180;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  canvases.forEach((cv) => {
    const g = cv.getContext('2d');
    let size = 0;
    let visible = false;
    let raf = 0;
    let t0 = 0;
    let elapsed = 0; // seconds of spin shown so far (kept across pauses)

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // soft dots: 1.5x is indistinguishable
      size = cv.clientWidth;
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (spinDeg) => {
      const R = size / 2;
      const r = SETTINGS.dot * R;
      const spin = (spinDeg * Math.PI) / 180;
      g.clearRect(0, 0, size, size);
      g.fillStyle = SETTINGS.color;
      g.beginPath();
      for (const [sinLat, cosLat, lon0] of pts) {
        const lon = lon0 + spin;
        const x = cosLat * Math.sin(lon);
        const z0 = cosLat * Math.cos(lon);
        const y = sinLat * ct - z0 * st; // up
        const z = sinLat * st + z0 * ct; // toward the viewer
        if (z <= 0) continue; // far side
        const px = R + R * x;
        const py = R - R * y;
        // flat surface dot: squashed toward the edge, minor axis along the radius.
        // A 12-sided polygon: same look at ~3px, far cheaper than ellipse() on phones.
        const rho = Math.hypot(x, y);
        const ca = rho > 1e-6 ? x / rho : 1;
        const sa = rho > 1e-6 ? -y / rho : 0;
        const a = r * z;
        for (let k = 0; k < SIDES; k++) {
          const u = a * COS[k];
          const v = r * SIN[k];
          const qx = px + u * ca - v * sa;
          const qy = py + u * sa + v * ca;
          k ? g.lineTo(qx, qy) : g.moveTo(qx, qy);
        }
        g.closePath();
      }
      g.fill();
    };

    let lastDraw = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!t0) t0 = now - elapsed * 1000;
      if (now - lastDraw < FRAME_MS - 2) return;
      lastDraw = now;
      elapsed = (now - t0) / 1000;
      draw(SETTINGS.start + SETTINGS.speed * elapsed);
    };
    const update = () => {
      cancelAnimationFrame(raf);
      t0 = 0;
      if (visible && !reduced.matches && !motionPaused()) raf = requestAnimationFrame(frame);
      else draw(SETTINGS.start + SETTINGS.speed * elapsed);
    };

    resize();
    draw(SETTINGS.start);
    new ResizeObserver(() => {
      resize();
      draw(SETTINGS.start + SETTINGS.speed * elapsed);
    }).observe(cv);
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      update();
    }).observe(cv);
    reduced.addEventListener?.('change', update);
    document.addEventListener('rxly:motion', update);
  });
}
