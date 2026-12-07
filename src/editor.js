import { EditorView, keymap, placeholder, drawSelection, Decoration } from '@codemirror/view';
import { EditorState, StateEffect, StateField, Prec, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { StreamLanguage, syntaxHighlighting, HighlightStyle, bracketMatching, indentUnit } from '@codemirror/language';
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, snippet, startCompletion } from '@codemirror/autocomplete';
import { tags as t } from '@lezer/highlight';
import { COMPLETION_TEMPLATES, ENV_TEMPLATES, PALETTE } from './commands.js';
import { knownCommands, renderGlyph } from './tex.js';

// ---------- a small LaTeX-math tokenizer ----------
function mathToken(stream, state) {
  if (state.envArg) {
    if (stream.match(/^\{[A-Za-z*]*\}?/)) { state.envArg = false; return 'typeName'; }
    state.envArg = false;
  }
  if (stream.eatSpace()) return null;
  if (stream.match('%')) { stream.skipToEnd(); return 'comment'; }
  if (stream.match('\\\\')) return 'processingInstruction';
  if (stream.match(/^\\(begin|end)\b/)) { state.envArg = true; return 'keyword'; }
  if (stream.match(/^\\[A-Za-z@]+\*?/)) return 'tagName';
  if (stream.match(/^\\./)) return 'tagName';
  if (stream.match(/^[{}]/)) return 'brace';
  if (stream.match(/^[[\]()]/)) return 'paren';
  if (stream.match(/^[\^_]/)) return 'operator';
  if (stream.match('&')) return 'separator';
  if (stream.match(/^\d+(\.\d+)?/)) return 'number';
  if (stream.match(/^[A-Za-z]+/)) return 'variableName';
  stream.next();
  return null;
}

const languageData = {
  commentTokens: { line: '%' },
  closeBrackets: { brackets: ['(', '[', '{'] },
};

// Equation mode: the whole document is math.
const texMath = StreamLanguage.define({
  name: 'latex-math',
  startState: () => ({ envArg: false }),
  token: mathToken,
  languageData,
});

