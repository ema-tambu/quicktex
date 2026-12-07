// Generates app icons + social preview image. Run: node scripts/make-assets.mjs
// Requires Google Chrome (used headless to rasterise SVG/HTML).
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { liteAdaptor } from 'mathjax-full/js/adaptors/liteAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';
import { writeFileSync, mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'public');
const tmp = mkdtempSync(join(tmpdir(), 'qt-assets-'));
const chrome = ['google-chrome', 'google-chrome-stable', 'chromium'].find((c) => { try { execFileSync('which', [c]); return true; } catch { return false; } });

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const doc = mathjax.document('', { InputJax: new TeX({ packages: AllPackages.filter((p) => p !== 'noundefined') }), OutputJax: new SVG({ fontCache: 'none' }) });
function tex(src, display = true) {
  const svg = adaptor.firstChild(doc.convert(src, { display }));
  const vb = adaptor.getAttribute(svg, 'viewBox').split(' ').map(Number);
  const inner = adaptor.innerHTML(svg);
  return { vb, inner };
}

// ---- icon: white integral on a violet gradient
const g = tex('\\displaystyle\\int');
function iconSVG(size, { rounded = true, safe = 0.62 } = {}) {
  const [x, y, w, h] = g.vb;
  const gh = size * safe;
  const gw = (gh * w) / h;
  const gx = (size - gw) / 2 + size * 0.015;
  const gy = (size - gh) / 2;
  const rx = rounded ? size * 0.225 : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6a5af9"/><stop offset="1" stop-color="#a06bf6"/></linearGradient>
  <radialGradient id="hl" cx="0.3" cy="0.15" r="0.9"><stop offset="0" stop-color="#fff" stop-opacity="0.28"/><stop offset="0.6" stop-color="#fff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${size}" height="${size}" rx="${rx}" fill="url(#bg)"/>
<rect width="${size}" height="${size}" rx="${rx}" fill="url(#hl)"/>
<svg x="${gx}" y="${gy}" width="${gw}" height="${gh}" viewBox="${x} ${y} ${w} ${h}" color="#fff" overflow="visible">${g.inner.replace(/stroke-width="0"/g, `stroke-width="${size <= 64 ? 70 : 46}"`)}</svg>
</svg>`;
}

writeFileSync(join(out, 'icons', 'favicon.svg'), iconSVG(64, { safe: 0.7 }));

function shot(file, w, h, dest) {
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--default-background-color=00000000',
    `--window-size=${w},${h}`, `--screenshot=${dest}`, pathToFileURL(file).href], { stdio: 'ignore' });
}
function pngFromSVG(svg, size, dest) {
  const f = join(tmp, `i${size}.html`);
  writeFileSync(f, `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`);
  shot(f, size, size, dest);
}
pngFromSVG(iconSVG(192), 192, join(out, 'icons', 'icon-192.png'));
pngFromSVG(iconSVG(512), 512, join(out, 'icons', 'icon-512.png'));
pngFromSVG(iconSVG(512, { rounded: false, safe: 0.5 }), 512, join(out, 'icons', 'maskable-512.png'));
pngFromSVG(iconSVG(180, { rounded: false }), 180, join(out, 'icons', 'apple-touch-icon.png'));

// ---- social preview (1200x630)
const fontDir = join(root, 'node_modules', '@fontsource', 'instrument-serif', 'files');
const serif = pathToFileURL(join(fontDir, 'instrument-serif-latin-400-normal.woff2')).href;
const serifI = pathToFileURL(join(fontDir, 'instrument-serif-latin-400-italic.woff2')).href;
const eq = tex('\\int_{-\\infty}^{\\infty} e^{-x^{2}}\\,\\mathrm{d}x = \\sqrt{\\pi}');
const [ex, ey, ew, eh] = eq.vb;
const eqH = 150;
const eqW = (eqH * ew) / eh;
const og = `<!doctype html><html><head><style>
@font-face{font-family:IS;src:url(${serif})}
@font-face{font-family:IS;font-style:italic;src:url(${serifI})}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{background:radial-gradient(900px 420px at 50% -120px, rgba(106,90,249,.22), transparent 70%), #f6f5f1;font-family:IS,serif;color:#17171c;position:relative}
.dots{position:absolute;inset:0;background-image:radial-gradient(circle, rgba(23,23,28,.13) 1.3px, transparent 1.8px);background-size:26px 26px;-webkit-mask-image:radial-gradient(ellipse 60% 60% at 50% 56%, #000 20%, transparent 80%)}
.brand{position:absolute;top:54px;left:64px;display:flex;align-items:center;gap:18px;font-size:54px;line-height:1}
.brand em{font-style:italic}.brand .e{position:relative;top:.22em;margin:0 -.11em 0 -.15em}
.eq{position:absolute;left:50%;top:56%;transform:translate(-50%,-50%);color:#17171c}
.tag{position:absolute;bottom:54px;left:64px;font-size:34px;font-style:italic;color:#55555f}
</style></head><body><div class="dots"></div>
<div class="brand">${iconSVG(64)}<span><em>Quick</em>T<span class="e">E</span>X</span></div>
<svg class="eq" width="${eqW}" height="${eqH}" viewBox="${ex} ${ey} ${ew} ${eh}" overflow="visible">${eq.inner}</svg>
<div class="tag">LaTeX equations, instantly — PNG · SVG · MathML</div>
</body></html>`;
const ogFile = join(tmp, 'og.html');
writeFileSync(ogFile, og);
shot(ogFile, 1200, 630, join(out, 'og.png'));
console.log('assets written to', out);
