// Lazy-loads the three.js CTA hex wall when [data-hex-wall] nears view.
// The panel's still <img> stays as poster and no-WebGL/reduced-motion fallback.
import { motionPaused } from './motion.js';

export function initHexWall() {
  const panels = document.querySelectorAll('[data-hex-wall]');
  if (!panels.length || !('IntersectionObserver' in window)) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;
  // Phones, touch tablets, data-saver and low-memory devices keep the still image
  // (scene is ~120 KB gz plus continuous GPU work).
  const conn = navigator.connection;
  const lowEnd = conn?.saveData || (navigator.deviceMemory && navigator.deviceMemory < 4);
  const desktop = window.matchMedia('(min-width: 768px) and (pointer: fine)').matches;
  if (lowEnd || !desktop) return;

  const mounted = new Set();
  const mount = (panel) => {
    if (motionPaused() || mounted.has(panel)) return; // paused: load once resumed
    mounted.add(panel);
    io.unobserve(panel);
    import('./hex-wall-scene.js')
      .then(({ mountHexWall }) => mountHexWall(panel, reduced))
      .catch(() => {}); // no scene: the still image stays
  };
  const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && mount(e.target)), {
    rootMargin: '400px 0px',
  });
  panels.forEach((p) => io.observe(p));
  // Shader compile blocks for 1-3s on a cold cache: do it while the visitor is idle, not mid-scroll.
  const idle = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 2000));
  const early = () => idle(() => panels.forEach(mount), { timeout: 5000 });
  if (document.readyState === 'complete') early();
  else window.addEventListener('load', early, { once: true });
  // Resumed while the panel is near view: re-observing fires a fresh entry.
  document.addEventListener('rxly:motion', (e) => {
    if (e.detail.paused) return;
    panels.forEach((p) => {
      if (mounted.has(p)) return; // a mounted scene resumes itself
      io.unobserve(p);
      io.observe(p);
    });
  });
}
