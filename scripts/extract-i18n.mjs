// Builds en.json from data-i18n strings; bn.json from official + manual translations.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const files = ['index.html', ...['src/sections', 'src/partials'].flatMap((d) =>
  existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.html')).map((f) => join(d, f)) : [])];

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const norm = (s) => decode(s).replace(/\s+/g, ' ').trim();

const en = {};
for (const f of files) {
  const html = readFileSync(f, 'utf8');
  for (const m of html.matchAll(/<([a-z0-9]+)[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)</gi)) {
    const [, , key, text] = m;
    const value = norm(text);
    if (en[key] && en[key] !== value) console.warn(`! key "${key}" has two different texts:\n   "${en[key]}"\n   "${value}"`);
    en[key] = value;
  }
  // Attributes: data-i18n-attr="aria-label:key;alt:key2" takes each value from the same tag.
  for (const [tag] of html.matchAll(/<[a-z0-9]+[^>]*\sdata-i18n-attr="[^"]+"[^>]*>/gi)) {
    for (const pair of tag.match(/data-i18n-attr="([^"]+)"/)[1].split(';')) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      const value = tag.match(new RegExp(`\\s${attr}="([^"]*)"`))?.[1];
      if (value === undefined) console.warn(`! ${f}: ${key} has no ${attr}`);
      else en[key] = norm(value);
    }
  }
}

// design/ is gitignored: without it, keep the committed Bangla so fresh clones still build.
const officialPath = 'design/i18n/bn-official.json';
const hasOfficial = existsSync(officialPath);
const official = hasOfficial ? JSON.parse(readFileSync(officialPath, 'utf8')) : {};
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {});
const previous = hasOfficial ? {} : readJson('src/i18n/bn.json');
const previousEn = hasOfficial ? {} : readJson('src/i18n/en.json'); // read before en.json is rewritten below
if (!hasOfficial) console.warn(`! ${officialPath} not found: reusing src/i18n/bn.json for non-manual keys`);
const manualPath = 'src/i18n/bn.manual.json';
const manual = existsSync(manualPath) ? JSON.parse(readFileSync(manualPath, 'utf8')) : {};

// Official dict is keyed by English; retry without trailing punctuation.
const lookup = (text) => official[text] ?? official[text.replace(/[.:]$/, '')] ?? null;

const bn = {};
const missing = [];
for (const [key, text] of Object.entries(en)) {
  // Reuse old Bangla only if its English source is unchanged; otherwise report it as missing.
  const v = manual[key] ?? lookup(text) ?? (previousEn[key] === text ? previous[key] : undefined);
  if (v !== null && v !== undefined) bn[key] = v;
  else missing.push(key);
}

const sort = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync('src/i18n/en.json', JSON.stringify(sort(en), null, 2) + '\n');
writeFileSync('src/i18n/bn.json', JSON.stringify(sort(bn), null, 2) + '\n');
console.log(`en: ${Object.keys(en).length} keys | bn: ${Object.keys(bn).length} (official ${Object.keys(bn).length - Object.keys(manual).filter((k) => k in en).length}, manual ${Object.keys(manual).filter((k) => k in en).length}) | missing: ${missing.length}`);
if (missing.length) console.log('MISSING:\n' + missing.map((k) => `  ${k}: ${en[k]}`).join('\n'));
