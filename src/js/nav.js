// Header: scroll shadow, scroll-spy, auto-hide, logo-to-top, accessible mobile menu.
export function initNav() {
  const header = document.querySelector('[data-nav]');
  if (!header) return;

  // Scroll-spy: the section crossing 35% down the viewport gets aria-current.
  const links = [...header.querySelectorAll('nav a.cs_nav_link[href^="#"]')].filter((a) => !a.closest('[data-menu]'));
  const sections = links.map((a) => document.querySelector(a.getAttribute('href')));
  const spy = () => {
    const line = window.innerHeight * 0.35;
    let current = -1;
    sections.forEach((s, i) => {
      if (!s) return;
      const r = s.getBoundingClientRect();
      if (r.top <= line && r.bottom > line) current = i;
    });
    links.forEach((a, i) => (i === current ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
  };

  const JITTER_PX = 6; // ignore trackpad wobble
  let lastY = window.scrollY;

  // Header stays shown during in-page jumps (scroll-padding expects it) and over pinned pricing,
  // whose sticky stage sits at top: --nav-h and would leave a blank strip.
  let jumping = false;
  let jumpTimer = 0;
  const pin = document.querySelector('[data-pin-section]');
  const pinOnScreen = () => {
    if (!pin?.classList.contains('cs_is_pinned')) return false;
    const r = pin.getBoundingClientRect();
    return r.top < window.innerHeight && r.bottom > 0;
  };
  const holdHeader = () => {
    jumping = true;
    header.removeAttribute('data-hidden');
    clearTimeout(jumpTimer);
    jumpTimer = setTimeout(() => (jumping = false), 2000); // fallback where scrollend is missing
  };
  document.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // new tab: no jump here
    const a = e.target.closest?.('a[href^="#"]');
    if (a && a.getAttribute('href') !== '#') holdHeader();
  });
  document.addEventListener('rxly:jump', holdHeader); // programmatic jumps (pin-cards.js)
  if (location.hash) holdHeader(); // the browser's own jump to #hash on load
  window.addEventListener('scrollend', () => {
    jumping = false;
    clearTimeout(jumpTimer);
  });

  const updateHidden = (y) => {
    if (y <= header.offsetHeight || jumping || pinOnScreen()) {
      header.removeAttribute('data-hidden');
      lastY = y;
      return;
    }
    const delta = y - lastY;
    if (Math.abs(delta) < JITTER_PX) return;
    header.toggleAttribute('data-hidden', delta > 0);
    lastY = y;
  };

  const onScroll = () => {
    const y = window.scrollY;
    header.toggleAttribute('data-scrolled', y > 8);
    updateHidden(y);
    spy();
  };
  header.addEventListener('focusin', () => header.removeAttribute('data-hidden'));
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', spy, { passive: true });

  // Scroll to top without leaving a hash in the URL.
  document.querySelectorAll('[data-scroll-top]').forEach((a) =>
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let "open in new tab" work
      e.preventDefault();
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      history.replaceState(null, '', location.pathname + location.search);
    }),
  );

  // Menu lives outside <header> (sections/nav.html).
  const menu = document.querySelector('[data-menu]');
  const openBtn = header.querySelector('[data-menu-open]');
  if (!menu || !openBtn) return;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const EXIT_MS = 180; // must match components.css .cs_menu_panel closing transition
  let exitTimer = 0;

  const focusables = () =>
    [...menu.querySelectorAll('a[href], button:not([disabled])')].filter((el) => el.offsetParent !== null);

  // Panel grows from the burger's box; re-measured each time since the button moves.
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
    void menu.offsetWidth; // reflow so the closed clip-path is the transition start
    menu.classList.add('cs_is_open');
    openBtn.setAttribute('aria-expanded', 'true');
    document.documentElement.style.overflow = 'hidden';
    focusables()[0]?.focus();
  };
  const close = ({ restoreFocus = true } = {}) => {
    if (menu.hidden) return;
    setClipOrigin();
    menu.classList.remove('cs_is_open');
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

  window.matchMedia('(min-width: 75rem)').addEventListener('change', (e) => e.matches && close({ restoreFocus: false }));
}
