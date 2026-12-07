# QuickTeX

Talking math with an AI? Then you know the drill: you type `\frac{\partial u}{\partial t}` into the chat box, hit send, and hope you closed all the braces.

QuickTeX lets you see what you're writing before you send it. Write your prompt as normal text, put the math in `$…$` or `$$…$$`, and the preview updates as you type. When it looks right, hit **Copy text** and paste it into your chat.

It works the other way round too: paste in an AI answer full of `\[ … \]` and actually read it.

**Try it: [quicktex.web.app](https://quicktex.web.app)** (if that address is blocked on your network, [quicktex.firebaseapp.com](https://quicktex.firebaseapp.com) is the same site)

<p align="center">
  <img src="docs/screenshot-text.png" alt="QuickTeX on desktop: text with inline and display math" width="760">
</p>

## What it does

Mostly, it renders LaTeX fast, right in your browser. Nothing is sent to a server, and once it's loaded it even works offline.

- **Text mode** (the default): normal text with a bit of Markdown (bold, lists, headings, `code`) and math in `$…$`, `$$…$$`, `\(…\)` or `\[…\]`.
- **Display and Inline modes**, for when you just want one equation. Paste `$…$` or `\[…\]` straight from a paper and the delimiters get stripped for you.
- **An editor that knows LaTeX**: autocomplete for about 1,150 commands with a small preview of each, Tab to jump between the `{}` placeholders, and a symbol palette for when you're on your phone and the backslash is three keyboards away.
- **Typos get caught.** Write `\fract` and it gets underlined, with a one-click "did you mean `\frac`?". Meanwhile the last working version stays on screen, so the preview doesn't flash red every time you're halfway through a fraction.
- **Export** as PNG, SVG or MathML. Paste the MathML into Word and you get a real, editable equation instead of a picture. Or just copy the image and paste it wherever.
- **Exported files secretly carry their LaTeX.** Drag a PNG or SVG you made earlier back onto the page and you can edit it again.
- A preamble for your own `\newcommand`s, a history of what you've written, share links, and a dark mode.

What it won't do: TikZ, pgfplots, or anything else that needs a full TeX installation. It's a math renderer, not Overleaf.

<p align="center"><img src="docs/screenshot-mobile.png" alt="QuickTeX on a phone, dark mode" width="300"></p>

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
```

## Code map

| File | What it does |
| --- | --- |
| `src/tex.js` | MathJax engine (a fresh TeX instance per render, so macros never leak), error hints |
| `src/prose.js` | Text mode: Markdown + math parsing (marked), rendering, image export |
| `src/editor.js` | CodeMirror setup, syntax highlighting, autocomplete, snippets, error marks |
| `src/commands.js` | Palette, completion templates, examples |
| `src/export.js` | SVG/PNG building, the LaTeX hidden inside PNGs, clipboard, downloads |
| `src/main.js`, `src/style.css` | UI wiring and design |
| `scripts/make-assets.mjs` | Regenerates the icons and the social preview image |

## Credits

The idea comes from [QuickLaTeX.com](https://quicklatex.com) by Pavel Holoborodko, which has been rendering formulas for people since long before chatbots wanted them. Rendering is done by [MathJax](https://www.mathjax.org), the editor is [CodeMirror](https://codemirror.net), and Markdown is handled by [marked](https://marked.js.org).

If QuickTeX saved you a trip to Overleaf, a ⭐ is much appreciated.

## License

[MIT](LICENSE)
