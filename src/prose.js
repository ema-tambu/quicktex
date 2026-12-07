// Text mode: Markdown-ish prose with $…$ / $$…$$ (and \(…\) / \[…\]) math, rendered with MathJax.
import { Marked } from 'marked';
import { render } from './tex.js';
import geistUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';

// ---------- math inside markdown ----------
let items = []; // math found during the current parse

const placeholder = (tok, block) => {
  items.push(tok);
  const i = items.length - 1;
  return block ? `<div class="qt-d" data-k="${i}"></div>\n` : `<span class="qt-m${tok.display ? ' qt-dm' : ''}" data-k="${i}"></span>`;
};

const blockMath = {
  name: 'qtMathBlock',
  level: 'block',
  start(src) {
    const m = /(^|\n) {0,3}(\$\$|\\\[)/.exec(src);
    return m ? m.index + m[1].length : undefined;
  },
  tokenizer(src) {
    const m = /^ {0,3}\$\$([\s\S]+?)\$\$[ \t]*(?:\n+|$)/.exec(src) || /^ {0,3}\\\[([\s\S]+?)\\\][ \t]*(?:\n+|$)/.exec(src);
    if (m) return { type: 'qtMathBlock', raw: m[0], text: m[1].trim(), display: true };
    return undefined;
  },
  renderer: (tok) => placeholder(tok, true),
};

const INLINE = [
  [/^\$\$([\s\S]+?)\$\$/, true],
  [/^\\\[([\s\S]+?)\\\]/, true],
  [/^\\\(([\s\S]+?)\\\)/, false],
  // $…$: no space just inside the delimiters, no digit right after (so "$5 and $10" stays text)
  [/^\$(?=\S)((?:\\[\s\S]|[^\\$])+?)(?<=\S)\$(?!\d)/, false],
];
const inlineMath = {
  name: 'qtMath',
  level: 'inline',
  start(src) {
    const i = src.search(/\$|\\\(|\\\[/);
    return i < 0 ? undefined : i;
  },
  tokenizer(src) {
    for (const [re, display] of INLINE) {
      const m = re.exec(src);
      if (m) return { type: 'qtMath', raw: m[0], text: m[1].trim(), display };
    }
    return undefined;
  },
  renderer: (tok) => placeholder(tok, false),
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const safeHref = (h) => (/^(https?:|mailto:|#)/i.test(String(h || '').trim()) ? esc(h) : null);

const md = new Marked({
  gfm: true,
  breaks: true,
  extensions: [blockMath, inlineMath],
  renderer: {
    // Text comes from shared links, so raw HTML is shown as text, never executed.
    html({ text }) { return esc(text); },
    link({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens);
      const h = safeHref(href);
      return h ? `<a href="${h}"${title ? ` title="${esc(title)}"` : ''} target="_blank" rel="noopener noreferrer">${inner}</a>` : inner;
    },
    image({ href, text }) {
      const h = safeHref(href);
      return h ? `<a href="${h}" target="_blank" rel="noopener noreferrer">${esc(text || 'image')}</a>` : esc(text);
    },
  },
});

// ---------- rendering ----------
const cache = new Map();
function renderMath(tex, display, preamble) {
  const key = `${display ? 'D' : 'I'}\u0000${preamble}\u0000${tex}`;
  let r = cache.get(key);
  if (!r) {
    r = render(tex, { display, preamble, tags: false });
    if (cache.size > 500) cache.clear();
    cache.set(key, r);
  }
  return r;
}

/** Render `src` into `container`. Returns {errors, count, ms}. */
export function renderProse(container, src, { preamble = '' } = {}) {
  const t0 = performance.now();
  items = [];
  const html = md.parse(src);
  const found = items;
  items = [];
  container.innerHTML = html;
  const errors = [];
  container.querySelectorAll('[data-k]').forEach((el) => {
    const tok = found[+el.dataset.k];
    el.removeAttribute('data-k');
    const r = renderMath(tok.text, tok.display, preamble);
    if (r.ok) {
      el.append(r.svg.cloneNode(true));
    } else {
      el.classList.add('qt-err');
      el.textContent = tok.raw;
      const err = r.preambleError ? { ...r.preambleError, inPreamble: true } : r.error;
      if (err) { el.title = err.message; errors.push(err); }
    }
  });
  return { errors, count: found.length, ms: performance.now() - t0 };
}

// ---------- where is the cursor? (palette wraps symbols in $…$ outside math) ----------
const OPEN = /\\\$|\$\$|\\\[|\\\(|\$/g;
const CLOSE = { $$: '$$', '\\[': '\\]', '\\(': '\\)', $: '$' };
export function inMathAt(text, pos) {
  OPEN.lastIndex = 0;
  let m;
  while ((m = OPEN.exec(text)) && m.index < pos) {
    const tok = m[0];
    if (tok === '\\$') continue;
    const start = m.index + tok.length;
    if (tok === '$' && /\s/.test(text[start] || '')) continue;
    let end = -1;
    for (let i = start; i < text.length; i++) {
      if (text[i] === '\\' && CLOSE[tok] === '$') { i++; continue; }
      if (text.startsWith(CLOSE[tok], i)) { end = i; break; }
      if (tok === '$' && text.startsWith('\n\n', i)) break;
    }
    if (end < 0) return pos >= start; // unclosed: everything after it is math (being typed)
    if (pos >= start && pos <= end) return true;
    OPEN.lastIndex = end + CLOSE[tok].length;
  }
  return false;
}

// ---------- export as an image (SVG with <foreignObject>) ----------
export const PROSE_CSS = `
.prose{font-family:'QuickTeX Sans','Geist Variable',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.6;display:flow-root;overflow-wrap:break-word}
.prose>*:first-child{margin-top:0}.prose>*:last-child{margin-bottom:0}
.prose p{margin:0 0 .85em}
.prose h1,.prose h2,.prose h3,.prose h4{line-height:1.25;margin:1.1em 0 .5em;font-weight:650;letter-spacing:-.01em}
.prose h1{font-size:1.6em}.prose h2{font-size:1.35em}.prose h3{font-size:1.15em}.prose h4{font-size:1em}
.prose ul,.prose ol{margin:0 0 .85em;padding-left:1.5em}.prose li{margin:.2em 0}
.prose blockquote{margin:0 0 .85em;padding:.1em 0 .1em 1em;border-left:3px solid rgba(127,127,140,.45)}
.prose code{font-family:'JetBrains Mono Variable',ui-monospace,Menlo,Consolas,monospace;font-size:.86em;padding:.12em .35em;border-radius:5px;background:rgba(127,127,140,.16)}
.prose pre{margin:0 0 .85em;padding:.8em 1em;border-radius:10px;background:rgba(127,127,140,.12);overflow:auto}
.prose pre code{padding:0;background:none}
.prose hr{border:0;border-top:1px solid rgba(127,127,140,.35);margin:1.2em 0}
.prose table{border-collapse:collapse;margin:0 0 .85em}.prose th,.prose td{border:1px solid rgba(127,127,140,.35);padding:.35em .7em}
.prose a{color:inherit;text-underline-offset:2px}
.prose svg{overflow:visible}
.prose .qt-m{font-size:1.12em;white-space:nowrap}
.prose .qt-m svg{display:inline}
.prose .qt-dm,.prose .qt-d{display:block;margin:.55em 0 .85em;text-align:center;font-size:1.12em;white-space:normal;overflow-x:auto;overflow-y:hidden;padding:.15em 0}
.prose .qt-d svg,.prose .qt-dm svg{display:inline-block}
.prose .qt-err{color:#d0302a;font-family:ui-monospace,Menlo,monospace;font-size:.88em;background:rgba(208,48,42,.08);border-radius:4px;padding:0 .2em;white-space:pre-wrap}
`;

let fontCss = null;
async function embeddedFont() {
  if (fontCss != null) return fontCss;
  try {
    const buf = new Uint8Array(await (await fetch(geistUrl)).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    fontCss = `@font-face{font-family:'QuickTeX Sans';font-weight:100 900;src:url(data:font/woff2;base64,${btoa(bin)}) format('woff2')}`;
  } catch {
    fontCss = '';
  }
  return fontCss;
}

/** Standalone SVG of the rendered prose (text as HTML inside <foreignObject>). */
export async function buildProseSVG(source, { width = 680, fontSize = 17, padding = 12, color = '#000', bg = 'transparent', meta = null } = {}) {
  const font = await embeddedFont();
  const host = document.createElement('div');
  host.className = 'prose';
  host.style.cssText = `position:fixed;left:-100000px;top:0;width:max-content;max-width:${width}px;font-size:${fontSize}px;color:${color}`;
  for (const n of source.childNodes) host.append(n.cloneNode(true));
  host.querySelectorAll('.qt-err').forEach((e) => e.removeAttribute('title'));
  document.body.append(host);
  const r = host.getBoundingClientRect();
  const W = Math.ceil(r.width) + 1;
  const H = Math.ceil(r.height) + 1;
  host.style.cssText = `width:${W}px;font-size:${fontSize}px;color:${color};margin:0`;
  host.remove();
  const OW = W + 2 * padding;
  const OH = H + 2 * padding;
  const xhtml = new XMLSerializer().serializeToString(host);
  const metaXml = meta ? `<metadata id="quicktex">${esc(JSON.stringify(meta))}</metadata>` : '';
  const rect = bg && bg !== 'transparent' ? `<rect width="100%" height="100%" fill="${esc(bg)}"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OW}" height="${OH}" viewBox="0 0 ${OW} ${OH}">${metaXml}<style>${font}${PROSE_CSS}</style>${rect}<foreignObject x="${padding}" y="${padding}" width="${W}" height="${H}">${xhtml}</foreignObject></svg>`;
  return { svg, width: OW, height: OH };
}
