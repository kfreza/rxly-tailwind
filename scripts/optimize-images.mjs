// Build public/images/*.{avif,webp} from the masters in design/source-images.
// Usage: node scripts/optimize-images.mjs   (idempotent — sources are never modified)
//
// Every image ships in two formats. AVIF is the one browsers actually use; WebP is the
// fallback for older Safari/Android, served through <picture>. Measured on this set, AVIF q65
// is both smaller AND higher quality than WebP q80 everywhere — e.g. screens-panel-bg goes
// 435 KB @ 31.2 dB -> 273 KB @ 40.2 dB. That efficiency is what pays for 3x resolution.
//
// DISPLAY is the largest CSS width the image is ever shown at. Big images get 1x/2x/3x
// variants and a srcset, so a phone never downloads desktop pixels; small ones ship a single
// 3x file, because a srcset would cost more in markup than it saves in bytes. Every width is
// capped at the master's own width — several masters cannot reach 3x (see README note below).
import sharp from 'sharp';
import { readdirSync, statSync, unlinkSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'design/source-images';
const OUT = 'public/images';

// master filename: [largest CSS width shown, responsive?, explicit widths?]
// The third entry overrides the 1x/2x/3x ladder. It exists for CSS backgrounds, where
// image-set() can only key off device pixel ratio, not element size: a DPR-3 phone would
// otherwise pull a 3900px file for an element a few hundred px wide.
const DISPLAY = {
  'hero-bg-waves.png': [1920, true],
  'hero-desk.png': [1174, true],
  'screens-panel-bg.png': [1376, true],
  'screens-desk.png': [779, true],
  'screens-room.jpg': [779, true],
  'screens-pad.jpg': [779, true],
  'faq-dome.png': [603, true],
  'pricing-bg.png': [1920, true],
  'cta-bg.png': [1820, true],
  'feature-video.png': [538, true],
  'feature-glow-card-bg.png': [1300, true, [1300, 2600]],
  'screens-book.png': [200, false],
  'screens-status.png': [200, false],
  'screens-card-waves.png': [554, false],
  'feature-pad.png': [416, false],
  'feature-cash.png': [416, false],
  'feature-cash-bg.png': [464, false],
  'feature-video-bg.png': [586, false],
  'how-stethoscope.png': [293, false],
};

const AVIF = { quality: 65, effort: 4 };
const WEBP = { quality: 80, effort: 6, alphaQuality: 90 };

const base = (f) => f.replace(/\.(png|jpe?g)$/i, '');
const kb = (b) => (b / 1024).toFixed(0).padStart(6);

if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });

const expected = new Set();
const manifest = [];

for (const [file, [css, responsive, explicit]] of Object.entries(DISPLAY)) {
  const src = join(SRC, file);
  if (!existsSync(src)) {
    console.log(`SKIP (no master) ${file}`);
    continue;
  }
  const meta = await sharp(src).metadata();
  // EXIF orientation 5-8 means .rotate() swaps the axes, so measure the rotated master
  const srcW = meta.orientation >= 5 ? meta.height : meta.width;

  const wanted = explicit ?? (responsive ? [css, css * 2, css * 3] : [css * 3]);
  // Cap at the master, then drop steps that land within 15% of the one below: when 3x is
  // capped it often collapses onto 2x, and two near-identical files help nobody.
  const widths = [...new Set(wanted.map((w) => Math.min(w, srcW)))]
    .sort((a, b) => a - b)
    .filter((w, i, all) => i === 0 || w >= all[i - 1] * 1.15);

  const variants = [];
  for (const w of widths) {
    const stem = responsive ? `${base(file)}-${w}` : base(file);
    const pipe = () => sharp(src).rotate().resize({ width: w, withoutEnlargement: true });
    const avif = join(OUT, `${stem}.avif`);
    const webp = join(OUT, `${stem}.webp`);
    const info = await pipe().avif(AVIF).toFile(avif);
    await pipe().webp(WEBP).toFile(webp);
    expected.add(`${stem}.avif`).add(`${stem}.webp`);
    variants.push({ w, h: info.height, avif: statSync(avif).size, webp: statSync(webp).size });
  }

  const capped = css * 3 > srcW;
  const dpr = (widths.at(-1) / css).toFixed(1);
  manifest.push({ file, css, responsive, srcW, dpr, capped, variants });
  console.log(
    `${base(file).padEnd(24)} ${String(css).padStart(4)}css  ${dpr}x${capped ? '*' : ' '}  ` +
      variants.map((v) => `${v.w}px ${kb(v.avif)}/${kb(v.webp)}KB`).join('  '),
  );
}

// Drop files this run superseded (old single-size exports, earlier hand-made hero variants).
const keep = new RegExp(`^(${Object.keys(DISPLAY).map(base).join('|')})(-\\d+)?\\.(avif|webp|png|jpe?g)$`);
let removed = 0;
for (const f of readdirSync(OUT)) {
  if (keep.test(f) && !expected.has(f)) {
    unlinkSync(join(OUT, f));
    console.log(`removed stale  ${f}`);
    removed++;
  }
}

const total = manifest.reduce((t, m) => t + m.variants.at(-1).avif, 0);
console.log(`\n${manifest.length} images, ${expected.size} files written, ${removed} stale removed`);
console.log(`largest AVIF of each: ${(total / 1024).toFixed(0)} KB total`);
const short = manifest.filter((m) => m.capped);
if (short.length) {
  console.log(`\n* master too small for 3x — re-export from Figma to go sharper:`);
  for (const m of short) console.log(`    ${m.file.padEnd(24)} ${m.srcW}px master, ${m.dpr}x at ${m.css}css`);
}
