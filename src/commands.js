// Curated LaTeX knowledge: palette groups, snippet templates for autocomplete, examples.
// Templates use CodeMirror snippet syntax: ${} is a tab stop; a literal \{ must be written \\{.

const endsWithLetter = (s) => /[A-Za-z]$/.test(s);
const sym = (cmd, title) => {
  const t = '\\' + cmd;
  return { tex: t, insert: t + (endsWithLetter(t) ? ' ' : '') + '${}', title: title || t };
};
const T = (tex, insert, title) => ({ tex, insert, title });
const syms = (list) => list.split(/\s+/).filter(Boolean).map((c) => sym(c));

export const PALETTE = [
  {
    id: 'struct', label: 'Structures', items: [
      T('\\frac{a}{b}', '\\frac{${}}{${}}${}', 'Fraction  \\frac'),
      T('\\sqrt{x}', '\\sqrt{${}}${}', 'Square root  \\sqrt'),
      T('\\sqrt[n]{x}', '\\sqrt[${}]{${}}${}', 'n-th root'),
      T('x^{n}', '^{${}}${}', 'Superscript  ^'),
      T('x_{i}', '_{${}}${}', 'Subscript  _'),
      T('x_{i}^{n}', '_{${}}^{${}}${}', 'Sub + superscript'),
      T('\\sum_{i=1}^{n}', '\\sum_{${}}^{${}} ${}', 'Sum'),
      T('\\prod_{i=1}^{n}', '\\prod_{${}}^{${}} ${}', 'Product'),
      T('\\int_{a}^{b}', '\\int_{${}}^{${}} ${} \\,\\mathrm{d}${}', 'Integral'),
      T('\\iint', '\\iint_{${}} ${}', 'Double integral'),
      T('\\oint', '\\oint_{${}} ${}', 'Contour integral'),
      T('\\lim_{x\\to 0}', '\\lim_{${} \\to ${}} ${}', 'Limit'),
      T('\\frac{\\mathrm{d}y}{\\mathrm{d}x}', '\\frac{\\mathrm{d} ${}}{\\mathrm{d} ${}}${}', 'Derivative'),
      T('\\frac{\\partial f}{\\partial x}', '\\frac{\\partial ${}}{\\partial ${}}${}', 'Partial derivative'),
      T('\\binom{n}{k}', '\\binom{${}}{${}}${}', 'Binomial'),
      T('\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}', '\\begin{pmatrix}\n\t${} & ${} \\\\\n\t${} & ${}\n\\end{pmatrix}${}', 'Matrix ( )'),
      T('\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', '\\begin{bmatrix}\n\t${} & ${} \\\\\n\t${} & ${}\n\\end{bmatrix}${}', 'Matrix [ ]'),
      T('\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}', '\\begin{vmatrix}\n\t${} & ${} \\\\\n\t${} & ${}\n\\end{vmatrix}${}', 'Determinant'),
      T('\\begin{cases}a\\\\b\\end{cases}', '\\begin{cases}\n\t${} & \\text{if } ${} \\\\\n\t${} & \\text{otherwise}\n\\end{cases}${}', 'Cases'),
      T('\\begin{aligned}a&=b\\\\&=c\\end{aligned}', '\\begin{aligned}\n\t${} &= ${} \\\\\n\t&= ${}\n\\end{aligned}${}', 'Aligned equations'),
      T('\\left( x \\right)', '\\left( ${} \\right)${}', 'Auto-sized ( )'),
      T('\\left[ x \\right]', '\\left[ ${} \\right]${}', 'Auto-sized [ ]'),
      T('\\left\\{ x \\right\\}', '\\left\\\\{ ${} \\right\\\\}${}', 'Auto-sized { }'),
      T('\\left| x \\right|', '\\left| ${} \\right|${}', 'Absolute value'),
      T('\\left\\lVert x \\right\\rVert', '\\left\\lVert ${} \\right\\rVert${}', 'Norm'),
      T('\\langle x \\rangle', '\\left\\langle ${} \\right\\rangle${}', 'Angle brackets'),
      T('\\overbrace{abc}^{n}', '\\overbrace{${}}^{${}}${}', 'Overbrace'),
      T('\\underbrace{abc}_{n}', '\\underbrace{${}}_{${}}${}', 'Underbrace'),
      T('\\overset{!}{=}', '\\overset{${}}{${}}${}', 'Overset'),
      T('\\xrightarrow{f}', '\\xrightarrow{${}}${}', 'Labelled arrow'),
      T('\\boxed{x}', '\\boxed{${}}${}', 'Box'),
      T('\\cancel{x}', '\\cancel{${}}${}', 'Cancel'),
      T('\\text{abc}', '\\text{${}}${}', 'Text'),
      T('\\ce{H2O}', '\\ce{${}}${}', 'Chemistry (mhchem)'),
    ],
  },
  {
    id: 'accent', label: 'Accents & fonts', items: [
      T('\\hat{x}', '\\hat{${}}${}', 'Hat'),
      T('\\bar{x}', '\\bar{${}}${}', 'Bar'),
      T('\\vec{x}', '\\vec{${}}${}', 'Vector arrow'),
      T('\\dot{x}', '\\dot{${}}${}', 'Dot'),
      T('\\ddot{x}', '\\ddot{${}}${}', 'Double dot'),
      T('\\tilde{x}', '\\tilde{${}}${}', 'Tilde'),
      T('\\widehat{xy}', '\\widehat{${}}${}', 'Wide hat'),
      T('\\widetilde{xy}', '\\widetilde{${}}${}', 'Wide tilde'),
      T('\\overline{xy}', '\\overline{${}}${}', 'Overline'),
      T('\\underline{xy}', '\\underline{${}}${}', 'Underline'),
      T('\\overrightarrow{AB}', '\\overrightarrow{${}}${}', 'Vector (long)'),
      T("x'", "'${}", 'Prime'),
      T('\\mathbb{R}', '\\mathbb{${}}${}', 'Blackboard bold'),
      T('\\mathcal{L}', '\\mathcal{${}}${}', 'Calligraphic'),
      T('\\mathscr{F}', '\\mathscr{${}}${}', 'Script'),
      T('\\mathfrak{g}', '\\mathfrak{${}}${}', 'Fraktur'),
      T('\\mathbf{v}', '\\mathbf{${}}${}', 'Bold'),
      T('\\boldsymbol{\\alpha}', '\\boldsymbol{${}}${}', 'Bold symbol'),
      T('\\mathrm{d}', '\\mathrm{${}}${}', 'Roman (upright)'),
      T('\\mathit{if}', '\\mathit{${}}${}', 'Italic'),
      T('\\mathsf{A}', '\\mathsf{${}}${}', 'Sans-serif'),
      T('\\mathtt{x}', '\\mathtt{${}}${}', 'Typewriter'),
      T('\\operatorname{sgn}', '\\operatorname{${}}${}', 'Operator name'),
      T('\\textcolor{red}{x}', '\\textcolor{${}}{${}}${}', 'Colour'),
    ],
  },
  {
    id: 'greek', label: 'Greek', items: syms(`alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa
      lambda mu nu xi pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega
      Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega`),
  },
  {
    id: 'ops', label: 'Operators', items: [
      ...syms(`pm mp times div cdot ast star circ bullet oplus ominus otimes odot oslash cup cap sqcup
        vee wedge setminus nabla partial`),
      ...syms(`sum prod coprod int iint iiint oint bigcup bigcap bigoplus bigotimes bigvee bigwedge`),
      ...syms(`sin cos tan exp log ln det max min sup inf arg`),
    ],
  },
  {
    id: 'rel', label: 'Relations', items: syms(`leq geq neq approx equiv sim simeq cong propto ll gg
      leqslant geqslant prec succ preceq succeq doteq coloneqq triangleq asymp perp parallel mid nmid
      models vdash`),
  },
  {
    id: 'arrows', label: 'Arrows', items: syms(`to gets mapsto rightarrow leftarrow leftrightarrow Rightarrow
      Leftarrow Leftrightarrow longrightarrow longleftarrow longmapsto Longrightarrow Longleftrightarrow
      implies iff uparrow downarrow updownarrow Uparrow Downarrow nearrow searrow swarrow nwarrow
      hookrightarrow hookleftarrow rightharpoonup rightleftharpoons twoheadrightarrow leadsto`),
  },
  {
    id: 'sets', label: 'Sets & logic', items: [
      ...syms(`in notin ni subset supset subseteq supseteq subsetneq emptyset varnothing
        forall exists nexists neg land lor top bot therefore because`),
      T('\\mathbb{N}', '\\mathbb{N}${}', 'Naturals'),
      T('\\mathbb{Z}', '\\mathbb{Z}${}', 'Integers'),
      T('\\mathbb{Q}', '\\mathbb{Q}${}', 'Rationals'),
      T('\\mathbb{R}', '\\mathbb{R}${}', 'Reals'),
      T('\\mathbb{C}', '\\mathbb{C}${}', 'Complex numbers'),
    ],
  },
  {
    id: 'misc', label: 'Misc', items: [
      ...syms(`infty hbar ell aleph Re Im wp angle triangle square ldots cdots vdots ddots dagger
        checkmark S flat sharp`),
      T('x^\\circ', '^\\circ${}', 'Degree'),
      T('a\\,b', '\\,${}', 'Thin space  \\,'),
      T('a\\;b', '\\;${}', 'Thick space  \\;'),
      T('a\\quad b', '\\quad ${}', 'Quad space'),
      T('a\\qquad b', '\\qquad ${}', 'Double quad'),
      T('a\\!b', '\\!${}', 'Negative space  \\!'),
    ],
  },
];

