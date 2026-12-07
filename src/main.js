import '@fontsource-variable/geist';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './style.css';

import { render, toMathML, renderGlyph, setPreferred, clean } from './tex.js';
import { createEditor, insertTemplate, markErrors, setDoc, setEditorMode } from './editor.js';
import { PALETTE, EXAMPLES, TEXT_DEFAULT, curatedNames } from './commands.js';
import { renderProse, inMathAt, buildProseSVG, PROSE_CSS } from './prose.js';
import { buildSVG, svgToPNG, copyPNG, copyText, download, filename, readMeta } from './export.js';
import { hydrateIcons, icon } from './icons.js';

// ---------------------------------------------------------------- utils
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('qt:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('qt:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const coarse = matchMedia('(pointer: coarse)').matches;
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
};

const DEFAULT_EXPORT = { size: 24, scale: 2, padding: 12, color: '#000000', bg: 'transparent' };
const MODES = ['text', 'display', 'inline'];
const modeOf = (x) => (MODES.includes(x?.mode) ? x.mode : x?.display === false ? 'inline' : 'display');
const storedMode = store.get('mode', null);
const S = {
  mode: MODES.includes(storedMode) ? storedMode : 'text', // Text with $…$ math is the default
  get display() { return S.mode === 'display'; },
  preamble: store.get('preamble', ''),
  tags: store.get('tags', true),
  exp: { ...DEFAULT_EXPORT, ...store.get('export', {}) },
  zoom: 'fit',
  paletteTab: store.get('paletteTab', 'struct'),
};

const app = $('#app');
const stage = $('#stage');
const stageMath = $('#stage-math');
const notice = $('#notice');
const timing = $('#timing');

hydrateIcons();
document.head.append(Object.assign(document.createElement('style'), { textContent: PROSE_CSS }));
setPreferred(curatedNames());
$$('.kbd').forEach((k) => { if (k.textContent === '⌘↵') k.textContent = isMac ? '⌘↵' : 'Ctrl ↵'; });

// ---------------------------------------------------------------- toast
const toastEl = $('#toast');
let toastTimer;
function toast(msg, kind = 'ok') {
  toastEl.className = 'toast show ' + kind;
  toastEl.innerHTML = icon(kind === 'error' ? 'alert' : kind === 'info' ? 'info' : 'check', 16);
  toastEl.append(el('span', {}, msg));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), kind === 'error' ? 3800 : 2200);
}

// ---------------------------------------------------------------- initial content
function readHash() {
  if (location.hash.length < 2) return null;
  const p = new URLSearchParams(location.hash.slice(1));
  const tex = p.get('tex');
  if (tex == null) return null;
  const mode = p.get('mode');
  return { tex, mode: MODES.includes(mode) ? mode : 'display', preamble: p.get('pre') || '' };
}

function withForeignPreamble(tex, pre) {
  // A shared equation may rely on the sender's macros: keep it self-contained by inlining them.
  if (!pre || pre.trim() === S.preamble.trim()) return tex;
  return `${pre.trim()}\n${tex}`;
}

