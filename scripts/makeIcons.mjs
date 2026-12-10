/**
 * Renders the icon set and iOS splash screen to PNG with Playwright's Chromium.
 * Run once when the design changes: node scripts/makeIcons.mjs
 */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // pre-installed globally, not a project dependency
import { writeFileSync } from 'node:fs';
import { markSvg } from './iconSvg.mjs';

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });

async function shoot(html, w, h, file) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0">${html}</body></html>`);
  await page.screenshot(file.endsWith('.jpg') ? { path: file, type: 'jpeg', quality: 88 } : { path: file });
  console.log('wrote', file);
}

const sizes = [180, 192, 512];
for (const s of sizes) await shoot(markSvg({ size: s }), s, s, `public/icons/icon-${s}.png`);
// Maskable: Android may crop to a circle, so shrink the mark into the safe zone.
await shoot(markSvg({ size: 512, scale: 0.78 }), 512, 512, 'public/icons/icon-maskable-512.png');
writeFileSync('public/icons/icon.svg', markSvg({ size: 512 }));

// iPhone 16 Pro Max splash: 440×956 points at 3× = 1320×2868 pixels.
const splash = `<div style="width:1320px;height:2868px;background:linear-gradient(135deg,#0B1A3A 0%,#123C69 45%,#00B386 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:72px;font-family:-apple-system,system-ui,sans-serif">
${markSvg({ size: 420, background: false })}
<div style="color:#F5F7FA;font-size:96px;font-weight:700;letter-spacing:-0.02em">Lincoln Ride</div></div>`;
await shoot(splash, 1320, 2868, 'public/icons/splash-1320x2868.jpg');
await browser.close();