// Snippet templates offered by autocomplete (key = command name without backslash).
export const COMPLETION_TEMPLATES = {
  frac: ['\\frac{${}}{${}}${}', '{num}{den}'],
  dfrac: ['\\dfrac{${}}{${}}${}', '{num}{den}'],
  tfrac: ['\\tfrac{${}}{${}}${}', '{num}{den}'],
  cfrac: ['\\cfrac{${}}{${}}${}', '{num}{den}'],
  sqrt: ['\\sqrt{${}}${}', '{x}'],
  binom: ['\\binom{${}}{${}}${}', '{n}{k}'],
  dbinom: ['\\dbinom{${}}{${}}${}', '{n}{k}'],
  hat: ['\\hat{${}}${}', '{x}'], bar: ['\\bar{${}}${}', '{x}'], vec: ['\\vec{${}}${}', '{x}'],
  dot: ['\\dot{${}}${}', '{x}'], ddot: ['\\ddot{${}}${}', '{x}'], tilde: ['\\tilde{${}}${}', '{x}'],
  widehat: ['\\widehat{${}}${}', '{xy}'], widetilde: ['\\widetilde{${}}${}', '{xy}'],
  overline: ['\\overline{${}}${}', '{x}'], underline: ['\\underline{${}}${}', '{x}'],
  overrightarrow: ['\\overrightarrow{${}}${}', '{AB}'], overleftarrow: ['\\overleftarrow{${}}${}', '{AB}'],
  overbrace: ['\\overbrace{${}}^{${}}${}', '{…}^{…}'], underbrace: ['\\underbrace{${}}_{${}}${}', '{…}_{…}'],
  overset: ['\\overset{${}}{${}}${}', '{top}{base}'], underset: ['\\underset{${}}{${}}${}', '{bottom}{base}'],
  stackrel: ['\\stackrel{${}}{${}}${}', '{top}{rel}'],
  xrightarrow: ['\\xrightarrow{${}}${}', '{label}'], xleftarrow: ['\\xleftarrow{${}}${}', '{label}'],
  mathbb: ['\\mathbb{${}}${}', '{R}'], mathcal: ['\\mathcal{${}}${}', '{L}'], mathfrak: ['\\mathfrak{${}}${}', '{g}'],
  mathscr: ['\\mathscr{${}}${}', '{F}'], mathrm: ['\\mathrm{${}}${}', '{d}'], mathbf: ['\\mathbf{${}}${}', '{v}'],
  mathit: ['\\mathit{${}}${}', '{x}'], mathsf: ['\\mathsf{${}}${}', '{x}'], mathtt: ['\\mathtt{${}}${}', '{x}'],
  boldsymbol: ['\\boldsymbol{${}}${}', '{\\alpha}'], bm: ['\\bm{${}}${}', '{x}'],
  text: ['\\text{${}}${}', '{…}'], textbf: ['\\textbf{${}}${}', '{…}'], textit: ['\\textit{${}}${}', '{…}'],
  textrm: ['\\textrm{${}}${}', '{…}'], operatorname: ['\\operatorname{${}}${}', '{name}'],
  color: ['\\color{${}}${}', '{red}'], textcolor: ['\\textcolor{${}}{${}}${}', '{red}{x}'],
  colorbox: ['\\colorbox{${}}{${}}${}', '{yellow}{x}'],
  boxed: ['\\boxed{${}}${}', '{x}'], cancel: ['\\cancel{${}}${}', '{x}'], bcancel: ['\\bcancel{${}}${}', '{x}'],
  xcancel: ['\\xcancel{${}}${}', '{x}'], cancelto: ['\\cancelto{${}}{${}}${}', '{0}{x}'],
  ce: ['\\ce{${}}${}', '{H2O}'], pu: ['\\pu{${}}${}', '{1 m/s}'],
  tag: ['\\tag{${}}${}', '{1}'], label: ['\\label{${}}${}', '{eq:…}'],
  hspace: ['\\hspace{${}}${}', '{1em}'], phantom: ['\\phantom{${}}${}', '{x}'],
  substack: ['\\substack{${} \\\\ ${}}${}', '{a \\\\ b}'],
  pmod: ['\\pmod{${}}${}', '{n}'],
  begin: ['', '{env}'],
  newcommand: ['\\newcommand{\\${name}}{${}}${}', '{\\name}{def}'],
  DeclareMathOperator: ['\\DeclareMathOperator{\\${name}}{${}}${}', '{\\op}{text}'],
};

