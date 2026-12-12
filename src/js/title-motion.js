// Section title entrances; animations live in styles/title-motion.css.
const SPLIT = { blur: 'words', wave: 'chars', flip: 'words', track: 'chars' };

const isHighlight = (el) => el.classList?.contains('cs_mark') || !!el.querySelector?.(':scope > img, :scope > svg');

function splitText(textNode, mode, counter) {
  const frag = document.createDocumentFragment();
  textNode.textContent.split(/(\s+)/).forEach((part) => {
    if (!part) return;
    if (/^\s+$/.test(part)) {
      frag.appendChild(document.createTextNode(part));
      return;
    }
    if (mode === 'chars') {
      const word = document.createElement('span');
      word.className = 'cs_tm_w';
      for (const ch of part) {
        const c = document.createElement('span');
        c.className = 'cs_tm_c';
        c.textContent = ch;
        c.style.setProperty('--i', counter.n++);
        word.appendChild(c);
      }
      frag.appendChild(word);
      return;
    }
    const w = document.createElement('span');
    w.className = 'cs_tm_w';
    w.textContent = part;
    w.style.setProperty('--i', counter.n++);
    frag.appendChild(w);
  });
  textNode.replaceWith(frag);
}

function split(node, mode, counter) {
  [...node.childNodes].forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      if (child.textContent.trim()) splitText(child, mode, counter);
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE || /^(br|img|svg)$/i.test(child.tagName)) return;
    if (isHighlight(child)) {
      child.classList.add('cs_tm_hl');
      child.style.setProperty('--i', counter.n++);
      return;
    }
    split(child, mode, counter);
  });
}

function prepare(title) {
  const anim = title.dataset.titleAnim;
  let mode = SPLIT[anim];
  if (mode === 'chars' && document.documentElement.lang === 'bn') mode = 'words'; // keeps Bangla conjuncts intact
  if (mode) split(title, mode, { n: 0 });
  if (anim === 'track') {
    // --o = index in line; CSS fakes wide letter-spacing with transforms, no reflow.
    title.querySelectorAll('.cs_tm_line').forEach((line) => {
      // No :has() here: it throws on older browsers and would stop every script after this one.
      [...line.querySelectorAll('.cs_tm_c, .cs_tm_w, .cs_tm_hl')]
        .filter((u) => u.classList.contains('cs_tm_c') || u.classList.contains('cs_tm_hl') || !u.querySelector('.cs_tm_c'))
        .forEach((u, i) => u.style.setProperty('--o', i));
    });
  }
  if (anim === 'lines') {
    const inner = document.createElement('span');
    inner.className = 'cs_tm_in';
    while (title.firstChild) inner.appendChild(title.firstChild);
    const mask = document.createElement('span');
    mask.className = 'cs_tm_mask';
    mask.appendChild(inner);
    title.appendChild(mask);
  }
}

// Rejoin text after the entrance to restore kerning; [data-i18n] spans stay untouched.
function unsplit(title) {
  title.querySelectorAll('.cs_tm_c').forEach((c) => c.replaceWith(document.createTextNode(c.textContent)));
  title.querySelectorAll('.cs_tm_w').forEach((w) => {
    if (w.classList.contains('cs_mark') || w.querySelector('svg, img')) {
      w.classList.remove('cs_tm_w');
      w.style.removeProperty('--i');
    } else w.replaceWith(document.createTextNode(w.textContent));
  });
  title.querySelectorAll('.cs_tm_mask, .cs_tm_in').forEach((m) => m.replaceWith(...m.childNodes));
  title.querySelectorAll('.cs_tm_hl').forEach((el) => el.classList.remove('cs_tm_hl'));
  title.querySelectorAll('[style]').forEach((el) => {
    el.style.removeProperty('--i');
    el.style.removeProperty('--o');
    if (!el.getAttribute('style')) el.removeAttribute('style');
  });
  title.normalize();
}

export function initTitleMotion() {
  const titles = [...document.querySelectorAll('[data-title-anim]')];
  if (!titles.length) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Screen readers get the plain text: split letters would be read one by one, and the
  // inline-block highlight adds a stray space (e.g. "every plan .").
  const label = () => titles.forEach((t) => t.setAttribute('aria-label', t.textContent.replace(/\s+/g, ' ').trim()));
  label();
  document.addEventListener('rxly:lang', label);

  // Without cs_js the titles are already visible: don't hide and replay them.
  if (reduced || !document.documentElement.classList.contains('cs_js')) {
    titles.forEach((t) => t.classList.add('cs_tm_play'));
    return;
  }
  // One bad title must not leave every title hidden.
  const failed = [];
  titles.forEach((t) => {
    try {
      prepare(t);
    } catch (e) {
      console.error(e);
      failed.push(t);
    }
  });
  failed.forEach((t) => t.classList.add('cs_tm_play', 'cs_tm_done'));

  // cs_tm_done after all animations finish lets CSS drop layers so text renders crisp.
  const finish = (t) => {
    if (t.classList.contains('cs_tm_done')) return;
    t.classList.add('cs_tm_done');
    unsplit(t);
  };
  const play = (t) => {
    t.classList.add('cs_tm_play');
    requestAnimationFrame(() => {
      const running = t.getAnimations({ subtree: true });
      Promise.all(running.map((a) => a.finished.catch(() => {}))).then(() => finish(t));
    });
    setTimeout(() => finish(t), 4000); // safety net
  };

  // Plays once the top crosses 88% of the viewport. Titles already above the fold
  // (skipped by a fast flick or a jump) also play. No per-scroll layout reads.
  const pending = new Set(titles);
  const start = (t) => {
    if (!pending.delete(t)) return;
    io.unobserve(t);
    play(t);
    if (!pending.size) {
      window.removeEventListener('scrollend', catchUp);
      window.removeEventListener('scroll', onScroll);
    }
  };
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => (e.isIntersecting || e.boundingClientRect.top < 0) && start(e.target)),
    { rootMargin: '0px 0px -12% 0px' },
  );
  titles.forEach((t) => io.observe(t));
  // A jump straight past a title never intersects it: check once scrolling stops.
  const catchUp = () => [...pending].forEach((t) => t.getBoundingClientRect().bottom < 0 && start(t));
  let idle = 0;
  const onScroll = () => {
    clearTimeout(idle);
    idle = setTimeout(catchUp, 150);
  };
  if ('onscrollend' in window) window.addEventListener('scrollend', catchUp);
  else window.addEventListener('scroll', onScroll, { passive: true });
}