const fromHash = readHash();
let initial = store.get('draft', null);
if (storedMode == null && initial != null) {
  // First visit since Text mode became the default: keep an old single-equation draft rendered.
  const old = EXAMPLES.find((x) => x.title === 'Navier–Stokes');
  if (old && initial.trim() === old.tex) initial = null;
  else if (initial.trim() && !/\$|\\\(|\\\[/.test(initial)) initial = `$$\n${initial.trim()}\n$$`;
}
if (fromHash) {
  initial = withForeignPreamble(fromHash.tex, fromHash.preamble);
  S.mode = fromHash.mode;
}
if (initial == null) initial = S.mode === 'text' ? TEXT_DEFAULT : EXAMPLES.find((x) => x.mode !== 'text').tex;

// ---------------------------------------------------------------- editor
let hashStale = !!fromHash;
const view = createEditor($('#editor'), {
  doc: initial,
  mode: S.mode,
  onChange(text) {
    scheduleRender();
    followCursor = true;
    store.set('draft', text);
    noteEdit();
    if (hashStale) { history.replaceState(null, '', location.pathname + location.search); hashStale = false; }
  },
  keys: [],
});

// ---------------------------------------------------------------- rendering
let current = null; // last successful render {res?, src, mode}
let rafPending = false;
let errTimer = null;
let curFs = 32;

function scheduleRender() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(doRender);
}

function doRender() {
  rafPending = false;
  const src = view.state.doc.toString();
  if (S.mode === 'text') { renderText(src); return; }
  stageMath.classList.remove('prose');
  const res = render(src, { display: S.display, preamble: S.preamble, tags: S.tags });
  timing.textContent = res.ms < 10 ? `${res.ms.toFixed(1)} ms` : `${Math.round(res.ms)} ms`;
  clearTimeout(errTimer);
  if (res.empty) {
    current = null;
    stageMath.replaceChildren();
    app.classList.add('is-empty');
    stage.classList.remove('stale');
    showNotice(null);
    markErrors(view, null);
    setActionsEnabled(false);
    return;
  }
  app.classList.remove('is-empty');
  if (res.ok) {
    current = { res, src, mode: S.mode };
    stageMath.replaceChildren(res.svg);
    stage.classList.remove('stale');
    markErrors(view, null);
    showNotice(null, res.unknownPackages);
    fit();
    setActionsEnabled(true);
    if (dlgExport.open) updateExportPreview();
  } else {
    setActionsEnabled(false);
    const err = res.preambleError ? { ...res.preambleError, inPreamble: true } : res.error;
    // Give the user a moment: half-typed input shouldn't flash red on every keystroke.
    const show = () => {
      stage.classList.add('stale');
      showNotice(err);
      markErrors(view, err?.inPreamble ? null : err?.name);
      if (!current) stageMath.replaceChildren();
    };
    if (!current) show(); else errTimer = setTimeout(show, 550);
  }
}

let followCursor = false;
function renderText(src) {
  clearTimeout(errTimer);
  stageMath.classList.add('prose');
  stage.classList.remove('stale');
  if (!src.trim()) {
    current = null;
    stageMath.replaceChildren();
    app.classList.add('is-empty');
    showNotice(null);
    markErrors(view, null);
    setActionsEnabled(false);
    timing.textContent = '';
    return;
  }
  app.classList.remove('is-empty');
  const out = renderProse(stageMath, src, { preamble: S.preamble });
  timing.textContent = `${out.count} formula${out.count === 1 ? '' : 's'} · ${out.ms < 10 ? out.ms.toFixed(1) : Math.round(out.ms)} ms`;
  current = { src, mode: 'text', errors: out.errors.length };
  setActionsEnabled(true);
  fit();
  if (followCursor) {
    followCursor = false;
    // keep the part being edited in view (proportional to the cursor position)
    const max = stage.scrollHeight - stage.clientHeight;
    if (max > 0) stage.scrollTop = max * (view.state.selection.main.head / Math.max(1, view.state.doc.length));
  }
  if (dlgExport.open) updateExportPreview();
  const err = out.errors[0];
  if (!err) { showNotice(null); markErrors(view, null); return; }
  errTimer = setTimeout(() => {
    showNotice(err, [], out.errors.length);
    markErrors(view, err.inPreamble ? null : err.name);
  }, 550);
}

function showNotice(err, unknown = [], nErr = 1) {
  if (!err && !unknown.length) { notice.hidden = true; return; }
  notice.hidden = false;
  notice.className = 'pill ' + (err ? 'pill-error' : 'pill-info');
  notice.replaceChildren();
  notice.insertAdjacentHTML('afterbegin', icon(err ? 'alert' : 'info', 15));
  if (!err) {
    notice.append(el('span', {}, `Ignored unsupported package${unknown.length > 1 ? 's' : ''}: `, el('code', {}, unknown.join(', '))));
    return;
  }
  const msg = el('span', { class: 'msg' });
  if (err.inPreamble) msg.append(el('b', {}, 'Preamble: '));
  msg.append(err.message);
  if (nErr > 1) msg.append(el('span', { class: 'hint' }, ` (+${nErr - 1} more)`));
  notice.append(msg);
  if (err.hint) notice.append(el('span', { class: 'hint' }, err.hint));
  if (err.fix && err.name) {
    notice.append(el('button', { class: 'pill-btn', onclick: () => replaceAll(err.name, err.fix) }, `Use ${err.fix}`));
  } else if (err.fixEnv && err.name) {
    notice.append(el('button', { class: 'pill-btn', onclick: () => replaceEnv(err.name, err.fixEnv) }, `Use ${err.fixEnv}`));
  } else if (err.action === 'physics') {
    notice.append(el('button', { class: 'pill-btn', onclick: enablePhysics }, 'Enable physics'));
  } else if (err.inPreamble) {
    notice.append(el('button', { class: 'pill-btn', onclick: openPreamble }, 'Open preamble'));
  }
}

function replaceAll(name, fix) {
  const text = view.state.doc.toString();
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(esc + '(?![A-Za-z])', 'g');
  const changes = [];
  let m;
  while ((m = re.exec(text))) changes.push({ from: m.index, to: m.index + name.length, insert: fix });
  view.dispatch({ changes });
  view.focus();
}

function replaceEnv(name, fix) {
  const text = view.state.doc.toString();
  const re = new RegExp(`(\\\\(?:begin|end)\\s*\\{)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\}`, 'g');
  const changes = [];
  let m;
  while ((m = re.exec(text))) changes.push({ from: m.index + m[1].length, to: m.index + m[0].length - 1, insert: fix });
  view.dispatch({ changes });
  view.focus();
}

function enablePhysics() {
  setPreamble(`\\usepackage{physics}\n${S.preamble}`.trim() + '\n');
  toast('physics package enabled in the preamble');
}

// ---------------------------------------------------------------- stage fit & zoom
const zoomLabel = $('#zoom-fit');
const textBase = () => (innerWidth <= 720 ? 16 : 17);
function fit() {
  if (!current) return;
  if (S.mode === 'text') {
    const fs = S.zoom === 'fit' ? textBase() : S.zoom;
    curFs = fs;
    stageMath.style.fontSize = `${fs}px`;
    stage.classList.remove('zoomed');
    zoomLabel.textContent = S.zoom === 'fit' ? '100%' : `${Math.round((fs / textBase()) * 100)}%`;
    return;
  }
  const { wEm, hEm } = current.res;
  const r = stage.getBoundingClientRect();
  const pad = getComputedStyle(stageMath);
  const availW = Math.max(40, r.width - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight));
  const availH = Math.max(24, r.height - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom));
  const maxFs = innerWidth <= 720 ? 30 : 46;
  const fs = S.zoom === 'fit'
    ? Math.max(7, Math.min(maxFs, availW / Math.max(wEm, 0.1), availH / Math.max(hEm, 0.1)))
    : S.zoom;
  curFs = fs;
  stageMath.style.fontSize = `${fs.toFixed(2)}px`;
  stage.classList.toggle('zoomed', S.zoom !== 'fit');
  zoomLabel.textContent = S.zoom === 'fit' ? 'Fit' : `${Math.round((fs / 24) * 100)}%`;
}
function setZoom(z) { S.zoom = z; fit(); }
$('#zoom-in').addEventListener('click', () => setZoom(Math.min(240, curFs * 1.25)));
$('#zoom-out').addEventListener('click', () => setZoom(Math.max(6, curFs / 1.25)));
zoomLabel.addEventListener('click', () => setZoom('fit'));
stage.addEventListener('dblclick', () => { if (S.mode !== 'text') setZoom(S.zoom === 'fit' ? Math.min(240, curFs * 2) : 'fit'); });
stage.addEventListener('wheel', (e) => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  setZoom(Math.min(240, Math.max(6, curFs * Math.exp(-e.deltaY * 0.01))));
}, { passive: false });
new ResizeObserver(() => fit()).observe(stage);