export const ENV_TEMPLATES = {
  matrix: '\t${} & ${} \\\\\n\t${} & ${}',
  pmatrix: '\t${} & ${} \\\\\n\t${} & ${}',
  bmatrix: '\t${} & ${} \\\\\n\t${} & ${}',
  Bmatrix: '\t${} & ${} \\\\\n\t${} & ${}',
  vmatrix: '\t${} & ${} \\\\\n\t${} & ${}',
  Vmatrix: '\t${} & ${} \\\\\n\t${} & ${}',
  smallmatrix: '\t${} & ${} \\\\\n\t${} & ${}',
  cases: '\t${} & \\text{if } ${} \\\\\n\t${} & \\text{otherwise}',
  dcases: '\t${} & \\text{if } ${} \\\\\n\t${} & \\text{otherwise}',
  aligned: '\t${} &= ${} \\\\\n\t&= ${}',
  align: '\t${} &= ${} \\\\\n\t${} &= ${}',
  'align*': '\t${} &= ${} \\\\\n\t${} &= ${}',
  gather: '\t${} \\\\\n\t${}',
  'gather*': '\t${} \\\\\n\t${}',
  gathered: '\t${} \\\\\n\t${}',
  equation: '\t${}',
  'equation*': '\t${}',
  split: '\t${} &= ${} \\\\\n\t&= ${}',
  multline: '\t${} \\\\\n\t${}',
  array: null, // handled specially (needs column spec)
};

