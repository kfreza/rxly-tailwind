// Lazy-loads the three.js CTA hex wall when [data-hex-wall] nears view.
// The panel's still <img> stays as poster and no-WebGL/reduced-motion fallback.

export function initHexWall() {
  const panels = document.querySelectorAll('[data-hex-wall]');
  if (!panels.length || !('IntersectionObserver' in window)) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;
  // Phones, data-saver and low-memory devices keep the still image (scene is ~120 KB gz + GPU load).
  const conn = navigator.connection;
  const lowEnd = conn?.saveData || (navigator.deviceMemory && navigator.deviceMemory < 4);
  if (lowEnd || window.matchMedia('(max-width: 767px)').matches) return;

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        import('./hex-wall-scene.js')
          .then(({ mountHexWall }) => mountHexWall(e.target, reduced))
          .catch(() => {}); // no scene: the still image stays
      });
    },
    { rootMargin: '400px 0px' },
  );
  panels.forEach((p) => io.observe(p));
}
