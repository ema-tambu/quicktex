// MathJax engine: LaTeX -> scalable SVG (+ MathML), fully in the browser.
import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { browserAdaptor } from 'mathjax-full/js/adaptors/browserAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import { AllPackages } from 'mathjax-full/js/input/tex/AllPackages.js';
import 'mathjax-full/js/input/tex/physics/PhysicsConfiguration.js';
import { SerializedMmlVisitor } from 'mathjax-full/js/core/MmlTree/SerializedMmlVisitor.js';
import { STATE } from 'mathjax-full/js/core/MathItem.js';

const adaptor = browserAdaptor();
RegisterHTMLHandler(adaptor);

// `html` is excluded on purpose: \href{javascript:...} in a shared link would be an XSS vector.
// `noerrors`/`noundefined` are excluded so we get real error messages.
const BASE_PACKAGES = AllPackages.filter((p) => !['noerrors', 'noundefined', 'html'].includes(p));

// Packages that are always on (or irrelevant to math rendering): \usepackage{...} for them is a no-op.
const BUILTIN_PACKAGES = new Set([
  'amsmath', 'amssymb', 'amsfonts', 'amsthm', 'mathtools', 'bm', 'cancel', 'mhchem', 'braket',
  'xcolor', 'color', 'upgreek', 'gensymb', 'textcomp', 'empheq', 'bussproofs', 'cases', 'colortbl',
  'extpfeil', 'amscd', 'mathrsfs', 'inputenc', 'fontenc', 'babel', 'geometry', 'hyperref', 'lmodern',
  'graphicx', 'esint', 'dsfont', 'bbm', 'siunitx', 'centernot', 'enclose', 'boldsymbol', 'unicode-math',
]);
const OPTIONAL_PACKAGES = new Set(['physics']);

// Small conveniences for commands people paste from real documents.
const EXTRA_MACROS = {
  bm: ['\\boldsymbol{#1}', 1],
  mathds: ['\\mathbb{#1}', 1],
  mathbbm: ['\\mathbb{#1}', 1],
  // minimal siunitx approximations
  SI: ['#2\\,\\mathrm{#3}', 3, ''],
  si: ['\\mathrm{#2}', 2, ''],
  num: ['#2', 2, ''],
  qty: ['#2\\,\\mathrm{#3}', 3, ''],
  unit: ['\\mathrm{#2}', 2, ''],
};

export const X_HEIGHT = 0.442; // MathJax TeX font x-height, in em
const BASE = 16; // px per em used while rendering (output is rescaled anyway)

/** Strip document scaffolding and math delimiters; collect \usepackage names. */
export function clean(src) {
  const pkgs = new Set();
  let s = String(src ?? '');
  s = s.replace(/\\documentclass\s*(\[[^\]]*\])?\s*\{[^}]*\}/g, '');
  s = s.replace(/\\usepackage\s*(\[[^\]]*\])?\s*\{([^}]*)\}/g, (_, _o, names) => {
    names.split(',').map((n) => n.trim()).filter(Boolean).forEach((n) => pkgs.add(n));
    return '';
  });
  s = s.replace(/\\(begin|end)\s*\{document\}/g, '');
  s = s.trim();
  const unwrap = [
    [/^\$\$([\s\S]*)\$\$$/, true],
    [/^\\\[([\s\S]*)\\\]$/, true],
    [/^\\\(([\s\S]*)\\\)$/, false],
    [/^\$([\s\S]*)\$$/, false],
  ];
  for (const [re] of unwrap) {
    const m = s.match(re);
    if (m && !/(^|[^\\])\$/.test(m[1])) { s = m[1].trim(); break; }
  }
  return { tex: s, pkgs };
}

function packagesFor(pkgSet) {
  const list = [...BASE_PACKAGES];
  const unknown = [];
  for (const p of pkgSet) {
    if (OPTIONAL_PACKAGES.has(p)) list.push(p);
    else if (!BUILTIN_PACKAGES.has(p)) unknown.push(p);
  }
  return { list, unknown };
}

