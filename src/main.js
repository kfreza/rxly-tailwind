import './styles/app.css';
import { initNav, keepRestoredSpot } from './js/nav.js';
import { initTabs } from './js/tabs.js';
import { initAccordion } from './js/accordion.js';
import { initPricing } from './js/pricing.js';
import { initI18n, loadDictionary } from './js/i18n.js';
import { initReveal } from './js/reveal.js';
import { initScatter } from './js/scatter.js';
import { initPinCards } from './js/pin-cards.js';
import { initTitleMotion } from './js/title-motion.js';
import { initDotGlobes } from './js/dot-globe.js';
import { initBdRing } from './js/bd-ring.js';
import { initHexWall } from './js/hex-wall.js';
import { initMotion } from './js/motion.js';

// Scripts started: re-assert cs_js (Safari 10.1 runs nomodule too) unless the failsafe already showed content.
if (!window.csFellBack) document.documentElement.classList.add('cs_js');
document.documentElement.classList.add('cs_ready');

// Each init runs on its own, so one failure can't stop the rest.
const run = (init) => {
  try {
    init();
  } catch (e) {
    console.error(e);
  }
};
run(keepRestoredSpot); // before the Bangla wait, so a late hash jump never shows
run(initMotion); // also before it: the pause button and paused stills work at once

// A returning Bangla visitor waits for the dictionary, so titles split the Bangla text.
// Never wait more than 4s: a stalled download must not leave the page un-started.
const timeout = new Promise((resolve) => setTimeout(resolve, 4000));
Promise.race([loadDictionary(document.documentElement.lang), timeout])
  .catch(() => {})
  .then(() => {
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
  });
