// Pause control for looping animations (WCAG 2.2.2). Remembered across visits.
// Loops listen for 'rxly:motion'; SVG images swap to their data-static-src copy.
const KEY = 'rxly-motion';

export const motionPaused = () => document.documentElement.classList.contains('cs_paused');

export function initMotion() {
  const btn = document.querySelector('[data-motion-toggle]');
  const imgs = [...document.querySelectorAll('img[data-static-src]')];

  const set = (paused, save) => {
    document.documentElement.classList.toggle('cs_paused', paused);
    btn?.setAttribute('aria-pressed', String(paused));
    imgs.forEach((img) => {
      img.dataset.liveSrc ??= img.getAttribute('src');
      const src = paused ? img.dataset.staticSrc : img.dataset.liveSrc;
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    });
    if (save) {
      try {
        localStorage.setItem(KEY, paused ? 'paused' : 'playing');
      } catch {}
    }
    document.dispatchEvent(new CustomEvent('rxly:motion', { detail: { paused } }));
  };

  set(motionPaused(), false); // the head script already applied a stored choice
  btn?.addEventListener('click', () => set(!motionPaused(), true));
}
