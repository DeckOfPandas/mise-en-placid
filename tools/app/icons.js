// Makes the home-screen PNGs from icons/icon.svg: node tools/app/icons.js
// Run it after changing the SVG, and commit the PNGs: the app has no build step.
// The SVG keeps Placido inside the middle 80%, so the 512 also serves as a maskable icon.
const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const svg = fs.readFileSync('icons/icon.svg', 'utf8');
  const browser = await chromium.launch();
  for (const size of [180, 192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({ path: `icons/icon-${size}.png` });
    await page.close();
  }
  await browser.close();
})();