// text / display / inline
const modeBtns = $$('.stage-bar .seg button');
function setMode(mode, rerender = true) {
  const changed = mode !== S.mode;
  S.mode = mode;
  store.set('mode', mode);
  const text = mode === 'text';
  modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  stage.classList.toggle('text', text);
  app.classList.toggle('mode-text', text);
  $$('#actions [data-for]').forEach((b) => { b.hidden = (b.dataset.for === 'text') !== text; });
  $('#act-copy').classList.toggle('primary', !text);
  $('#act-copy .kbd').hidden = text;
  $('#empty-title').textContent = text ? 'Your text appears here' : 'Your equation appears here';
  $('#empty-sub-text').innerHTML = text
    ? 'Write below and put math in <code>$…$</code> or <code>$$…$$</code> — or'
    : 'Type LaTeX below, or';
  $('#field-size').hidden = text;
  if (changed) { setEditorMode(view, mode); S.zoom = 'fit'; stage.scrollTop = 0; }
  syncExportUI();
  if (rerender) doRender();
}
modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

// ---------------------------------------------------------------- export actions
const actionBtns = $$('#actions .btn:not(#act-settings)');
function setActionsEnabled(on) { actionBtns.forEach((b) => { b.disabled = !on; }); }

function meta() {
  const m = { v: 2, tex: current.src, mode: current.mode, display: current.mode === 'display' };
  if (S.preamble.trim()) m.preamble = S.preamble;
  return m;
}
async function exportSVG(withMeta) {
  const e = S.exp;
  const opts = { padding: e.padding, color: e.color, bg: e.bg, meta: withMeta ? meta() : null };
  if (current.mode === 'text') return buildProseSVG(stageMath, { ...opts, fontSize: 17, width: 680 });
  return buildSVG(current.res, { ...opts, fontSize: e.size });
}
async function pngBlob(withMeta = true) {
  const s = await exportSVG(false);
  try {
    return await svgToPNG(s.svg, s.width, s.height, S.exp.scale, { meta: withMeta ? meta() : null });
  } catch (err) {
    if (current.mode === 'text') throw new Error('This browser can’t turn text into an image (Safari) — try Chrome/Firefox, or the SVG button');
    throw err;
  }
}
function guard(fn) {
  return async (...a) => {
    if (!current || app.classList.contains('is-empty')) { toast('Nothing to export yet', 'info'); return; }
    if (S.mode !== 'text' && stage.classList.contains('stale')) { toast('Fix the error first', 'error'); return; }
    try { await fn(...a); commitHistory(); } catch (e) { console.error(e); toast(e?.message || 'Something went wrong', 'error'); }
  };
}

