// Export helpers: standalone SVG, high-DPI PNG (with embedded LaTeX), clipboard, downloads.
const NS = 'http://www.w3.org/2000/svg';
const META_KEY = 'QuickTeX';

/**
 * Build a standalone SVG string from a render result.
 * @param {{svg:SVGElement,wEm:number,hEm:number}} res
 */
export function buildSVG(res, { fontSize = 24, padding = 12, color = '#000000', bg = 'transparent', meta = null } = {}) {
  const W = res.wEm * fontSize;
  const H = res.hEm * fontSize;
  const p = padding;
  const OW = +(W + 2 * p).toFixed(2);
  const OH = +(H + 2 * p).toFixed(2);

  const inner = res.svg.cloneNode(true);
  inner.removeAttribute('style');
  inner.removeAttribute('role');
  inner.removeAttribute('focusable');
  inner.removeAttribute('aria-label');
  inner.removeAttribute('aria-hidden');
  inner.setAttribute('x', p.toFixed(2));
  inner.setAttribute('y', p.toFixed(2));
  inner.setAttribute('width', W.toFixed(2));
  inner.setAttribute('height', H.toFixed(2));
  inner.setAttribute('overflow', 'visible');
  inner.querySelectorAll('*').forEach((el) => {
    el.removeAttribute('data-mml-node');
    el.removeAttribute('data-c');
  });

  const outer = document.createElementNS(NS, 'svg');
  outer.setAttribute('xmlns', NS);
  outer.setAttribute('width', OW);
  outer.setAttribute('height', OH);
  outer.setAttribute('viewBox', `0 0 ${OW} ${OH}`);
  outer.setAttribute('color', color);
  if (meta) {
    const title = document.createElementNS(NS, 'title');
    title.textContent = meta.tex;
    outer.appendChild(title);
    const md = document.createElementNS(NS, 'metadata');
    md.setAttribute('id', 'quicktex');
    md.textContent = JSON.stringify(meta);
    outer.appendChild(md);
  }
  if (bg && bg !== 'transparent') {
    const rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('width', '100%');
    rect.setAttribute('height', '100%');
    rect.setAttribute('fill', bg);
    outer.appendChild(rect);
  }
  outer.appendChild(inner);
  return { svg: new XMLSerializer().serializeToString(outer), width: OW, height: OH };
}

const MAX_PIXELS = 16_000_000; // iOS canvas limit is ~16.7 MP

/** Rasterise an SVG string to a PNG blob at the given scale (device pixel ratio). */
export async function svgToPNG(svgString, width, height, scale = 2, { meta = null, dpi = true } = {}) {
  let s = scale;
  if (width * height * s * s > MAX_PIXELS) s = Math.sqrt(MAX_PIXELS / (width * height));
  const img = new Image();
  img.decoding = 'async';
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * s));
  canvas.height = Math.max(1, Math.round(height * s));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  let blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  if (meta || dpi) blob = await addPngChunks(blob, { meta, ppm: dpi ? Math.round((96 * s) / 0.0254) : 0 });
  return blob;
}

// ---------- PNG chunk helpers (iTXt with the LaTeX source, pHYs so apps paste at the right size) ----------
let crcTable = null;
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function addPngChunks(blob, { meta, ppm }) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const IHDR_END = 8 + 25; // signature + IHDR chunk
  const parts = [buf.subarray(0, IHDR_END)];
  if (ppm) {
    const d = new Uint8Array(9);
    const dv = new DataView(d.buffer);
    dv.setUint32(0, ppm);
    dv.setUint32(4, ppm);
    d[8] = 1; // unit: metre
    parts.push(chunk('pHYs', d));
  }
  if (meta) {
    const enc = new TextEncoder();
    const kw = enc.encode(META_KEY);
    const text = enc.encode(JSON.stringify(meta));
    const d = new Uint8Array(kw.length + 5 + text.length);
    d.set(kw, 0); // keyword, \0, compression flag, method, empty language \0, empty translated keyword \0
    d.set(text, kw.length + 5);
    parts.push(chunk('iTXt', d));
  }
  parts.push(buf.subarray(IHDR_END));
  return new Blob(parts, { type: 'image/png' });
}

/** Read QuickTeX metadata back from a PNG or SVG file. */
export async function readMeta(file) {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml');
    const md = doc.querySelector('metadata#quicktex, metadata');
    try { return md ? JSON.parse(md.textContent) : null; } catch { return null; }
  }
  if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer);
    let off = 8;
    const dec = new TextDecoder();
    while (off + 8 <= buf.length) {
      const len = dv.getUint32(off);
      const type = String.fromCharCode(...buf.subarray(off + 4, off + 8));
      if (type === 'iTXt' || type === 'tEXt') {
        const data = buf.subarray(off + 8, off + 8 + len);
        const z = data.indexOf(0);
        if (dec.decode(data.subarray(0, z)) === META_KEY) {
          const start = type === 'iTXt' ? z + 5 : z + 1;
          try { return JSON.parse(dec.decode(data.subarray(start))); } catch { return null; }
        }
      }
      if (type === 'IEND') break;
      off += 12 + len;
    }
  }
  if (/^text\//.test(file.type) || /\.(tex|txt)$/i.test(file.name)) return { tex: await file.text() };
  return null;
}

// ---------- clipboard & downloads ----------
export async function copyPNG(blobPromise) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('unsupported');
  // Passing a promise keeps Safari's user-gesture requirement happy.
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('copy failed');
  }
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function filename(ext) {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `equation-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${ext}`;
}
