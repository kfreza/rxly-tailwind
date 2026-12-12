import './styles/app.css';
import { initNav } from './js/nav.js';
import { initTabs } from './js/tabs.js';
import { initAccordion } from './js/accordion.js';
import { initPricing } from './js/pricing.js';
import { initI18n } from './js/i18n.js';
import { initReveal } from './js/reveal.js';
import { initScatter } from './js/scatter.js';
import { initPinCards } from './js/pin-cards.js';
import { initTitleMotion } from './js/title-motion.js';
import { initDotGlobes } from './js/dot-globe.js';
import { initBdRing } from './js/bd-ring.js';
import { initHexWall } from './js/hex-wall.js';

document.documentElement.classList.add('cs_ready'); // head failsafe: scripts started

// Each init runs on its own, so one failure can't stop the rest.
const run = (init) => {
  try {
    init();
  } catch (e) {
    console.error(e);
  }
};
run(initI18n);
run(initTitleMotion); // after i18n, so Bangla titles split by word
run(initNav);
run(initTabs);
run(initAccordion);
run(initPricing);
run(initReveal);
run(initScatter);
run(initPinCards);
run(initDotGlobes);
run(initBdRing);
run(initHexWall);
