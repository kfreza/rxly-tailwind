// Pricing cards rise in 3D; CSS .cs_is_pinned makes [data-pin-stage] sticky.
const DESK = '(min-width: 75rem)';
const SMOOTH = 0.35; // seconds to catch up with scroll (like GSAP scrub: 0.35)
const PAD_TOP = 120; // Figma: section top → pill
const PAD_BOTTOM = 121; // Figma: cards → section bottom
// Pinned: each card's [start, end] share of scroll progress; 0.82–1 holds the row.
const WINDOWS = [
  [0.0, 0.42],
  [0.2, 0.62],
  [0.4, 0.82],
];
const DESK_FROM = { rx: 58, y: 120, z: -180, scale: 0.82 };
const MOBILE_FROM = { rx: 32, y: 64, z: -80, scale: 0.82 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export function initPinCards() {
  const section = document.querySelector('[data-pin-section]');
  if (!section) return;
  const stage = section.querySelector('[data-pin-stage]');
  const fit = section.querySelector('[data-pin-fit]');
  const spacer = section.querySelector('[data-pin-spacer]');
  const tracks = [...section.querySelectorAll('[data-pin-track]')];
  const cards = tracks.map((t) => t.querySelector('[data-pin-card]'));
  if (!stage || !fit || !cards.length || cards.some((c) => !c)) return;

  const nav = document.querySelector('[data-nav]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const desk = window.matchMedia(DESK);
  const state = cards.map(() => ({ target: 0, current: 0 }));
  let mode = 'reduced';
  let raf = 0;
  let last = 0;
  let visible = false;
  let landed = false; // flow/mobile: arrived by link/hash, show cards in place until scrolled back above

  const navHeight = () => (nav ? nav.offsetHeight : 109); // fallback = --nav-h at xl (app.css)

  // Pinned only when the whole Figma section fits under the nav at real size.
  const layout = () => {
    const navH = navHeight();
    section.style.setProperty('--nav-h', `${navH}px`);
    if (reduced.matches) mode = 'reduced';
    else if (!desk.matches) mode = 'mobile';
    else {
      const need = PAD_TOP + fit.offsetHeight + PAD_BOTTOM;
      mode = window.innerHeight - navH >= need ? 'pinned' : 'flow';
    }
    section.classList.toggle('cs_is_pinned', mode === 'pinned');
  };

  const measure = () => {
    const vh = window.innerHeight;
    if (mode === 'pinned') {
      // 0 when the section top is 60% down the screen, 1 at the end of the spacer.
      const top = section.getBoundingClientRect().top;
      const begin = vh * 0.6;
      const span = begin - navHeight() + (spacer ? spacer.offsetHeight : 0);
      const p = clamp((begin - top) / Math.max(1, span), 0, 1);
      WINDOWS.forEach(([a, b], i) => (state[i].target = clamp((p - a) / (b - a), 0, 1)));
    } else if (landed) {
      if (section.getBoundingClientRect().top > vh) landed = false;
      else state.forEach((s) => (s.target = 1));
    } else if (mode === 'flow') {
      // Animate while card top moves from 95% to 45% of screen, staggered.
      const range = vh * 0.5;
      tracks.forEach((track, i) => {
        const top = track.getBoundingClientRect().top; // wrapper is never transformed
        const start = vh * 0.95 - i * range * 0.18;
        state[i].target = clamp((start - top) / range, 0, 1);
      });
    } else if (mode === 'mobile') {
      tracks.forEach((track, i) => {
        const top = track.getBoundingClientRect().top;
        const start = vh * 0.85;
        state[i].target = clamp((start - top) / Math.max(1, start - 80), 0, 1);
      });
    }
  };

  const apply = () => {
    const drop = mode === 'pinned' ? stage.clientHeight : DESK_FROM.y; // pinned: start below the stage
    cards.forEach((card, i) => {
      const k = mode === 'reduced' ? 0 : 1 - easeOut(state[i].current); // 1 = start pose, 0 = in place
      if (k < 0.0005) {
        card.style.transform = '';
        return;
      }
      if (mode === 'mobile') {
        const f = MOBILE_FROM;
        card.style.transform =
          `perspective(900px) translate3d(0, ${(f.y * k).toFixed(1)}px, ${(f.z * k).toFixed(1)}px) ` +
          `rotateX(${(f.rx * k).toFixed(2)}deg) scale(${(1 - (1 - f.scale) * k).toFixed(4)})`;
        return;
      }
      const ry = Number(card.dataset.ry || 0);
      card.style.transform =
        `perspective(900px) translate3d(0, ${(drop * k).toFixed(1)}px, ${(DESK_FROM.z * k).toFixed(1)}px) ` +
        `rotateX(${(DESK_FROM.rx * k).toFixed(2)}deg) rotateY(${(ry * k).toFixed(2)}deg) ` +
        `scale(${(1 - (1 - DESK_FROM.scale) * k).toFixed(4)})`;
    });
  };

  const tick = (now) => {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016;
    last = now;
    measure();
    const a = 1 - Math.exp(-dt / (SMOOTH / 3)); // ~95% caught up after SMOOTH seconds
    let moving = false;
    state.forEach((s) => {
      s.current += (s.target - s.current) * a;
      if (Math.abs(s.target - s.current) > 0.0005) moving = true;
      else s.current = s.target;
    });
    apply();
    raf = visible && moving ? requestAnimationFrame(tick) : 0;
    if (!raf) last = 0;
  };
  const kick = () => {
    if (!raf && visible && mode !== 'reduced') raf = requestAnimationFrame(tick);
  };

  const relayout = () => {
    layout();
    const animated = mode !== 'reduced';
    cards.forEach((c) => {
      c.style.transformOrigin = animated ? '50% 100%' : '';
      c.style.willChange = animated ? 'transform' : '';
    });
    measure();
    state.forEach((s) => (s.current = s.target));
    apply();
  };

  // Window scroll where every card has landed: progress 0.84, past the last window (0.82).
  const landedY = () => {
    const vh = window.innerHeight;
    const begin = vh * 0.6;
    const span = begin - navHeight() + (spacer ? spacer.offsetHeight : 0);
    return section.getBoundingClientRect().top + window.scrollY - begin + 0.84 * span;
  };
  const settle = () => {
    measure();
    state.forEach((s) => (s.current = s.target));
    apply();
  };

  const jump = (top, behavior) => {
    document.dispatchEvent(new Event('rxly:jump')); // nav.js keeps the header shown
    window.scrollTo({ top, behavior });
  };
  const keyboardFocus = (el) => {
    try {
      return el.matches(':focus-visible');
    } catch {
      return true; // no :focus-visible support
    }
  };

  // Keyboard focus on a card that hasn't risen yet: jump to the landed state so it's visible.
  // Mouse clicks also focus links; those must not move the page.
  section.addEventListener('focusin', (e) => {
    if (mode !== 'pinned' || !e.target.closest('[data-pin-track]') || state.every((s) => s.target >= 1)) return;
    if (!keyboardFocus(e.target)) return;
    requestAnimationFrame(() => {
      jump(landedY(), 'instant');
      settle();
    });
  });

  // "Pricing" links land with all cards up, not at the start of the rise.
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.(`a[href="#${section.id}"]`);
    if (!a || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (mode !== 'pinned') {
      landed = mode !== 'reduced'; // browser does the jump; cards settle in place
      kick();
      return;
    }
    e.preventDefault();
    jump(landedY(), reduced.matches ? 'auto' : 'smooth');
    const hash = `#${section.id}`;
    history[location.hash === hash ? 'replaceState' : 'pushState'](null, '', hash);
    // Like a normal anchor jump, the next Tab continues from the section.
    if (!section.hasAttribute('tabindex')) section.setAttribute('tabindex', '-1');
    section.focus({ preventScroll: true });
  });

  // Opened at a #hash: pinning (and fonts) change the page height after the browser's own jump,
  // so land again once layout settles, unless the visitor already took over.
  let userMoved = false;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) =>
    window.addEventListener(t, () => (userMoved = true), { once: true, passive: true }),
  );
  // Reload / back-forward: the browser restores the visitor's own position; don't yank it to the hash.
  const navType = performance.getEntriesByType?.('navigation')[0]?.type;
  if (navType === 'reload' || navType === 'back_forward') userMoved = true;
  const landOnHash = () => {
    if (userMoved || !location.hash) return;
    let id;
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      return; // malformed hash
    }
    const target = document.getElementById(id);
    if (!target) return;
    if (target === section && mode !== 'pinned') landed = mode !== 'reduced';
    if (target === section && mode === 'pinned') jump(landedY(), 'instant');
    else {
      document.dispatchEvent(new Event('rxly:jump'));
      target.scrollIntoView({ behavior: 'instant' }); // respects scroll-padding-top
    }
    settle();
  };
  window.addEventListener('hashchange', () => {
    if (location.hash !== `#${section.id}`) return;
    if (mode === 'pinned') jump(landedY(), 'instant');
    else if (mode !== 'reduced') {
      landed = true;
      kick();
    }
  });

  new IntersectionObserver(
    (entries) => {
      visible = entries.some((e) => e.isIntersecting);
      if (visible) kick();
    },
    { rootMargin: '200px 0px' },
  ).observe(section);

  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', relayout, { passive: true });
  desk.addEventListener('change', relayout);
  reduced.addEventListener('change', relayout);
  window.addEventListener('load', () => {
    relayout();
    landOnHash();
  });
  document.fonts?.ready.then(() => {
    relayout();
    landOnHash();
  });
  document.addEventListener('rxly:lang', () => requestAnimationFrame(relayout)); // Bangla heading height differs
  relayout();
  landOnHash();
}
