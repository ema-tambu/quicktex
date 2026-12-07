# QuickTeX

**LaTeX, instantly — in your browser.** Write text with `$…$` / `$$…$$` math (or a single equation) and see it rendered as you type. Copy it, export a crisp PNG/SVG, paste MathML into Word, or share a link.

**→ [quicktex.web.app](https://quicktex.web.app)** (mirror: [quicktex.firebaseapp.com](https://quicktex.firebaseapp.com))

If it saves you a trip to Overleaf, please ⭐ the repo!

<p align="center">
  <img src="docs/screenshot-text.png" alt="QuickTeX on desktop: text with inline and display math" width="760">
</p>

## Why
[QuickLaTeX](https://quicklatex.com) is great for quickly seeing a formula without opening Overleaf, but it only returns a PNG, it occasionally breaks, and it's not pleasant on a phone. QuickTeX keeps the idea and runs entirely client-side with [MathJax 3](https://www.mathjax.org) — no server, no tracking, works offline.

## Features
- **Text mode (default)** — write normally (light Markdown: **bold**, lists, headings, `code`) and put math in `$…$`, `$$…$$`, `\(…\)` or `\[…\]`. Paste an AI answer straight in, or draft one and hit **Copy text**.
- **Display / Inline modes** for a single equation; `$…$`, `\[…\]` and `\usepackage` lines pasted from a paper are handled.
- **Live preview** (a few ms per render), zoom & fit, light/dark theme.
- **Editor** — CodeMirror with LaTeX highlighting, `\` autocomplete with rendered previews of ~1,150 commands, tab-stop snippets, a symbol palette (great on mobile).
- **Friendly errors** — the last good render stays visible, the bad command is underlined, and fixes like *"Did you mean `\frac`?"* are one click away.
- **Export** — copy image to clipboard, PNG (1–4×, DPI-tagged), SVG, SVG markup, MathML for Word/OneNote (native editable equations), shareable links.
- **Round-trip** — exported PNG/SVG files embed their LaTeX: drop one back on the page to edit it.
- **Preamble** for `\newcommand`, `\DeclareMathOperator`, `\usepackage{physics}`; optional equation numbering.
- **History** (auto-saved, starrable) and examples; installable PWA.

Not supported: TikZ/pgfplots and other packages that need a full TeX engine.

<p align="center"><img src="docs/screenshot-mobile.png" alt="QuickTeX on a phone, dark mode" width="300"></p>

## Develop
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # → dist/
npm run preview    # serve dist/ at http://localhost:4173
```

## Deploy (Firebase Hosting)
```bash
firebase use --add   # pick your Firebase project (once); set "site" in firebase.json
npm run deploy       # vite build && firebase deploy --only hosting
```

## Code map
| File | What it does |
| --- | --- |
| `src/tex.js` | MathJax engine (fresh TeX instance per render so macros never leak), error hints |
| `src/prose.js` | Text mode: Markdown + math parsing (marked), rendering, image export via `<foreignObject>` |
| `src/editor.js` | CodeMirror setup, tokenizers, autocomplete, snippets, error marks |
| `src/commands.js` | Palette, completion templates, examples |
| `src/export.js` | SVG/PNG building, PNG metadata (iTXt + pHYs), clipboard, downloads |
| `src/main.js`, `src/style.css` | UI wiring and design |
| `scripts/make-assets.mjs` | Regenerates icons and `public/og.png` (needs Google Chrome) |

## Credits
Inspired by [QuickLaTeX.com](https://quicklatex.com) by Pavel Holoborodko. Rendering by [MathJax](https://www.mathjax.org) (Apache-2.0), editor by [CodeMirror](https://codemirror.net) (MIT), Markdown by [marked](https://marked.js.org) (MIT).

## License
[MIT](LICENSE)
