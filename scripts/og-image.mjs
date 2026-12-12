// Renders public/og-image.png from the hero; needs npm run preview on 4173.
import puppeteer from 'puppeteer-core';
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle0' });
await page.evaluate(() => {
  document.querySelectorAll('.cs_reveal').forEach((el) => el.classList.add('cs_is_in'));
  window.scrollTo(0, 70);
});
await new Promise((r) => setTimeout(r, 400));
await page.screenshot({ path: 'public/og-image.png' });
await browser.close();
console.log('public/og-image.png written');