function makeDoc(packages, tags, onError) {
  const tex = new TeX({
    packages,
    tags: tags ? 'ams' : 'none',
    macros: EXTRA_MACROS,
    formatError: (jax, err) => { onError(err); return jax.formatError(err); },
  });
  const svg = new SVG({ fontCache: 'none' });
  const doc = mathjax.document(document, { InputJax: tex, OutputJax: svg });
  return { tex, doc };
}

const exToEm = (v) => +(parseFloat(v) * X_HEIGHT).toFixed(4);

/** Convert MathJax's ex-based root <svg> into an em-based, viewBox-scalable one. */
function normalize(svgEl) {
  const w = svgEl.getAttribute('width') || '0ex';
  const h = svgEl.getAttribute('height') || '0ex';
  const style = svgEl.getAttribute('style') || '';
  const va = /vertical-align:\s*(-?[\d.]+)ex/.exec(style);
  const mw = /min-width:\s*(-?[\d.]+)ex/.exec(style);
  const hEm = exToEm(h);
  let wEm;
  const tagged = w === '100%';
  if (tagged) {
    // Equation numbers: MathJax lays these out at 100% width in px user units.
    wEm = +((mw ? exToEm(mw[1]) : 10) + 2.5).toFixed(4);
    svgEl.setAttribute('viewBox', `0 0 ${(wEm * BASE).toFixed(2)} ${(hEm * BASE).toFixed(2)}`);
  } else {
    wEm = exToEm(w);
  }
  svgEl.setAttribute('width', `${wEm}em`);
  svgEl.setAttribute('height', `${hEm}em`);
  svgEl.setAttribute('overflow', 'visible');
  svgEl.removeAttribute('style');
  const vaEm = va ? exToEm(va[1]) : 0;
  if (vaEm) svgEl.style.verticalAlign = `${vaEm}em`;
  return { wEm, hEm, vaEm, tagged };
}

/**
 * Render LaTeX to an SVG element.
 * @returns {{ok:boolean, svg?:SVGElement, wEm?:number, hEm?:number, error?:object, preambleError?:object, unknownPackages:string[], ms:number}}
 */
export function render(src, { display = true, preamble = '', tags = true } = {}) {
  const t0 = performance.now();
  const pre = clean(preamble);
  const body = clean(src);
  const { list, unknown } = packagesFor(new Set([...pre.pkgs, ...body.pkgs]));
  let error = null;
  const { tex, doc } = makeDoc(list, tags, (e) => { if (!error) error = e; });
  const opts = { display, em: BASE, ex: BASE * X_HEIGHT, containerWidth: 80 * BASE };
  let preambleError = null;
  try {
    if (pre.tex.trim()) {
      doc.convert(pre.tex, opts); // defines macros inside this (fresh) TeX instance
      if (error) { preambleError = describe(error); error = null; }
    }
    tex.reset();
    if (!body.tex) return { ok: false, empty: true, unknownPackages: unknown, ms: performance.now() - t0 };
    const node = doc.convert(body.tex, opts);
    if (error || preambleError) {
      return { ok: false, error: error ? describe(error) : null, preambleError, unknownPackages: unknown, ms: performance.now() - t0 };
    }
    const svgEl = node.querySelector('svg');
    const dims = normalize(svgEl);
    svgEl.setAttribute('aria-label', body.tex);
    return { ok: true, svg: svgEl, ...dims, tex: body.tex, unknownPackages: unknown, ms: performance.now() - t0 };
  } catch (e) {
    return { ok: false, error: { id: 'Internal', message: String(e?.message || e) }, preambleError, unknownPackages: unknown, ms: performance.now() - t0 };
  }
}

/** MathML string (paste into Word / OneNote to get a native equation). */
export function toMathML(src, { display = true, preamble = '', tags = false } = {}) {
  const pre = clean(preamble);
  const body = clean(src);
  const { list } = packagesFor(new Set([...pre.pkgs, ...body.pkgs]));
  let error = null;
  const { tex, doc } = makeDoc(list, tags, (e) => { error = error || e; });
  if (pre.tex.trim()) doc.convert(pre.tex, { display, end: STATE.CONVERT });
  tex.reset();
  const mml = doc.convert(body.tex, { display, end: STATE.CONVERT });
  if (error) return null;
  return new SerializedMmlVisitor().visitTree(mml).replace(/ data-mjx-[a-z-]+="[^"]*"/g, '');
}

