// Sizes the Bangladesh globe ring to pass through the card corner dots.
export function initBdRing() {
  const ring = document.querySelector('[data-bd-ring]');
  if (!ring) return;
  const lines = [...document.querySelectorAll('[data-bd-line]')];
  const dots = () => [...document.querySelectorAll('#bangladesh .cs_bd_dot')].filter((d) => d.offsetParent);
  // Card's scroll-in translate in px; "none" gives [0, 0]
  const slide = (d) => {
    const [tx = 0, ty = 0] = (getComputedStyle(d.parentElement).translate.match(/-?[\d.]+/g) || []).map(Number);
    return [tx, ty];
  };
  const fit = () => {
    ring.style.removeProperty('inset');
    lines.forEach((l) => l.style.removeProperty('top'));
    const ds = dots();
    if (!ds.length) return;
    const r = ring.parentElement.getBoundingClientRect(); // inset is relative to the globe frame
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    // The four farthest dots are the corners; middle dots sit on the lines
    const dist = ds
      .map((d) => {
        const b = d.getBoundingClientRect();
        // Subtract the slide so the ring matches the resting position
        const [tx, ty] = slide(d);
        return Math.hypot(b.left + b.width / 2 - tx - cx, b.top + b.height / 2 - ty - cy);
      })
      .sort((a, b) => b - a)
      .slice(0, 4);
    const radius = dist.reduce((a, b) => a + b, 0) / dist.length + 0.5; // + half the 1px border
    ring.style.inset = `${(r.width / 2 - radius).toFixed(2)}px`;

    // Connector lines through the middle dots' centres, pixel-snapped
    const middle = ds
      .map((d) => {
        const b = d.getBoundingClientRect();
        const [, ty] = slide(d);
        return b.top + b.height / 2 - ty;
      })
      .sort((a, b) => Math.abs(a - cy) - Math.abs(b - cy))[0];
    const lineTop = Math.round(middle - 0.5) - r.top;
    lines.forEach((l) => (l.style.top = `${lineTop}px`));
  };
  fit();
  window.addEventListener('resize', fit, { passive: true });
  document.fonts?.ready.then(fit);
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(document.querySelector('#bangladesh'));
  // Re-fit after cards finish sliding in
  document.querySelectorAll('#bangladesh .cs_bd_tile').forEach((t) =>
    t.addEventListener('transitionend', (e) => { if (e.propertyName === 'translate') fit(); }),
  );
}