export const TEXT_DEFAULT = String.raw`For an incompressible flow with velocity $\mathbf{u}$ and pressure $p$, the momentum equation reads
$$
\rho\left(\frac{\partial \mathbf{u}}{\partial t} + (\mathbf{u}\cdot\nabla)\mathbf{u}\right) = -\nabla p + \mu\nabla^{2}\mathbf{u}
$$
where $\mu$ is the dynamic viscosity and $\nabla\cdot\mathbf{u} = 0$.` +
  '\n\n**Tip:** write text as usual and put math in `$…$` or `$$…$$` — then *Copy text* and paste it into your AI chat.';

export const EXAMPLES = [
  { title: 'Text with math', mode: 'text', tex: TEXT_DEFAULT },
  { title: 'Answer with steps', mode: 'text', tex: String.raw`## Why is the Gaussian integral $\sqrt{\pi}$?

Let $I = \int_{-\infty}^{\infty} e^{-x^2}\,dx$. Square it and switch to polar coordinates:
$$
I^2 = \int_{\mathbb{R}^2} e^{-(x^2+y^2)}\,dx\,dy = \int_0^{2\pi}\!\!\int_0^\infty e^{-r^2}\,r\,dr\,d\theta = \pi
$$
1. The integrand is positive, so $I > 0$.
2. Therefore $I = \sqrt{\pi}$.` },
  { title: 'Navier–Stokes', tex: '\\rho\\left(\\frac{\\partial \\mathbf{u}}{\\partial t} + (\\mathbf{u}\\cdot\\nabla)\\mathbf{u}\\right) = -\\nabla p + \\mu\\nabla^{2}\\mathbf{u} + \\mathbf{f}' },
  { title: 'Gaussian integral', tex: '\\int_{-\\infty}^{\\infty} e^{-x^{2}}\\,\\mathrm{d}x = \\sqrt{\\pi}' },
  { title: 'Euler’s identity', tex: 'e^{i\\pi} + 1 = 0' },
  { title: 'Maxwell’s equations', tex: '\\begin{aligned}\n\t\\nabla \\cdot \\mathbf{E} &= \\frac{\\rho}{\\varepsilon_0} \\\\\n\t\\nabla \\cdot \\mathbf{B} &= 0 \\\\\n\t\\nabla \\times \\mathbf{E} &= -\\frac{\\partial \\mathbf{B}}{\\partial t} \\\\\n\t\\nabla \\times \\mathbf{B} &= \\mu_0\\mathbf{J} + \\mu_0\\varepsilon_0\\frac{\\partial \\mathbf{E}}{\\partial t}\n\\end{aligned}' },
  { title: 'Schrödinger equation', tex: 'i\\hbar\\frac{\\partial}{\\partial t}\\Psi(\\mathbf{r},t) = \\left[-\\frac{\\hbar^{2}}{2m}\\nabla^{2} + V(\\mathbf{r},t)\\right]\\Psi(\\mathbf{r},t)' },
  { title: 'Fourier transform', tex: '\\hat{f}(\\xi) = \\int_{-\\infty}^{\\infty} f(x)\\, e^{-2\\pi i x \\xi}\\,\\mathrm{d}x' },
  { title: 'Taylor series', tex: 'f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}\\,(x-a)^{n}' },
  { title: 'Bayes’ theorem', tex: 'P(A \\mid B) = \\frac{P(B \\mid A)\\,P(A)}{P(B)}' },
  { title: 'Piecewise function', tex: '|x| = \\begin{cases}\n\tx & \\text{if } x \\ge 0 \\\\\n\t-x & \\text{if } x < 0\n\\end{cases}' },
  { title: 'Matrix', tex: '\\mathbf{A} = \\begin{bmatrix}\n\ta_{11} & \\cdots & a_{1n} \\\\\n\t\\vdots & \\ddots & \\vdots \\\\\n\ta_{m1} & \\cdots & a_{mn}\n\\end{bmatrix}' },
  { title: 'Cross-entropy loss', tex: '\\mathcal{L}(\\theta) = -\\frac{1}{N}\\sum_{i=1}^{N}\\sum_{c=1}^{C} y_{i,c}\\,\\log \\hat{y}_{i,c}' },
  { title: 'Numbered system', tex: '\\begin{align}\n\t\\nabla\\cdot\\mathbf{u} &= 0 \\\\\n\t\\frac{\\mathrm{D}\\mathbf{u}}{\\mathrm{D}t} &= -\\frac{1}{\\rho}\\nabla p + \\nu\\nabla^{2}\\mathbf{u}\n\\end{align}' },
  { title: 'Chemistry', tex: '\\ce{CH4 + 2O2 -> CO2 + 2H2O}' },
  { title: 'Golden ratio', tex: '\\varphi = 1 + \\cfrac{1}{1 + \\cfrac{1}{1 + \\cfrac{1}{1 + \\cdots}}}' },
];

/** Names of curated commands (used to prefer common ones in suggestions). */
export function curatedNames() {
  const names = new Set(Object.keys(COMPLETION_TEMPLATES));
  for (const g of PALETTE) for (const it of g.items) {
    const m = /^\\([A-Za-z]+)/.exec(it.insert);
    if (m) names.add(m[1]);
  }
  return names;
}
