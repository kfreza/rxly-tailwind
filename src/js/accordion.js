// FAQ accordion: one open at a time; reserves longest answer's height.
export function initAccordion() {
  document.querySelectorAll('[data-accordion]').forEach((root) => {
    root.setAttribute('data-acc-ready', ''); // CSS collapses closed answers even without cs_js
    const buttons = [...root.querySelectorAll('[data-acc-item] > h3 > button, [data-acc-item] > button')];

    const set = (btn, open) => {
      btn.setAttribute('aria-expanded', String(open));
      btn.closest('[data-acc-item]').toggleAttribute('data-open', open);
      const panel = root.querySelector(`#${btn.getAttribute('aria-controls')}`);
      if (panel) {
        panel.hidden = false; // components.css .cs_faq_a animates height via grid rows
        panel.inert = !open;
        panel.setAttribute('aria-hidden', String(!open));
      }
    };

    // Keeps the block one height so sections below never jump.
    const inners = [...root.querySelectorAll('[data-acc-panel] > *, .cs_faq_a > *')];
    const reserve = () => {
      const open = root.querySelector('[data-acc-item][data-open] .cs_faq_a > *, [data-acc-item][data-open] [data-acc-panel] > *');
      if (!open || !inners.length) return; // needs exactly one open answer to measure
      root.style.minHeight = '';
      const longest = Math.max(...inners.map((el) => el.scrollHeight));
      root.style.minHeight = `${Math.ceil(root.getBoundingClientRect().height - open.scrollHeight + longest)}px`;
    };

    buttons.forEach((btn) => {
      set(btn, btn.getAttribute('aria-expanded') === 'true');
      btn.addEventListener('click', () => {
        const willOpen = btn.getAttribute('aria-expanded') !== 'true';
        buttons.forEach((b) => set(b, false));
        set(btn, willOpen);
      });
    });

    reserve();
    // Delay lets the open/close animation finish before measuring
    let t;
    const later = () => {
      clearTimeout(t);
      t = setTimeout(reserve, 450);
    };
    window.addEventListener('resize', later, { passive: true });
    document.addEventListener('rxly:lang', later);
    document.fonts?.ready.then(reserve);
  });
}