// ---------- small, cached renders for palette buttons & completion previews ----------
let glyphDoc = null;
let glyphFailed = false;
const glyphCache = new Map();
export function renderGlyph(src) {
  if (glyphCache.has(src)) return glyphCache.get(src);
  if (!glyphDoc) glyphDoc = makeDoc(BASE_PACKAGES, false, () => { glyphFailed = true; });
  glyphFailed = false;
  let out = null;
  try {
    const node = glyphDoc.doc.convert(src, { display: false, em: BASE, ex: BASE * X_HEIGHT });
    if (!glyphFailed) {
      const svgEl = node.querySelector('svg');
      const dims = normalize(svgEl);
      svgEl.style.verticalAlign = '';
      svgEl.setAttribute('aria-hidden', 'true');
      out = { svg: svgEl, ...dims };
    }
  } catch { out = null; }
  glyphCache.set(src, out);
  return out;
}

// ---------- command knowledge (autocomplete + "did you mean") ----------
let known = null;
export function knownCommands() {
  if (known) return known;
  const collect = (pkgs) => {
    const tex = new TeX({ packages: pkgs });
    const h = tex.parseOptions.handlers;
    const macros = new Set();
    const envs = new Set();
    for (const kind of ['macro', 'delimiter', 'character', 'environment']) {
      for (const { item } of h.get(kind)._configuration) {
        if (!item.map) continue;
        for (const k of item.map.keys()) {
          if (kind === 'environment') envs.add(k);
          else if (/^\\?[A-Za-z]+$/.test(k)) macros.add(k.replace(/^\\/, ''));
        }
      }
    }
    return { macros, envs };
  };
  const base = collect(BASE_PACKAGES);
  const withPhysics = collect([...BASE_PACKAGES, 'physics']);
  Object.keys(EXTRA_MACROS).forEach((m) => base.macros.add(m));
  const physics = new Set([...withPhysics.macros].filter((m) => !base.macros.has(m)));
  known = { macros: base.macros, envs: base.envs, physics };
  return known;
}

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    let rowMin = prev[0];
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
      rowMin = Math.min(rowMin, prev[j]);
    }
    if (rowMin > max) return max + 1;
  }
  return prev[b.length];
}

function closest(word, pool, preferred) {
  const max = word.length <= 3 ? 1 : 2;
  let best = null;
  let bestD = max + 1;
  for (const cand of pool) {
    const d = lev(word, cand, max);
    if (d < bestD || (d === bestD && preferred?.has(cand) && !preferred?.has(best))) { best = cand; bestD = d; }
  }
  return bestD <= max ? best : null;
}

let preferredSet = null;
export function setPreferred(names) { preferredSet = new Set(names); }

const TIKZ = /^(draw|node|tikz|path|fill|filldraw|coordinate|foreach|tikzset|usetikzlibrary)$/;

/** Turn a MathJax TexError into {id, message, name?, hint?, fix?, action?}. */
function describe(err) {
  const out = { id: err.id || 'Error', message: err.message || String(err) };
  if (out.id === 'UndefinedControlSequence') {
    const m = /\\([A-Za-z]+|.)/.exec(out.message);
    if (m) {
      const bare = m[1];
      out.name = '\\' + bare;
      const k = knownCommands();
      if (k.physics.has(bare)) {
        out.hint = `${out.name} comes from the physics package.`;
        out.action = 'physics';
      } else if (TIKZ.test(bare)) {
        out.hint = 'TikZ needs a full LaTeX engine; this renderer covers math only.';
      } else {
        const best = closest(bare, k.macros, preferredSet);
        if (best) { out.fix = '\\' + best; out.hint = `Did you mean ${out.fix}?`; }
      }
    }
  } else if (out.id === 'UnknownEnv') {
    const m = /'([^']+)'/.exec(out.message);
    if (m) {
      const best = closest(m[1], knownCommands().envs);
      out.name = m[1];
      if (best) { out.fixEnv = best; out.hint = `Did you mean ${best}?`; }
    }
  }
  return out;
}
