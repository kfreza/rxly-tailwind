// Header behaviour: shadow once scrolled, active-section underline (scroll-spy), auto-hide on
// scroll down, logo-to-top without a hash, and the accessible mobile menu (focus trap, Esc, scroll lock).
export function initNav() {
  const header = document.querySelector('[data-nav]');
  if (!header) return;

  // Active section: the header link of the section that crosses a line ~35% down the screen keeps its
  // underline (aria-current). None on the hero or below the FAQ.
  const links = [...header.querySelectorAll('nav a.nav-link[href^="#"]')].filter((a) => !a.closest('[data-menu]'));
  const sections = links.map((a) => document.querySelector(a.getAttribute('href')));
  const spy = () => {
    const line = window.innerHeight * 0.35;
    let current = -1;
    sections.forEach((s, i) => {
      if (!s) return;
      const r = s.getBoundingClientRect();
      if (r.top <= line && r.bottom > line) current = i;
    });
    links.forEach((a, i) => (i === current ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
  };

  // Auto-hide: slide the header up while scrolling down, bring it back on any scroll up.
  // It always shows while the page is within one header-height of the top.
  const JITTER_PX = 6; // ignore scroll moves smaller than this (trackpad wobble)
  let lastY = window.scrollY;

  const updateHidden = (y) => {
    if (y <= header.offsetHeight) {
      header.removeAttribute('data-hidden');
      lastY = y;
      return;
    }
    const delta = y - lastY;
    if (Math.abs(delta) < JITTER_PX) return;
    header.toggleAttribute('data-hidden', delta > 0); // down = hide, up = show
    lastY = y;
  };

  const onScroll = () => {
    const y = window.scrollY;
    header.toggleAttribute('data-scrolled', y > 8);
    updateHidden(y);
    spy();
  };
  // Keyboard users tabbing into a hidden header should see it.
  header.addEventListener('focusin', () => header.removeAttribute('data-hidden'));
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', spy, { passive: true });

  // Logo links scroll to the top without leaving a hash in the URL (and clear any section hash).
  document.querySelectorAll('[data-scroll-top]').forEach((a) =>
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let "open in new tab" work
      e.preventDefault();
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      history.replaceState(null, '', location.pathname + location.search);
    }),
  );

  // The menu lives outside <header> (see sections/nav.html), so query the document for it.
  const menu = document.querySelector('[data-menu]');
  const openBtn = header.querySelector('[data-menu-open]');
  if (!menu || !openBtn) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const EXIT_MS = 180; // must match .menu-panel's closing transition
  let exitTimer = 0;

  const focusables = () =>
    [...menu.querySelectorAll('a[href], button:not([disabled])')].filter((el) => el.offsetParent !== null);

  // The panel is clipped to the burger's own box, so it grows out of the button that was pressed.
  // Measured on every open and close: the button moves with the gutter and the header's height.
  const setClipOrigin = () => {
    const r = openBtn.getBoundingClientRect();
    menu.style.setProperty('--clip-top', `${Math.round(r.top)}px`);
    menu.style.setProperty('--clip-right', `${Math.round(window.innerWidth - r.right)}px`);
    menu.style.setProperty('--clip-bottom', `${Math.round(window.innerHeight - r.bottom)}px`);
    menu.style.setProperty('--clip-left', `${Math.round(r.left)}px`);
  };

  const open = () => {
    clearTimeout(exitTimer);
    setClipOrigin();
    menu.hidden = false;
    void menu.offsetWidth; // flush the closed clip-path so it is the transition's start value
    menu.classList.add('is-open');
    openBtn.setAttribute('aria-expanded', 'true');
    document.documentElement.style.overflow = 'hidden';
    focusables()[0]?.focus();
  };
  const close = ({ restoreFocus = true } = {}) => {
    if (menu.hidden) return;
    setClipOrigin(); // shrink back to where the button is now, not where it was on open
    menu.classList.remove('is-open');
    openBtn.setAttribute('aria-expanded', 'false');
    document.documentElement.style.overflow = '';
    if (restoreFocus) openBtn.focus();
    clearTimeout(exitTimer);
    exitTimer = setTimeout(() => (menu.hidden = true), reduced.matches ? 0 : EXIT_MS);
  };

  openBtn.addEventListener('click', open);
  menu.querySelectorAll('[data-menu-close]').forEach((el) => el.addEventListener('click', () => close()));
  menu.querySelectorAll('[data-menu-link]').forEach((el) =>
    el.addEventListener('click', () => close({ restoreFocus: false })),
  );

  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return close();
    if (e.key !== 'Tab') return;
    const items = focusables();
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // Close if the viewport grows to desktop while open.
  window.matchMedia('(min-width: 75rem)').addEventListener('change', (e) => e.matches && close({ restoreFocus: false }));
}
