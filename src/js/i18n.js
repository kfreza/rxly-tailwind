// EN/Bangla switch; HTML English is the source, missing bn keys fall back.
const KEY = 'rxly-lang';
// Bangla loads on demand: English visitors never download it.
const dictionaries = {};
export const loadDictionary = (lang) =>
  lang !== 'bn' || dictionaries.bn
    ? Promise.resolve()
    : import('../i18n/bn.json').then((m) => (dictionaries.bn = m.default));
const labels = { en: 'English', bn: 'বাংলা' };
const originals = new Map();

function apply(lang, save = true) {
  const dict = dictionaries[lang] ?? {};
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    if (!originals.has(el)) originals.set(el, el.textContent);
    const value = lang === 'en' ? null : dict[el.dataset.i18n];
    el.textContent = value ?? originals.get(el);
  });

  // Format: data-i18n-attr="aria-label:key;alt:key2"
  document.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    el.dataset.i18nAttr.split(';').forEach((pair) => {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      const store = `i18nOrig_${attr.replace(/-/g, '_')}`;
      if (!(store in el.dataset)) el.dataset[store] = el.getAttribute(attr) ?? '';
      const value = lang === 'en' ? null : dict[key];
      el.setAttribute(attr, value ?? el.dataset[store]);
    });
  });

  // Shows the current language, per Figma; sr-only prefix keeps the accessible name.
  document.querySelectorAll('[data-lang-label]').forEach((el) => (el.textContent = labels[lang]));
  document.querySelectorAll('[data-lang-toggle]').forEach((el) =>
    // Tooltip in the page's current language (WCAG 3.1.2: no unmarked Bangla on an English page).
    el.setAttribute('title', lang === 'en' ? 'Switch to Bangla' : 'ইংরেজিতে দেখুন'),
  );

  originals.get(document) ?? originals.set(document, document.title);
  document.title = lang === 'bn' ? 'Rxly — বাংলাদেশের ক্লিনিক ও চেম্বারের সফটওয়্যার' : originals.get(document);

  if (save) {
    try {
      localStorage.setItem(KEY, lang);
    } catch {}
  }
  document.dispatchEvent(new CustomEvent('rxly:lang', { detail: { lang } }));
}

export function initI18n() {
  let lang = 'en';
  try {
    lang = localStorage.getItem(KEY) === 'bn' ? 'bn' : 'en';
  } catch {}
  let target = lang; // the latest choice; a slow download never overrides a newer click
  if (lang === 'bn' && !dictionaries.bn) {
    // Dictionary still loading (or failed): show honest English now, switch when it lands.
    target = 'en';
    apply('en', false);
    let clicked = false;
    document.addEventListener('click', (e) => e.target.closest?.('[data-lang-toggle]') && (clicked = true), true);
    loadDictionary('bn').then(
      () => {
        if (clicked) return;
        target = 'bn';
        apply('bn');
      },
      () => {},
    );
  } else apply(lang);

  // Cumulative rotation so the globe never snaps back.
  let turns = 0;
  const spin = (by) => {
    turns += by;
    document
      .querySelectorAll('[data-lang-toggle] svg')
      .forEach((svg) => (svg.style.rotate = `${turns * 180}deg`));
  };
  document.querySelectorAll('[data-lang-toggle]').forEach((btn) =>
    btn.addEventListener('click', () => {
      spin(1);
      target = target === 'bn' ? 'en' : 'bn';
      const next = target;
      loadDictionary(next).then(
        () => target === next && apply(next),
        () => {
          // Offline: stay in English and undo the half turn.
          if (target !== next) return;
          target = 'en';
          spin(-1);
        },
      );
    }),
  );
}
