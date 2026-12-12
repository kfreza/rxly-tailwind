// Builds public/images AVIF + WebP variants from design/source-images masters.
import sharp from 'sharp';
import { readdirSync, statSync, unlinkSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'design/source-images';
const OUT = 'public/images';

// master: [max CSS width, responsive?, explicit widths for CSS image-set backgrounds?]
const DISPLAY = {
  'hero-bg-waves.png': [1920, true],
  'hero-desk.png': [1174, true],
  'screens-panel-bg.png': [1376, true, [1376, 2752]], // a 3x backdrop isn't worth 480 KB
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
  // EXIF orientation 5-8: .rotate() swaps axes, so measure rotated
  const srcW = meta.orientation >= 5 ? meta.height : meta.width;

  const wanted = explicit ?? (responsive ? [css, css * 2, css * 3] : [css * 3]);
  // Cap at master width; drop steps within 15% of the previous one.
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

// Delete outputs this run superseded.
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