const actCopy = guard(async () => {
  try {
    await copyPNG(pngBlob(false));
    toast('Image copied — paste it anywhere');
  } catch (e) {
    if (/Safari/.test(e.message)) throw e;
    if (e.message === 'unsupported') {
      download(await pngBlob(), filename('png'));
      toast('This browser can’t copy images — downloaded instead', 'info');
    } else throw new Error('Couldn’t access the clipboard — try the PNG button');
  }
});
const actPNG = guard(async () => { download(await pngBlob(), filename('png')); toast('PNG downloaded'); });
const actSVG = guard(async () => {
  download(new Blob([(await exportSVG(true)).svg], { type: 'image/svg+xml' }), filename('svg'));
  toast('SVG downloaded');
});
const actSVGCode = guard(async () => { await copyText((await exportSVG(false)).svg); toast('SVG markup copied'); });
const actCopyText = guard(async () => {
  await copyText(current.src);
  toast(current.errors ? 'Text copied (some formulas have errors)' : 'Text copied — paste it into your chat');
});
const actMathML = guard(async () => {
  const m = toMathML(current.src, { display: current.mode === 'display', preamble: S.preamble });
  if (!m) throw new Error('Couldn’t convert to MathML');
  await copyText(m);
  toast('MathML copied — paste into Word for a native equation');
});
const actLink = guard(async () => {
  const p = new URLSearchParams();
  p.set('tex', current.src);
  if (current.mode !== 'display') p.set('mode', current.mode);
  if (S.preamble.trim()) p.set('pre', S.preamble.trim());
  const url = `${location.origin}${location.pathname}#${p.toString()}`;
  await copyText(url);
  toast('Link copied');
});
const actShare = guard(async () => {
  const file = new File([await pngBlob()], filename('png'), { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') throw e; }
  } else download(file, file.name);
});

$('#act-copy').addEventListener('click', actCopy);
$('#act-copytext').addEventListener('click', actCopyText);
$('#act-png').addEventListener('click', actPNG);
$('#act-svg').addEventListener('click', actSVG);
$('#act-svgcode').addEventListener('click', actSVGCode);
$('#act-mathml').addEventListener('click', actMathML);
$('#act-link').addEventListener('click', actLink);
$('#act-share').addEventListener('click', actShare);
if (coarse && navigator.canShare) $('#act-share').hidden = false;

window.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (!mod || document.querySelector('dialog[open]')) return;
  if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); (S.mode === 'text' ? actCopyText : actCopy)(); }
  else if (e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); (e.shiftKey ? actSVG : actPNG)(); }
}, true);

