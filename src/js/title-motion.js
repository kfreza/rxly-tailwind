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
    if (mode === 'masked') {
      const m = document.createElement('span');
      m.className = 'cs_tm_mask';
      m.appendChild(w);
      frag.appendChild(m);
    } else frag.appendChild(w);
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
      if (mode === 'masked') {
        const m = document.createElement('span');
        m.className = 'cs_tm_mask';
        child.replaceWith(m);
        m.appendChild(child);
        child.classList.add('cs_tm_w');
      }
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
  if (reduced) {
    titles.forEach((t) => t.classList.add('cs_tm_play'));
    return;
  }
  titles.forEach(prepare);

  // tm-done after all animations finish lets CSS drop layers so text renders crisp.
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

  // Uses top < line, not intersection, so titles skipped by fast flicks still play.
  let pending = titles.slice();
  const check = () => {
    const line = window.innerHeight * 0.88;
    pending = pending.filter((t) => {
      if (t.getBoundingClientRect().top < line) {
        play(t);
        return false;
      }
      return true;
    });
    if (!pending.length) {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    }
  };
  const onScroll = () => check();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  check();
}
