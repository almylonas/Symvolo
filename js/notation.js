/* Symvolo — notation registry core.
   Finds the symbols in LaTeX (x, v_0, \alpha, \vec{F}, E_{\text{kin}}), gives each a normalised key
   so that v_{0} and v_0 are the same symbol, tags registered symbols for hover tooltips (\htmlData),
   suggests meanings from the user's own text ("where $v$ is the velocity"), and expands user macros. */
(function () {
'use strict';

const GREEK = new Set('alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa varkappa lambda mu nu xi omicron pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega ell hbar digamma'.split(' '));
const ACCENT = new Set(['vec', 'hat', 'tilde', 'bar', 'overline', 'dot', 'ddot', 'mathbf', 'boldsymbol', 'bm', 'mathcal', 'mathbb', 'mathfrak', 'mathscr', 'mathsf', 'mathit', 'widehat', 'widetilde', 'check', 'breve', 'underline', 'overrightarrow', 'vb', 'vu']);
const ACC_ALIAS = { overline: 'bar', bm: 'boldsymbol', widehat: 'hat', widetilde: 'tilde', vb: 'mathbf', overrightarrow: 'vec' };
// commands whose first n arguments are not mathematics with symbols in them
const SKIP = { text: 1, textrm: 1, textit: 1, textbf: 1, textsf: 1, texttt: 1, textnormal: 1, mbox: 1, operatorname: 1, label: 1, tag: 1, end: 1, color: 1, textcolor: 1, colorbox: 1, fcolorbox: 2, hspace: 1, vspace: 1, mathrm: 1, htmlData: 1, htmlClass: 1, htmlId: 1, htmlStyle: 1, href: 1, url: 1, ref: 1, eqref: 1, kern: 0, rule: 2, mathop: 0, intertext: 1 };
const CONSTS = new Set(['\\pi', '\\hbar']);

// end of the group or single token starting at i (after spaces)
function groupEnd(s, i) {
  while (s[i] === ' ') i++;
  if (s[i] === '{') { let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '{') d++; else if (s[j] === '}' && !--d) return [i, j + 1]; } return [i, s.length]; }
  if (s[i] === '\\') { let j = i + 1; if (/[a-zA-Z]/.test(s[j] || '')) while (/[a-zA-Z]/.test(s[j] || '')) j++; else j++; return [i, j]; }
  return [i, Math.min(i + 1, s.length)];
}
const inner = g => g.startsWith('{') && g.endsWith('}') ? g.slice(1, -1) : g;
// a canonical spelling: no spaces, no braces around single tokens, \text/\mathrm unwrapped
function canon(t) {
  t = String(t || '').trim();
  t = t.replace(/\\(?:text|textrm|mathrm|textnormal|mathit|textit|mbox)\s*\{([^{}]*)\}/g, '$1');
  t = t.replace(/\\[,;:! ]/g, '').replace(/\s+/g, '');
  while (/^\{[^{}]*\}$/.test(t)) t = t.slice(1, -1);
  return t;
}
/* All symbols in a formula: [{ key, s, e }] — s..e is the source span to tag */
function atoms(src) {
  const s = String(src || ''), out = [];
  let i = 0;
  const sub = j => {          // optional subscript after a symbol: returns [canonical, end]
    let k = j; while (s[k] === ' ') k++;
    if (s[k] !== '_') return ['', j];
    const [a, b] = groupEnd(s, k + 1); return [canon(inner(s.slice(a, b))), b];
  };
  const push = (base, a, b) => { const [sb, e] = sub(b); out.push({ key: sb ? `${base}_${sb}` : base, s: a, e }); i = e; };
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\') {
      let j = i + 1; while (/[a-zA-Z]/.test(s[j] || '')) j++;
      if (j === i + 1) { i += 2; continue; }               // \{ \, \\ …
      const name = s.slice(i + 1, j);
      if (GREEK.has(name)) { push('\\' + name, i, j); continue; }
      if (ACCENT.has(name)) {
        const [a, b] = groupEnd(s, j); const arg = canon(inner(s.slice(a, b)));
        if (!arg) { i = b; continue; }
        push(`\\${ACC_ALIAS[name] || name}{${arg}}`, i, b); continue;
      }
      if (name in SKIP) {
        let k = j;
        if (name === 'begin') { const [, b] = groupEnd(s, k); k = b; const env = s.slice(j, b); if (/array|tabular|alignat/.test(env)) { const [, b2] = groupEnd(s, k); k = b2; } i = k; continue; }
        for (let n = 0; n < SKIP[name]; n++) { const [, b] = groupEnd(s, k); k = b; }
        if (name === 'textcolor' || name === 'colorbox') { i = k; continue; }   // their second argument is ordinary maths
        i = k; continue;
      }
      if (name === 'begin') { const [, b] = groupEnd(s, j); i = b; const env = s.slice(j, b); if (/array|tabular|alignat/.test(env)) i = groupEnd(s, i)[1]; continue; }
      i = j; continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      // the d of dx, d\theta, d/dx and d^2 is not a symbol; d alone (d = 5, d_1, ad) is
      if (ch === 'd' && !/[a-zA-Z]/.test(s[i - 1] || '') && /^\s*(?:[a-zA-Z\\^}])/.test(s.slice(i + 1)) && !/^\s*\\(?:cdot|times|quad|qquad|le|ge|neq|approx|to|in)\b/.test(s.slice(i + 1))) { i++; continue; }
      if (ch === 'e' && /^\s*\^/.test(s.slice(i + 1))) { i++; continue; }     // e^x: Euler’s number
      push(ch, i, i + 1); continue;
    }
    i++;
  }
  return out;
}
/* the key of a symbol written by the user, or null if it is not a single symbol */
function key(sym) {
  const s = String(sym || '').trim(); if (!s) return null;
  const a = atoms(s);
  if (a.length === 1 && s.slice(0, a[0].s).trim() === '' && s.slice(a[0].e).trim() === '') return a[0].key;
  const c = canon(s); return c || null;
}
/* tag every registered symbol so the renderer can show what it means */
function wrap(src, map) {
  if (!map || !map.size) return src;
  const a = atoms(src).filter(x => map.has(x.key));
  if (!a.length) return src;
  let out = '', last = 0;
  for (const x of a) { out += src.slice(last, x.s) + `{\\htmlData{nsym=${map.get(x.key)}}{${src.slice(x.s, x.e)}}}`; last = x.e; }
  return out + src.slice(last);
}
/* how often each symbol occurs: Map key → { n, blocks:Set, sample } */
function usage(items) {     // items: [{ id, tex }]
  const m = new Map();
  for (const it of items) for (const x of atoms(it.tex)) {
    if (CONSTS.has(x.key)) continue;
    const u = m.get(x.key) || { n: 0, blocks: new Set(), sample: it.tex.slice(x.s, x.e) };
    u.n++; u.blocks.add(it.id); m.set(x.key, u);
  }
  return m;
}
/* meanings found in the user's own words */
const ART = '(?:the|a|an|die|der|das|den|dem|ein|eine|einen|le|la|les|l\'|un|une|el|los|las|η|ο|το|οι)';
const VERB = '(?:is|are|denotes|denote|stands for|represents|is called|means|ist|sind|bezeichnet|steht für|est|désigne|es|denota|είναι|συμβολίζει)';
function clean(m) {
  m = m.replace(/\s+/g, ' ').trim().replace(/^(?:the|a|an|die|der|das|η|ο|το)\s+/i, '').replace(/\s+(?:and|und|et|y|και|of the|in|at|with)$/i, '').replace(/[,;:]$/, '').trim();
  return m.length >= 2 && m.length <= 70 && !/^\d+$/.test(m) ? m : '';
}
function suggest(texts, maths) {    // texts: [{ id, text }], maths: [{ id, tex }]
  const out = [], seen = new Set();
  const add = (sym, meaning, from, id, extra = {}) => {
    const k = key(sym); if (!k || /\s/.test(k) || k.length > 40) return;
    if (atoms(sym).length !== 1) return;
    const mm = meaning ? clean(meaning) : ''; if (!mm && !extra.value && !extra.units) return;
    const tag = k + '|' + mm.toLowerCase() + '|' + (extra.value || '') + '|' + (extra.units || '');
    if (seen.has(tag)) return; seen.add(tag);
    out.push({ key: k, sym: sym.trim(), meaning: mm, from, id, ...extra });
  };
  const pats = [
    new RegExp(`\\$([^$]{1,40})\\$\\s*,?\\s*${VERB}\\s+(?:${ART}\\s+)?([^.,;:!?\\n$()]{2,70})`, 'gi'),
    new RegExp(`(?:^|[\\s(])${ART}\\s+([A-Za-zÀ-ÿΑ-ωά-ώ][\\wÀ-ÿΑ-ωά-ώ' -]{1,45}?)\\s+\\$([^$]{1,30})\\$`, 'gi'),
    /\$([^$]{1,30})\$\s*\(([^()$\n]{2,50})\)/g,
    /(?:^|\n)\s*(?:[-*•]\s*)?\$([^$]{1,30})\$\s*(?::|—|–|-|=:)\s*([^.;\n$]{2,70})/g,
  ];
  for (const t of texts) {
    const s = t.text || '';
    for (let p = 0; p < pats.length; p++) for (const m of s.matchAll(pats[p])) {
      let [sym, mean] = p === 1 ? [m[2], m[1]] : [m[1], m[2]];
      // "the displacement of the mass $m$": the symbol names the noun right before it
      if (p === 1) mean = mean.split(new RegExp(`\\b${ART}\\s+`, 'i')).pop();
      const u = p === 2 && /^\s*(?:in|units?:?|measured in|en|σε)\s+(.{1,24})$/i.exec(mean);
      if (u) { add(sym, '', m[0].trim().slice(0, 90), t.id, { units: unitTex(u[1]) }); continue; }
      if (p === 1 && /^(?:formula|equation|expression|value|term|function|sum|integral|result|case)$/i.test(mean.trim())) continue;
      add(sym, mean, m[0].trim().slice(0, 90), t.id);
    }
  }
  for (const f of maths) for (const line of String(f.tex).split(/\\\\/)) {
    const m = /^\s*&?\s*([^=:&]{1,30}?)\s*(?::=|\\coloneqq|\\coloneq|\\triangleq|\\stackrel\{\\(?:text|mathrm)\{def\}\}\{=\})\s*&?\s*(.+?)\s*$/.exec(line.replace(/\\(begin|end)\{[a-z*]+\}/g, ''));
    if (m) add(m[1], '', line.trim().slice(0, 90), f.id, { value: m[2].replace(/[,.]$/, '') });
  }
  return out;
}
// "kg", "m/s", "$\mathrm{J}$", "m s^-1" → \mathrm{…}
function unitTex(u) { u = u.trim().replace(/^\$|\$$/g, ''); if (/\\/.test(u)) return u; return `\\mathrm{${u.replace(/\s+/g, '\\,').replace(/\^(-?\d+)/g, '^{$1}')}}`; }
/* user macros: { name: '\\R', n: 0, body: '\\mathbb{R}' } */
function expand(src, macros) {
  if (!macros || !macros.length) return src;
  const list = macros.filter(m => /^\\[a-zA-Z]+$/.test(m.name || ''));
  if (!list.length) return src;
  let s = String(src);
  for (let pass = 0; pass < 8; pass++) {
    let changed = false, out = '', i = 0;
    while (i < s.length) {
      if (s[i] === '\\') {
        let j = i + 1; while (/[a-zA-Z]/.test(s[j] || '')) j++;
        const name = s.slice(i, j), m = j > i + 1 && list.find(x => x.name === name);
        if (m) {
          let k = j; const args = [];
          for (let a = 0; a < (+m.n || 0); a++) { const [g0, g1] = groupEnd(s, k); args.push(inner(s.slice(g0, g1))); k = g1; }
          out += m.body.replace(/#([1-9])/g, (x, d) => args[d - 1] ?? '') + (/[a-zA-Z]$/.test(m.body) && /[a-zA-Z]/.test(s[k] || '') ? ' ' : '');
          i = k; changed = true; continue;
        }
        out += s.slice(i, j === i + 1 ? i + 2 : j); i = j === i + 1 ? i + 2 : j; continue;
      }
      out += s[i++];
    }
    s = out; if (!changed) break;
  }
  return s;
}
const katexMacros = macros => { const o = {}; for (const m of macros || []) if (/^\\[a-zA-Z]+$/.test(m.name || '') && m.body != null) o[m.name] = m.body; return o; };
// for \DeclareRobustCommand / \newcommand in an exported preamble
const preamble = macros => (macros || []).filter(m => /^\\[a-zA-Z]+$/.test(m.name || '')).map(m => `\\DeclareRobustCommand{${m.name}}${+m.n ? `[${+m.n}]` : ''}{${m.body}}`).join('\n');

const KINDS = [
  ['', 'Unspecified', ''], ['real', 'Real number', '\\in\\mathbb{R}'], ['positive', 'Positive', '>0'], ['nonneg', 'Non-negative', '\\ge 0'],
  ['integer', 'Integer', '\\in\\mathbb{Z}'], ['natural', 'Natural number', '\\in\\mathbb{N}'], ['complex', 'Complex number', '\\in\\mathbb{C}'],
  ['constant', 'Constant', ''], ['defined', 'Defined as', ''], ['vector', 'Vector', ''], ['matrix', 'Matrix', ''], ['function', 'Function', ''],
  ['index', 'Index', ''], ['set', 'Set', ''], ['operator', 'Operator', ''],
];

window.SymvoloNotation = { atoms, key, wrap, usage, suggest, expand, katexMacros, preamble, KINDS, canon };
})();