// ---------------------------------------------------------------- export settings dialog
const dlgExport = $('#dlg-export');
const exSize = $('#ex-size');
const exPad = $('#ex-pad');
function saveExport() { store.set('export', S.exp); syncExportUI(); updateExportPreview(); }
function syncExportUI() {
  const e = S.exp;
  exSize.value = e.size; $('#ex-size-out').textContent = `${e.size}px`;
  exPad.value = e.padding; $('#ex-pad-out').textContent = `${e.padding}px`;
  $$('#ex-scale button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.v === e.scale)));
  const markSw = (sel, v) => $$(`${sel} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v.toLowerCase() === v.toLowerCase())));
  markSw('#ex-color', e.color);
  markSw('#ex-bg', e.bg);
  const customColor = !$$('#ex-color button').some((b) => b.dataset.v.toLowerCase() === e.color.toLowerCase());
  const customBg = e.bg !== 'transparent' && !$$('#ex-bg button').some((b) => b.dataset.v.toLowerCase() === e.bg.toLowerCase());
  $('#ex-color-custom').parentElement.classList.toggle('on', customColor);
  $('#ex-bg-custom').parentElement.classList.toggle('on', customBg);
  $('#ex-color-custom').value = /^#[0-9a-f]{6}$/i.test(e.color) ? e.color : '#000000';
  $('#ex-bg-custom').value = /^#[0-9a-f]{6}$/i.test(e.bg) ? e.bg : '#ffffff';
  const bgName = e.bg === 'transparent' ? 'transparent' : e.bg;
  $('#export-summary').textContent = `${S.mode === 'text' ? '' : `${e.size}px · `}${e.scale}× · ${bgName === 'transparent' ? 'no bg' : 'bg'}`;
}
let previewUrl = null;
async function updateExportPreview() {
  const img = $('#export-preview-img');
  const box = $('#export-preview');
  box.classList.toggle('checker', S.exp.bg === 'transparent');
  if (!current) { img.removeAttribute('src'); $('#export-dims').textContent = ''; return; }
  const s = await exportSVG(false);
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = URL.createObjectURL(new Blob([s.svg], { type: 'image/svg+xml' }));
  img.src = previewUrl;
  img.style.width = `${s.width}px`;
  const px = (n) => Math.round(n * S.exp.scale);
  $('#export-dims').textContent = `PNG ${px(s.width)} × ${px(s.height)} px · SVG ${Math.round(s.width)} × ${Math.round(s.height)}`;
}
exSize.addEventListener('input', () => { S.exp.size = +exSize.value; saveExport(); });
exPad.addEventListener('input', () => { S.exp.padding = +exPad.value; saveExport(); });
$$('#ex-scale button').forEach((b) => b.addEventListener('click', () => { S.exp.scale = +b.dataset.v; saveExport(); }));
$$('#ex-color button').forEach((b) => b.addEventListener('click', () => { S.exp.color = b.dataset.v; saveExport(); }));
$$('#ex-bg button').forEach((b) => b.addEventListener('click', () => { S.exp.bg = b.dataset.v; saveExport(); }));
$('#ex-color-custom').addEventListener('input', (e) => { S.exp.color = e.target.value; saveExport(); });
$('#ex-bg-custom').addEventListener('input', (e) => { S.exp.bg = e.target.value; saveExport(); });
$('#ex-reset').addEventListener('click', () => { S.exp = { ...DEFAULT_EXPORT }; saveExport(); });
$('#act-settings').addEventListener('click', () => { syncExportUI(); updateExportPreview(); openDialog(dlgExport); });
syncExportUI();

// ---------------------------------------------------------------- dialogs (shared behaviour)
function openDialog(d) {
  d.showModal();
  d.classList.remove('closing');
}
$$('dialog').forEach((d) => {
  // click on the backdrop closes
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
});

// ---------------------------------------------------------------- preamble dialog
const dlgPre = $('#dlg-preamble');
const preEl = $('#preamble');
const preStatus = $('#preamble-status');
function validatePreamble() {
  const src = S.preamble;
  if (!src.trim()) { preStatus.className = 'preamble-status'; preStatus.textContent = 'Empty — nothing extra applied.'; return; }
  const r = render('x', { preamble: src, tags: false });
  const { pkgs } = clean(src);
  const defs = (src.match(/\\(re)?newcommand|\\def\b|\\DeclareMathOperator|\\let\b|\\newenvironment/g) || []).length;
  if (r.preambleError) {
    preStatus.className = 'preamble-status bad';
    preStatus.textContent = `⚠ ${r.preambleError.message}`;
  } else {
    preStatus.className = 'preamble-status good';
    const bits = [];
    if (defs) bits.push(`${defs} definition${defs > 1 ? 's' : ''}`);
    if (pkgs.size) bits.push(`packages: ${[...pkgs].join(', ')}`);
    if (r.unknownPackages.length) bits.push(`(ignored: ${r.unknownPackages.join(', ')})`);
    preStatus.textContent = `✓ ${bits.join(' · ') || 'OK'}`;
  }
}
function setPreamble(v) {
  S.preamble = v;
  store.set('preamble', v);
  preEl.value = v;
  $('#btn-preamble').classList.toggle('dot', !!v.trim());
  validatePreamble();
  doRender();
}
function openPreamble() { preEl.value = S.preamble; validatePreamble(); openDialog(dlgPre); }
preEl.addEventListener('input', () => setPreamble(preEl.value));
$('#opt-tags').checked = S.tags;
$('#opt-tags').addEventListener('change', (e) => { S.tags = e.target.checked; store.set('tags', S.tags); doRender(); });
$('#btn-preamble').addEventListener('click', openPreamble);
$('#btn-preamble').classList.toggle('dot', !!S.preamble.trim());

// ---------------------------------------------------------------- about
const dlgAbout = $('#dlg-about');
$('#btn-about').addEventListener('click', () => openDialog(dlgAbout));
$('#foot-about').addEventListener('click', () => openDialog(dlgAbout));

// ---------------------------------------------------------------- theme
const themeBtn = $('#btn-theme');
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : prefersDark.matches;
}
function syncThemeIcon() {
  themeBtn.innerHTML = icon(isDark() ? 'sun' : 'moon');
  themeBtn.title = isDark() ? 'Switch to light mode' : 'Switch to dark mode';
}
themeBtn.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store.set('theme', next === (prefersDark.matches ? 'dark' : 'light') ? null : next);
  syncThemeIcon();
});
prefersDark.addEventListener('change', syncThemeIcon);
syncThemeIcon();

// ---------------------------------------------------------------- palette
const tabsEl = $('#palette-tabs');
const rowEl = $('#palette-row');
function buildPalette() {
  tabsEl.replaceChildren(...PALETTE.map((g) => el('button', {
    role: 'tab', 'aria-selected': String(g.id === S.paletteTab), 'data-id': g.id,
    onclick: () => { S.paletteTab = g.id; store.set('paletteTab', g.id); buildPalette(); },
  }, g.label)));
  const group = PALETTE.find((g) => g.id === S.paletteTab) || PALETTE[0];
  rowEl.replaceChildren();
  rowEl.scrollLeft = 0;
  const items = group.items.map((it) => {
    const b = el('button', { class: 'glyph', title: it.title, 'aria-label': it.title, tabindex: '-1' });
    b.addEventListener('mousedown', (e) => e.preventDefault()); // keep editor focus
    b.addEventListener('click', () => {
      let tpl = it.insert;
      // In Text mode, a symbol typed outside math gets its own $…$
      if (S.mode === 'text' && !inMathAt(view.state.doc.toString(), view.state.selection.main.from)) tpl = `$${tpl}$`;
      insertTemplate(view, tpl);
    });
    rowEl.append(b);
    return [b, it];
  });
  // render glyphs in small slices so the UI never stalls
  let i = 0;
  const step = () => {
    const t0 = performance.now();
    while (i < items.length && performance.now() - t0 < 10) {
      const [b, it] = items[i++];
      const g = renderGlyph(it.tex);
      if (g) {
        const fs = Math.min(17, 28 / Math.max(g.hEm, 0.01), 80 / Math.max(g.wEm, 0.01));
        const span = el('span', { class: 'g' });
        span.style.fontSize = `${fs}px`;
        span.append(g.svg.cloneNode(true));
        b.replaceChildren(span);
      } else b.textContent = it.tex;
    }
    if (i < items.length) requestAnimationFrame(step);
  };
  step();
}
// vertical wheel scrolls the palette horizontally (desktop mice)
rowEl.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && rowEl.scrollWidth > rowEl.clientWidth) {
    rowEl.scrollLeft += e.deltaY;
    e.preventDefault();
  }
}, { passive: false });

// ---------------------------------------------------------------- clear
$('#btn-clear').addEventListener('click', () => {
  commitHistory();
  setDoc(view, '');
  view.focus();
});
$('#empty-example').addEventListener('click', () => { openLibrary('examples'); });

// ---------------------------------------------------------------- history
let H = store.get('history', []);
let workingId = null;
let idleTimer = null;
const uid = () => Math.random().toString(36).slice(2, 10);
function persistHistory() {
  let unstarred = 0;
  H = H.filter((h) => h.star || ++unstarred <= 80); // starred items are never pruned
  store.set('history', H);
}
function similar(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return i + j >= Math.min(a.length, b.length) * 0.5;
}
function saveHistory(finalize) {
  if (!current || stage.classList.contains('stale')) return;
  const tex = current.src.trim();
  if (!tex) return;
  const now = Date.now();
  let e = workingId && H.find((h) => h.id === workingId);
  if (e && !e.star && (e.tex === tex || (now - e.ts < 180000 && similar(e.tex, tex)))) {
    e.tex = tex; e.mode = current.mode; e.ts = now;
    H = [e, ...H.filter((h) => h !== e)];
  } else {
    const dup = H.find((h) => h.tex === tex);
    if (dup) { dup.ts = now; dup.mode = current.mode; e = dup; H = [dup, ...H.filter((h) => h !== dup)]; }
    else { e = { id: uid(), tex, mode: current.mode, ts: now, star: false }; H.unshift(e); }
  }
  workingId = finalize ? null : e.id;
  persistHistory();
  if (dlgLib.open && libTab === 'history') renderLibrary();
}
function noteEdit() { clearTimeout(idleTimer); idleTimer = setTimeout(() => saveHistory(false), 2200); }
function commitHistory() { clearTimeout(idleTimer); saveHistory(true); }

// ---------------------------------------------------------------- library dialog (history + examples)
const dlgLib = $('#dlg-library');
const libList = $('#lib-list');
let libTab = 'history';
const thumbCache = new Map();
function thumb(tex, mode) {
  const key = `${mode}|${S.preamble}|${tex}`;
  if (thumbCache.has(key)) return thumbCache.get(key);
  if (mode === 'text') {
    const div = el('div', { class: 'prose lib-prose' });
    renderProse(div, tex, { preamble: S.preamble });
    thumbCache.set(key, div);
    return div;
  }
  const r = render(tex, { display: mode === 'display', preamble: S.preamble, tags: S.tags });
  const out = r.ok ? r : null;
  thumbCache.set(key, out);
  return out;
}
function ago(ts) {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return new Date(ts).toLocaleDateString();
}
function loadEquation(tex, mode) {
  commitHistory();
  workingId = null;
  setMode(mode, false);
  setDoc(view, tex);
  setZoom('fit');
  doRender();
  dlgLib.close();
  if (!coarse) view.focus();
}
function renderLibrary() {
  $$('#lib-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === libTab)));
  $('#lib-foot').hidden = libTab !== 'history';
  const items = libTab === 'history'
    ? H.map((h) => ({ ...h, mode: modeOf(h), title: null }))
    : EXAMPLES.map((x) => ({ id: x.title, tex: x.tex, mode: x.mode || 'display', title: x.title }));
  libList.replaceChildren();
  if (!items.length) {
    libList.append(el('li', { class: 'lib-empty' },
      el('p', {}, 'No history yet.'),
      el('p', { class: 'muted' }, 'Equations you render, copy or download show up here automatically.')));
    return;
  }
  const rows = items.map((it) => {
    const preview = el('div', { class: 'lib-preview' });
    const meta = el('div', { class: 'lib-meta' },
      it.title ? el('span', { class: 'lib-title' }, it.title) : el('span', { class: 'lib-time' }, ago(it.ts)),
      el('code', { class: 'lib-src' }, it.tex.replace(/\s+/g, ' ').slice(0, 90)));
    const li = el('li', { class: 'lib-item' });
    const open = el('button', { class: 'lib-open', onclick: () => loadEquation(it.tex, it.mode), title: 'Load into editor' }, preview, meta);
    li.append(open);
    if (libTab === 'history') {
      const h = H.find((x) => x.id === it.id);
      const star = el('button', {
        class: 'icon-btn sm' + (h.star ? ' starred' : ''), title: h.star ? 'Unstar' : 'Star (keep forever)', 'aria-label': 'Star',
        onclick: () => { h.star = !h.star; persistHistory(); renderLibrary(); },
      });
      star.innerHTML = icon('star', 16);
      const del = el('button', {
        class: 'icon-btn sm', title: 'Delete', 'aria-label': 'Delete',
        onclick: () => { H = H.filter((x) => x !== h); persistHistory(); renderLibrary(); },
      });
      del.innerHTML = icon('trash', 16);
      li.append(el('div', { class: 'lib-tools' }, star, del));
    }
    libList.append(li);
    return [preview, it];
  });
  let i = 0;
  const step = () => {
    const t0 = performance.now();
    while (i < rows.length && performance.now() - t0 < 12) {
      const [preview, it] = rows[i++];
      const r = thumb(it.tex, it.mode);
      if (r?.nodeType) {
        preview.classList.add('is-prose');
        preview.append(r.cloneNode(true));
      } else if (r) {
        const fs = Math.min(15, 84 / Math.max(r.hEm, 0.01), 300 / Math.max(r.wEm, 0.01));
        preview.style.fontSize = `${fs}px`;
        preview.append(r.svg.cloneNode(true));
      } else preview.append(el('span', { class: 'muted' }, '—'));
    }
    if (i < rows.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function openLibrary(tab) {
  if (tab) libTab = tab;
  else libTab = H.length ? 'history' : 'examples';
  renderLibrary();
  openDialog(dlgLib);
}
$$('#lib-tabs button').forEach((b) => b.addEventListener('click', () => { libTab = b.dataset.tab; renderLibrary(); }));
$('#lib-close').addEventListener('click', () => dlgLib.close());
$('#lib-clear').addEventListener('click', () => { H = H.filter((h) => h.star); persistHistory(); renderLibrary(); });
$('#btn-library').addEventListener('click', () => openLibrary());

// ---------------------------------------------------------------- drop / paste an exported image to re-edit
async function importFile(file) {
  const m = await readMeta(file).catch(() => null);
  if (m?.tex) {
    loadEquation(withForeignPreamble(m.tex, m.preamble), modeOf(m));
    toast('Loaded LaTeX from file');
  } else {
    toast('No QuickTeX LaTeX found in that file', 'info');
  }
}
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
let dragDepth = 0;
window.addEventListener('dragenter', (e) => { if (hasFiles(e)) { dragDepth++; app.classList.add('dropping'); } }, true);
window.addEventListener('dragleave', (e) => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; app.classList.remove('dropping'); } }, true);
window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); }, true);
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  e.stopPropagation(); // keep CodeMirror from inserting binary data
  dragDepth = 0;
  app.classList.remove('dropping');
  const f = e.dataTransfer.files[0];
  if (f) importFile(f);
}, true);
document.addEventListener('paste', (e) => {
  const files = e.clipboardData?.files;
  if (files?.length && !e.clipboardData.getData('text/plain')) {
    e.preventDefault();
    e.stopPropagation();
    importFile(files[0]);
  }
}, true);

// ---------------------------------------------------------------- mobile viewport (keyboard-aware layout)
const vv = window.visualViewport;
if (vv) {
  let maxH = vv.height;
  const root = document.documentElement;
  const onVV = () => {
    maxH = Math.max(maxH, vv.height);
    root.style.setProperty('--vvh', `${vv.height}px`);
    root.style.setProperty('--vvt', `${vv.offsetTop}px`);
    const typing = view.hasFocus && vv.height < maxH * 0.8;
    app.classList.toggle('kbd', typing);
  };
  vv.addEventListener('resize', onVV);
  vv.addEventListener('scroll', onVV);
  addEventListener('orientationchange', () => { maxH = 0; setTimeout(onVV, 350); });
  view.contentDOM.addEventListener('focus', () => setTimeout(onVV, 50));
  view.contentDOM.addEventListener('blur', () => setTimeout(onVV, 50));
  onVV();
}

// ---------------------------------------------------------------- boot
setMode(S.mode, false);
buildPalette();
doRender();
requestAnimationFrame(() => app.classList.remove('is-loading'));
if (!coarse) view.focus();
window.addEventListener('hashchange', () => {
  const h = readHash();
  if (h) { loadEquation(withForeignPreamble(h.tex, h.preamble), h.mode); hashStale = true; }
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
