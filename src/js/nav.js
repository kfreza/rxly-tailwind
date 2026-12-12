// Header: scroll shadow, scroll-spy, auto-hide, logo-to-top, accessible mobile menu.

// Reload or Back at a #hash: Chrome can restore the visitor's spot, then still jump to the hash.
// Hold the spot they left until they scroll themselves (or 3s pass).
const SPOT_KEY = 'rxly-spot';
export function keepRestoredSpot() {
  window.addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem(SPOT_KEY, `${location.href} ${Math.round(window.scrollY)}`);
    } catch {}
  });
  const type = performance.getEntriesByType?.('navigation')[0]?.type;
  if (!location.hash || (type !== 'reload' && type !== 'back_forward')) return;
  let saved = '';
  try {
    saved = sessionStorage.getItem(SPOT_KEY) ?? '';
  } catch {}
  const cut = saved.lastIndexOf(' ');
  const y = Number(saved.slice(cut + 1));
  if (cut < 0 || saved.slice(0, cut) !== location.href || !Number.isFinite(y)) return;

  const hold = () => {
    if (Math.abs(window.scrollY - y) > 2) window.scrollTo({ top: y, behavior: 'instant' });
  };
  const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  const stop = () => {
    window.removeEventListener('scroll', hold);
    events.forEach((t) => window.removeEventListener(t, stop));
  };
  window.addEventListener('scroll', hold, { passive: true });
  events.forEach((t) => window.addEventListener(t, stop, { passive: true }));
  setTimeout(stop, 3000);
  hold();
}

export function initNav() {
  const header = document.querySelector('[data-nav]');
  if (!header) return;

  // Scroll-spy: the section crossing 35% down the viewport gets aria-current.
  const links = [...header.querySelectorAll('nav a.cs_nav_link[href^="#"]')].filter((a) => !a.closest('[data-menu]'));
  const sections = links.map((a) => document.querySelector(a.getAttribute('href')));
  // Read phase returns the index; the write only happens when it changes.
  let spied = -2;
  const spyIndex = () => {
    const line = window.innerHeight * 0.35;
    let current = -1;
    sections.forEach((s, i) => {
      if (!s) return;
      const r = s.getBoundingClientRect();
      if (r.top <= line && r.bottom > line) current = i;
    });
    return current;
  };
  const setSpy = (current) => {
    if (current === spied) return;
    spied = current;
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

  let headerH = header.offsetHeight; // fixed per breakpoint; refreshed on resize
  const updateHidden = (y, pinShown) => {
    if (y <= headerH || jumping || pinShown) {
      header.removeAttribute('data-hidden');
      lastY = y;
      return;
    }
    const delta = y - lastY;
    if (Math.abs(delta) < JITTER_PX) return;
    header.toggleAttribute('data-hidden', delta > 0);
    lastY = y;
  };

  // One pass per frame: all layout reads first, then attribute writes.
  let queued = 0;
  const update = () => {
    queued = 0;
    const y = window.scrollY;
    const pinShown = pinOnScreen();
    const current = spyIndex();
    header.toggleAttribute('data-scrolled', y > 8);
    updateHidden(y, pinShown);
    setSpy(current);
  };
  const onScroll = () => {
    if (!queued) queued = requestAnimationFrame(update);
  };
  header.addEventListener('focusin', () => header.removeAttribute('data-hidden'));
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener(
    'resize',
    () => {
      headerH = header.offsetHeight;
      onScroll();
    },
    { passive: true },
  );

  // Scroll to top without leaving a hash in the URL.
  document.querySelectorAll('[data-scroll-top]').forEach((a) =>
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // let "open in new tab" work
      e.preventDefault();
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      history.replaceState(null, '', location.pathname + location.search);
      // Footer logo: move focus to the top too, so the next Tab starts there.
      if (!header.contains(a)) header.querySelector('[data-scroll-top]')?.focus({ preventScroll: true });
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

  // Widened to desktop while open: the burger disappears, so focus goes to the first desktop link.
  window.matchMedia('(min-width: 75rem)').addEventListener('change', (e) => {
    if (!e.matches) return;
    const hadFocus = menu.contains(document.activeElement);
    close({ restoreFocus: false });
    if (hadFocus) header.querySelector('nav a.cs_nav_link[href^="#"]')?.focus();
  });
}
