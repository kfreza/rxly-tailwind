// CTA hexagon wall — the Figma background rebuilt as a live 3D scene (js/hex-wall-scene.js).
// Approved demo: https://claude.ai/artifact/AUKxRYTudcb3CdUMv726Se, motion 1 "Build, then breathe".
// Usage: <div data-hex-wall> on the CTA panel, with the still Figma <img> inside it. The image stays
// as the poster, and is all that shows with reduced motion, without WebGL, or before the scene loads.
// Three.js is fetched only when the panel comes near the screen, so it never slows the first load.

export function initHexWall() {
  const panels = document.querySelectorAll('[data-hex-wall]');
  if (!panels.length || !('IntersectionObserver' in window)) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;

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