// Text mode: prose (light Markdown) with $…$, $$…$$, \(…\), \[…\] math regions.
const CLOSERS = { $: '$', $$: '$$', '\\(': '\\)', '\\[': '\\]' };
const texText = StreamLanguage.define({
  name: 'latex-text',
  startState: () => ({ math: null, envArg: false }),
  copyState: (s) => ({ ...s }),
  blankLine(state) { if (state.math === '$') state.math = null; },
  token(stream, state) {
    if (state.math) {
      const close = CLOSERS[state.math];
      if (stream.match(close)) { state.math = null; state.envArg = false; return 'meta'; }
      // stop math tokens right before the closing delimiter
      if (close === '$' && stream.match('\\$')) return 'tagName';
      return mathToken(stream, state);
    }
    if (stream.match('\\$')) return null;
    if (stream.match('$$')) { state.math = '$$'; return 'meta'; }
    if (stream.match('\\[')) { state.math = '\\['; return 'meta'; }
    if (stream.match('\\(')) { state.math = '\\('; return 'meta'; }
    if (stream.match(/^\$(?=\S)/)) { state.math = '$'; return 'meta'; }
    if (stream.sol() && stream.match(/^#{1,6}\s.*/)) return 'heading';
    if (stream.match(/^`[^`]*`/)) return 'monospace';
    if (stream.match(/^\*\*[^*]+\*\*/)) return 'strong';
    if (stream.match(/^[^$\\`*#]+/)) return null;
    stream.next();
    return null;
  },
  languageData: { closeBrackets: { brackets: ['(', '[', '{'] } },
});

const highlight = HighlightStyle.define([
  { tag: t.tagName, color: 'var(--syn-cmd)' },
  { tag: t.keyword, color: 'var(--syn-kw)', fontWeight: '600' },
  { tag: t.typeName, color: 'var(--syn-env)' },
  { tag: t.brace, color: 'var(--syn-brace)' },
  { tag: t.paren, color: 'var(--syn-brace)' },
  { tag: t.operator, color: 'var(--syn-op)', fontWeight: '600' },
  { tag: [t.separator, t.processingInstruction], color: 'var(--syn-sep)', fontWeight: '600' },
  { tag: t.number, color: 'var(--syn-num)' },
  { tag: t.comment, color: 'var(--ink-3)', fontStyle: 'italic' },
  { tag: t.meta, color: 'var(--accent)', fontWeight: '700' },
  { tag: t.heading, fontWeight: '700' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.monospace, color: 'var(--syn-env)' },
]);

// ---------- error underlines ----------
const setErrors = StateEffect.define();
const errorMark = Decoration.mark({ class: 'cm-tex-error' });
const errorField = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setErrors)) deco = e.value;
    return deco;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function markErrors(view, name) {
  const ranges = [];
  if (name) {
    const text = view.state.doc.toString();
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(esc + (/[A-Za-z]$/.test(name) ? '(?![A-Za-z])' : ''), 'g');
    let m;
    while ((m = re.exec(text)) && ranges.length < 50) ranges.push(errorMark.range(m.index, m.index + name.length));
  }
  view.dispatch({ effects: setErrors.of(Decoration.set(ranges)) });
}

// ---------- autocomplete ----------
let options = null;
let envOptions = null;

function buildOptions() {
  const k = knownCommands();
  const curatedPreview = new Map();
  for (const g of PALETTE) for (const it of g.items) {
    const m = /^\\([A-Za-z]+)/.exec(it.insert);
    if (m && !curatedPreview.has(m[1])) curatedPreview.set(m[1], { tex: it.tex, title: it.title });
  }
  const opts = [];
  const seen = new Set();
  const add = (name, boost) => {
    if (seen.has(name)) return;
    seen.add(name);
    const tpl = COMPLETION_TEMPLATES[name];
    const cur = curatedPreview.get(name);
    opts.push({
      label: '\\' + name,
      detail: tpl ? tpl[1] : undefined,
      apply: name === 'begin' ? applyBegin : tpl ? snippet(tpl[0]) : '\\' + name,
      boost,
      preview: cur ? cur.tex : tpl ? null : '\\' + name,
      type: 'cmd',
    });
  };
  for (const name of Object.keys(COMPLETION_TEMPLATES)) add(name, 30);
  for (const name of curatedPreview.keys()) add(name, 20);
  for (const name of k.macros) add(name, 0);
  options = opts;

  envOptions = [...k.envs].sort().map((env) => {
    const body = ENV_TEMPLATES[env] ?? '\t${}';
    const tpl = env === 'array'
      ? '\\begin{array}{${cc}}\n\t${} & ${}\n\\end{array}${}'
      : `\\begin{${env}}\n${body}\n\\end{${env}}\${}`;
    const snip = snippet(tpl);
    return {
      label: env,
      boost: env in ENV_TEMPLATES ? 10 : 0,
      type: 'env',
      // replace the whole "\begin{name" (plus an auto-inserted "}") with the full environment
      apply: (view, completion, from, to) => {
        let end = to;
        if (view.state.sliceDoc(end, end + 1) === '}') end++;
        snip(view, completion, from - '\\begin{'.length, end);
      },
    };
  });
}

// "\begin" -> insert "\begin{" and immediately offer the environment list
function applyBegin(view, _c, from, to) {
  view.dispatch({ changes: { from, to, insert: '\\begin{' }, selection: { anchor: from + 7 } });
  startCompletion(view);
}

function texCompletions(context) {
  if (!options) buildOptions();
  const env = context.matchBefore(/\\begin\{[A-Za-z*]*$/);
  if (env) return { from: env.from + '\\begin{'.length, options: envOptions, validFor: /^[A-Za-z*]*$/ };
  const word = context.matchBefore(/\\[A-Za-z]*$/);
  if (!word) return null;
  // `\\` is a line break, not the start of a command
  if (word.from > 0 && context.state.sliceDoc(word.from - 1, word.from) === '\\') return null;
  if (word.text === '\\' && !context.explicit) return null;
  return { from: word.from, options, validFor: /^\\[A-Za-z]*$/ };
}

// Render a tiny MathJax preview next to completion options (lazily, cached).
const glyphQueue = [];
let glyphScheduled = false;
function flushGlyphs() {
  glyphScheduled = false;
  const start = performance.now();
  while (glyphQueue.length && performance.now() - start < 8) {
    const [el, tex] = glyphQueue.shift();
    if (!el.isConnected) continue;
    const g = renderGlyph(tex);
    if (g) {
      const fs = Math.min(15, 22 / Math.max(g.hEm, 0.01), 54 / Math.max(g.wEm, 0.01));
      el.style.fontSize = fs + 'px';
      el.replaceChildren(g.svg.cloneNode(true));
    }
  }
  if (glyphQueue.length) { glyphScheduled = true; requestAnimationFrame(flushGlyphs); }
}
const glyphRender = {
  position: 20,
  render(completion) {
    const el = document.createElement('span');
    el.className = 'cm-glyph';
    const tex = completion.type === 'env' ? null : completion.preview;
    if (tex) {
      glyphQueue.push([el, tex]);
      if (!glyphScheduled) { glyphScheduled = true; requestAnimationFrame(flushGlyphs); }
    }
    return el;
  },
};

// ---------- inserting palette snippets ----------
function escapeLiteral(s) {
  return s.replace(/\\([{}])/g, '\\\\$1').replace(/([#$])\{/g, '$1\\{');
}

export function insertTemplate(view, template) {
  const { from, to } = view.state.selection.main;
  const sel = view.state.sliceDoc(from, to);
  let tpl = template;
  if (sel && tpl.includes('${}')) tpl = tpl.replace('${}', escapeLiteral(sel));
  snippet(tpl)(view, null, from, to);
  view.focus();
}

export function setDoc(view, text) {
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: text.length } });
}

const modeConf = new Compartment();
const modeExtensions = (mode) => mode === 'text'
  ? [texText, placeholder('Write text as usual and put math in $…$ or $$…$$   e.g.  The area is $\\pi r^2$.')]
  : [texMath, placeholder('Type LaTeX here…   e.g.  \\int_0^1 x^2 \\, dx')];

export function setEditorMode(view, mode) {
  view.dispatch({ effects: modeConf.reconfigure(modeExtensions(mode)) });
}

export function createEditor(parent, { doc = '', onChange, keys = [], mode = 'display' } = {}) {
  return new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        history(),
        drawSelection(),
        EditorView.lineWrapping,
        indentUnit.of('  '),
        EditorState.tabSize.of(2),
        modeConf.of(modeExtensions(mode)),
        syntaxHighlighting(highlight),
        bracketMatching(),
        closeBrackets(),
        autocompletion({
          override: [texCompletions],
          icons: false,
          addToOptions: [glyphRender],
          maxRenderedOptions: 60,
          defaultKeymap: true,
        }),
        Prec.high(keymap.of(keys)),
        keymap.of([...closeBracketsKeymap, ...completionKeymap, indentWithTab, ...defaultKeymap, ...historyKeymap]),
        errorField,
        EditorView.contentAttributes.of({
          'aria-label': 'LaTeX source',
          autocapitalize: 'off',
          autocorrect: 'off',
          spellcheck: 'false',
          enterkeyhint: 'enter',
        }),
        EditorView.updateListener.of((u) => { if (u.docChanged) onChange?.(u.state.doc.toString()); }),
      ],
    }),
  });
}
