/* Symvolo — derivation checker.
   Reads formula lines (across several blocks, in reading order), splits them into steps and checks
   each one numerically: both sides are evaluated in complex arithmetic at many random values of
   the variables. Chains "A = B = C" and "= …" continuation lines are checked as identities,
   inequalities at every sample, and equation-solving steps (2x + 3 = 7 → x = 2) by comparing the
   solution sets, so a lost or extraneous solution is reported. Derivatives, integrals (indefinite
   ones by differentiating), sums, products and limits are evaluated numerically. */
(function () {
'use strict';

/* ================= complex arithmetic ================= */
const C = (re, im = 0) => ({ re, im });
const ZERO = C(0), ONE = C(1), IU = C(0, 1), PI = C(Math.PI), EU = C(Math.E);
const add = (a, b) => C(a.re + b.re, a.im + b.im), sub = (a, b) => C(a.re - b.re, a.im - b.im);
const mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const neg = a => C(-a.re, -a.im), scale = (a, k) => C(a.re * k, a.im * k);
const cabs = a => Math.hypot(a.re, a.im);
const fin = a => a && Number.isFinite(a.re) && Number.isFinite(a.im);
const isRealC = a => Math.abs(a.im) <= 1e-9 * Math.max(1, Math.abs(a.re));
const cexp = a => { const r = Math.exp(a.re); return a.im === 0 ? C(r) : C(r * Math.cos(a.im), r * Math.sin(a.im)); };
const clog = a => C(Math.log(cabs(a)), Math.atan2(a.im + 0, a.re));   // + 0 turns −0 into 0: stay on the principal branch
const csqrt = a => { if (a.im === 0) return a.re >= 0 ? C(Math.sqrt(a.re)) : C(0, Math.sqrt(-a.re)); const r = cabs(a); return C(Math.sqrt((r + a.re) / 2), Math.sign(a.im) * Math.sqrt((r - a.re) / 2)); };
function cpow(a, b) {
  if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
    let n = Math.abs(b.re), r = ONE, x = a; while (n) { if (n & 1) r = mul(r, x); x = mul(x, x); n >>= 1; }
    return b.re < 0 ? div(ONE, r) : r;
  }
  if (a.re === 0 && a.im === 0) return b.re > 0 ? ZERO : C(NaN);
  if (a.im === 0 && a.re > 0 && b.im === 0) return C(Math.pow(a.re, b.re));
  return cexp(mul(b, clog(a)));
}
const csin = a => a.im === 0 ? C(Math.sin(a.re)) : C(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im));
const ccos = a => a.im === 0 ? C(Math.cos(a.re)) : C(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im));
const csinh = a => a.im === 0 ? C(Math.sinh(a.re)) : C(Math.sinh(a.re) * Math.cos(a.im), Math.cosh(a.re) * Math.sin(a.im));
const ccosh = a => a.im === 0 ? C(Math.cosh(a.re)) : C(Math.cosh(a.re) * Math.cos(a.im), Math.sinh(a.re) * Math.sin(a.im));
const realIn = (a, lo, hi) => a.im === 0 && a.re >= lo && a.re <= hi;
const casin = a => realIn(a, -1, 1) ? C(Math.asin(a.re)) : mul(neg(IU), clog(add(mul(IU, a), csqrt(sub(ONE, mul(a, a))))));
const cacos = a => realIn(a, -1, 1) ? C(Math.acos(a.re)) : sub(C(Math.PI / 2), casin(a));
const catan = a => a.im === 0 ? C(Math.atan(a.re)) : mul(C(0, .5), sub(clog(sub(ONE, mul(IU, a))), clog(add(ONE, mul(IU, a)))));
const casinh = a => a.im === 0 ? C(Math.asinh(a.re)) : clog(add(a, csqrt(add(mul(a, a), ONE))));
const cacosh = a => realIn(a, 1, Infinity) ? C(Math.acosh(a.re)) : clog(add(a, mul(csqrt(add(a, ONE)), csqrt(sub(a, ONE)))));
const catanh = a => realIn(a, -1, 1) ? C(Math.atanh(a.re)) : scale(sub(clog(add(ONE, a)), clog(sub(ONE, a))), .5);
const LG = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function cgamma(z) {
  if (z.im === 0 && Number.isInteger(z.re) && z.re >= 1 && z.re <= 171) { let r = 1; for (let k = 2; k < z.re; k++) r *= k; return C(r); }
  if (z.re < .5) return div(PI, mul(csin(mul(PI, z)), cgamma(sub(ONE, z))));
  z = sub(z, ONE); let x = C(LG[0]);
  for (let k = 1; k < 9; k++) x = add(x, div(C(LG[k]), add(z, C(k))));
  const t = add(z, C(7.5));
  return mul(mul(C(Math.sqrt(2 * Math.PI)), cpow(t, add(z, C(.5)))), mul(cexp(neg(t)), x));
}
const realOnly = f => a => isRealC(a) ? C(f(a.re)) : C(NaN);
const FN = {
  sin: csin, cos: ccos, tan: a => div(csin(a), ccos(a)), sec: a => div(ONE, ccos(a)), csc: a => div(ONE, csin(a)), cot: a => div(ccos(a), csin(a)),
  sinh: csinh, cosh: ccosh, tanh: a => div(csinh(a), ccosh(a)), coth: a => div(ccosh(a), csinh(a)), sech: a => div(ONE, ccosh(a)), csch: a => div(ONE, csinh(a)),
  arcsin: casin, arccos: cacos, arctan: catan, arcsinh: casinh, arccosh: cacosh, arctanh: catanh,
  arcsec: a => cacos(div(ONE, a)), arccsc: a => casin(div(ONE, a)), arccot: a => catan(div(ONE, a)),
  exp: cexp, ln: clog, log: clog, lg: a => scale(clog(a), 1 / Math.LN10), sqrt: csqrt,
  sgn: realOnly(Math.sign), sign: realOnly(Math.sign), Re: a => C(a.re), Im: a => C(a.im), arg: a => C(Math.atan2(a.im, a.re)),
  gamma: cgamma, erf: realOnly(erf), floor: realOnly(Math.floor), ceil: realOnly(Math.ceil), abs: a => C(cabs(a)),
};
FN.arsinh = FN.arcsinh; FN.arcosh = FN.arccosh; FN.artanh = FN.arctanh; FN.asin = FN.arcsin; FN.acos = FN.arccos; FN.atan = FN.arctan;
const INV = { sin: 'arcsin', cos: 'arccos', tan: 'arctan', sinh: 'arcsinh', cosh: 'arccosh', tanh: 'arctanh', sec: 'arcsec', csc: 'arccsc', cot: 'arccot' };
function erf(x) { // Abramowitz–Stegun 7.1.26 is too coarse; use a series / continued fraction
  const ax = Math.abs(x); let r;
  if (ax < 3) { let s = 0, t = ax, k = 0; while (Math.abs(t) > 1e-17 * Math.abs(s) || k < 3) { s += t / (2 * k + 1); k++; t *= -ax * ax / k; if (k > 200) break; } r = 2 / Math.sqrt(Math.PI) * s; }
  else { let f = 0; for (let k = 60; k >= 1; k--) f = k / 2 / (ax + f); r = 1 - Math.exp(-ax * ax) / Math.sqrt(Math.PI) / (ax + f); }
  return Math.sign(x) * r;
}
const WORDFN = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sinh', 'cosh', 'tanh', 'coth', 'arcsin', 'arccos', 'arctan', 'exp', 'ln', 'log']);
const FNCMD = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sinh', 'cosh', 'tanh', 'coth', 'sech', 'csch', 'arcsin', 'arccos', 'arctan', 'arcsinh', 'arccosh', 'arctanh', 'arsinh', 'arcosh', 'artanh', 'exp', 'ln', 'log', 'lg', 'Re', 'Im', 'arg', 'sgn', 'max', 'min', 'gcd', 'erf']);
const FNLIKE = new Set(['f', 'g', 'h', 'F', 'G', 'H', '\\phi', '\\varphi', '\\psi', '\\Phi', '\\Psi', '\\Gamma']);

/* ================= tokens ================= */
const REL = { '=': 'eq', '<': 'lt', '>': 'gt', '\\lt': 'lt', '\\gt': 'gt', '\\le': 'le', '\\leq': 'le', '\\leqslant': 'le', '\\ge': 'ge', '\\geq': 'ge', '\\geqslant': 'ge', '\\neq': 'ne', '\\ne': 'ne', '\\approx': 'approx', '\\simeq': 'approx', '\\equiv': 'eq', '\\coloneqq': 'def', '\\coloneq': 'def', '\\triangleq': 'def', '\\in': 'in' };
const RELTEX = { eq: '=', lt: '<', gt: '>', le: '\\le', ge: '\\ge', ne: '\\ne', approx: '\\approx', def: '\\coloneqq', in: '\\in' };
const LOGIC = { '\\Rightarrow': 'imp', '\\implies': 'imp', '\\Longrightarrow': 'imp', '\\therefore': 'imp', '\\iff': 'iff', '\\Leftrightarrow': 'iff', '\\Longleftrightarrow': 'iff', '\\Leftarrow': 'rimp', '\\impliedby': 'rimp', '\\Longleftarrow': 'rimp' };
const GREEK = new Set('alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi omicron varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega ell hbar imath jmath'.split(' ').map(x => '\\' + x));
const SPACE = new Set(['\\,', '\\;', '\\:', '\\!', '\\ ', '\\>', '\\displaystyle', '\\textstyle', '\\scriptstyle', '\\limits', '\\nolimits', '\\mathstrut', '\\strut', '\\nonumber', '\\notag', '\\middle', '\\phantom', '\\hfill', '\\enspace', '\\thinspace']);
const SIZE = new Set(['\\big', '\\Big', '\\bigg', '\\Bigg', '\\bigl', '\\bigr', '\\Bigl', '\\Bigr', '\\biggl', '\\biggr', '\\Biggl', '\\Biggr', '\\bigm', '\\Bigm']);
const TEXTCMD = new Set(['\\text', '\\textrm', '\\textnormal', '\\mbox', '\\textit', '\\textbf', '\\mathrm{\\ }', '\\textsf', '\\texttt', '\\intertext']);
const NAMEACC = new Set(['\\vec', '\\hat', '\\tilde', '\\dot', '\\ddot', '\\mathbf', '\\boldsymbol', '\\bm', '\\mathcal', '\\mathbb', '\\mathfrak', '\\mathscr', '\\widehat', '\\widetilde', '\\check', '\\breve', '\\underline']);
const DELIM = { '(': '(', ')': ')', '[': '[', ']': ']', '\\{': '{', '\\}': '{', '\\lbrace': '{', '\\rbrace': '{', '|': '|', '\\|': '|', '\\vert': '|', '\\lvert': '|', '\\rvert': '|', '\\Vert': '|', '\\lVert': '|', '\\rVert': '|', '.': '.', '\\langle': '<', '\\rangle': '<', '\\lfloor': 'floor', '\\rfloor': 'floor', '\\lceil': 'ceil', '\\rceil': 'ceil', '/': '/' };
const UNI = [[/−/g, '-'], [/[·⋅]/g, '\\cdot '], [/×/g, '\\times '], [/≤/g, '\\le '], [/≥/g, '\\ge '], [/≠/g, '\\ne '], [/≈/g, '\\approx '], [/π/g, '\\pi '], [/∞/g, '\\infty '], [/⇒/g, '\\Rightarrow '], [/⇔/g, '\\iff '], [/→/g, '\\to '], [/√/g, '\\sqrt '], [/∫/g, '\\int '], [/∑/g, '\\sum '], [/θ/g, '\\theta '], [/α/g, '\\alpha '], [/β/g, '\\beta '], [/\{,\}/g, '.']];

class PErr extends Error {}
class Unsup extends Error {}

function tokenize(src, base = 0) {
  const s = src, out = []; let i = 0;
  const push = (t, v, a, b, x) => out.push(Object.assign({ t, v, s: a + base, e: b + base }, x || {}));
  const readCmd = () => { let j = i + 1; if (/[a-zA-Z]/.test(s[j] || '')) { while (/[a-zA-Z]/.test(s[j] || '')) j++; } else j++; const c = s.slice(i, j); i = j; return c; };
  const ws = () => { while (/\s/.test(s[i] || '')) i++; };
  const group = () => { ws(); if (s[i] === '{') { let d = 0, j = i; for (; j < s.length; j++) { if (s[j] === '\\') { j++; continue; } if (s[j] === '{') d++; else if (s[j] === '}' && !--d) break; } const r = { raw: s.slice(i + 1, j), at: i + 1 }; i = j + 1; return r; } if (s[i] === '\\') { const at = i; return { raw: readCmd(), at }; } const at = i; return { raw: s[i++] || '', at }; };
  const delim = () => { ws(); if (s[i] === '\\') return readCmd(); return s[i++]; };
  while (i < s.length) {
    const ch = s[i], a = i;
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '\\') {
      const c = readCmd();
      if (SPACE.has(c) || SIZE.has(c)) continue;
      if (c === '\\quad' || c === '\\qquad') { push('sep', 'quad', a, i); continue; }
      if (c === '\\left' || c === '\\right') { const d = delim(); const k = DELIM[d]; if (!k) throw new PErr(`Unknown delimiter ${d}`); push(c === '\\left' ? 'open' : 'close', k, a, i, { lr: true }); continue; }
      if (TEXTCMD.has(c)) { const g = group(); push('text', g.raw.trim(), a, i); continue; }
      if (c === '\\tag' || c === '\\label' || c === '\\phantom' || c === '\\hphantom' || c === '\\vphantom') { group(); continue; }
      if (c === '\\begin' || c === '\\end') { const g = group(); if (/^(aligned|align\*?|gathered|gather\*?|split|equation\*?|alignat\*?|alignedat|multline\*?|flalign\*?|eqnarray\*?)$/.test(g.raw.trim())) { if (/alignat|alignedat/.test(g.raw)) group(); continue; } throw new Unsup(`a ${g.raw} environment`); }
      if (c === '\\mathrm' || c === '\\mathit' || c === '\\mathsf' || c === '\\mathtt' || c === '\\mathnormal' || c === '\\rm') {
        const g = group(), r = g.raw.replace(/\s+/g, '');
        if (r === 'd') push('id', 'd', a, i, { diff: true }); else if (r === 'e' || r === 'i') push('id', r, a, i);
        else if (FNCMD.has(r)) push('fn', r, a, i); else if (r.length === 1) push('id', r, a, i); else push('id', `\\mathrm{${r}}`, a, i);
        continue;
      }
      if (c === '\\operatorname') { const g = group(), r = g.raw.replace(/\s+/g, '').replace(/\*$/, ''); push(FNCMD.has(r) || FN[r] ? 'fn' : 'ufn', r, a, i); continue; }
      if (c === '\\overline' || c === '\\bar') { const g = group(), r = g.raw.trim(); if (/^(\\[a-zA-Z]+|[a-zA-Z])$/.test(r)) push('id', `\\bar{${r}}`, a, i); else { push('cmd', 'conj', a, i); push('lb', '{', g.at, g.at); out.push(...tokenize(r, base + g.at)); push('rb', '}', i, i); } continue; }
      if (NAMEACC.has(c)) { const g = group(); push('id', `${c}{${g.raw.trim()}}`, a, i); continue; }
      if (c === '\\overset' || c === '\\stackrel' || c === '\\underset') { const note = group(), r = group().raw.trim(); const rel = REL[r] || (r === '=' ? 'eq' : null); if (rel) push('rel', rel, a, i, { note: note.raw }); else if (LOGIC[r]) push('logic', LOGIC[r], a, i); else throw new Unsup(`${c}`); continue; }
      if (c === '\\frac' || c === '\\dfrac' || c === '\\tfrac' || c === '\\cfrac') { push('cmd', 'frac', a, i); continue; }
      if (c === '\\sqrt') { push('cmd', 'sqrt', a, i); continue; }
      if (c === '\\binom' || c === '\\dbinom' || c === '\\tbinom') { push('cmd', 'binom', a, i); continue; }
      if (c === '\\sum' || c === '\\prod') { push('cmd', c.slice(1), a, i); continue; }
      if (c === '\\int') { push('cmd', 'int', a, i); continue; }
      if (c === '\\lim') { push('cmd', 'lim', a, i); continue; }
      if (c === '\\iint' || c === '\\iiint' || c === '\\oint') throw new Unsup(c);
      if (FNCMD.has(c.slice(1))) { push('fn', c.slice(1), a, i); continue; }
      if (c === '\\pi' || c === '\\infty' || GREEK.has(c)) { push('id', c, a, i); continue; }
      if (c === '\\partial') { push('partial', c, a, i); continue; }
      if (c === '\\cdot' || c === '\\times' || c === '\\ast' || c === '\\cdotp') { push('op', '*', a, i); continue; }
      if (c === '\\div') { push('op', '/', a, i); continue; }
      if (c === '\\pm' || c === '\\mp') { push('op', c.slice(1), a, i); continue; }
      if (REL[c]) { push('rel', REL[c], a, i); continue; }
      if (LOGIC[c]) { push('logic', LOGIC[c], a, i); continue; }
      if (c === '\\to' || c === '\\rightarrow' || c === '\\longrightarrow') { push('to', c, a, i); continue; }
      if (c === '\\lfloor' || c === '\\lceil' || c === '\\langle' || c === '\\lvert' || c === '\\lVert') { push('open', DELIM[c], a, i); continue; }
      if (c === '\\rfloor' || c === '\\rceil' || c === '\\rangle' || c === '\\rvert' || c === '\\rVert') { push('close', DELIM[c], a, i); continue; }
      if (c === '\\{' || c === '\\lbrace') { push('open', '{', a, i); continue; }
      if (c === '\\}' || c === '\\rbrace') { push('close', '{', a, i); continue; }
      if (c === '\\|' || c === '\\vert' || c === '\\Vert') { push('bar', '|', a, i); continue; }
      if (c === '\\cdots' || c === '\\ldots' || c === '\\dots' || c === '\\dotsb' || c === '\\dotsc' || c === '\\vdots') throw new Unsup('dots (…)');
      if (c === '\\prime') { push("'", "'", a, i); continue; }
      if (c === '\\circ') { push('id', '\\circ', a, i); continue; }
      if (c === '\\%') { push('pct', '%', a, i); continue; }
      if (c === '\\lor' || c === '\\vee') { push('text', 'or', a, i); continue; }
      if (c === '\\land' || c === '\\wedge' || c === '\\&') { push('text', 'and', a, i); continue; }
      if (c === '\\\\') { push('sep', 'quad', a, i); continue; }
      throw new Unsup(c);
    }
    if (/[0-9.]/.test(ch)) { const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) { i++; continue; } i += m[0].length; push('num', m[0], a, i); continue; }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i; while (/[a-zA-Z]/.test(s[j] || '')) j++;
      const w = s.slice(i, j);
      const fw = [...WORDFN].filter(f => w.startsWith(f)).sort((x, y) => y.length - x.length)[0];
      if (fw && (w === fw || w.length > 3)) { push('fn', fw, a, i + fw.length); i += fw.length; continue; }
      push('id', ch, a, i + 1); i++; continue;
    }
    i++;
    if (ch === '+' || ch === '-') push('op', ch, a, i);
    else if (ch === '*') push('op', '*', a, i);
    else if (ch === '/') push('op', '/', a, i);
    else if (ch === '^' || ch === '_' || ch === '!' || ch === "'") push(ch, ch, a, i);
    else if (ch === ',') push('comma', ',', a, i);
    else if (ch === ';') push('sep', ';', a, i);
    else if (ch === '(' || ch === '[') push('open', ch, a, i);
    else if (ch === ')' || ch === ']') push('close', ch, a, i);
    else if (ch === '{') push('lb', '{', a, i);
    else if (ch === '}') push('rb', '}', a, i);
    else if (ch === '|') push('bar', '|', a, i);
    else if (ch === '=') push('rel', 'eq', a, i);
    else if (ch === '<') push('rel', 'lt', a, i);
    else if (ch === '>') push('rel', 'gt', a, i);
    else if (ch === ':') { if (s[i] === '=') { i++; push('rel', 'def', a, i); } else push('sep', ':', a, i); }
    else if (ch === '&' || ch === '~') { /* alignment, spacing */ }
    else if (ch === '%') push('pct', '%', a, i);
    else throw new PErr(`Unexpected “${ch}”`);
  }
  return out;
}

/* ================= parser ================= */
const num = v => ({ k: 'num', v: typeof v === 'number' ? C(v) : v });
const mulOf = fs => fs.length === 1 ? fs[0] : { k: 'mul', a: fs, inv: fs.map(() => false) };
class Parser {
  constructor(T, ctx, diff) { this.T = T; this.i = 0; this.ctx = ctx; this.absD = 0; this.diff = diff || []; }
  peek(k = 0) { return this.T[this.i + k]; }
  next() { return this.T[this.i++]; }
  is(t, v, k = 0) { const x = this.T[this.i + k]; return !!x && x.t === t && (v === undefined || x.v === v); }
  expect(t, v) { if (!this.is(t, v)) throw new PErr(this.peek() ? `Expected ${v || t} before “${this.peek().v}”` : `Missing ${v || t}`); return this.next(); }
  sub(T) { return new Parser(T, this.ctx, this.diff); }
  all() { const e = this.sum(); if (this.i < this.T.length) throw new PErr(`Could not read “${this.peek().v}” here`); return e; }
  sum() {
    const a = [], s = [];
    let sg = 1;
    if (this.is('op', '+')) this.next(); else if (this.is('op', '-')) { this.next(); sg = -1; } else if (this.is('op', 'pm')) { this.next(); sg = 'pm'; } else if (this.is('op', 'mp')) { this.next(); sg = 'mp'; }
    a.push(this.product()); s.push(sg);
    for (;;) {
      const t = this.peek(); if (!t || t.t !== 'op' || t.v === '*' || t.v === '/') break;
      this.next(); s.push(t.v === '+' ? 1 : t.v === '-' ? -1 : t.v); a.push(this.product());
    }
    return a.length === 1 && s[0] === 1 ? a[0] : { k: 'add', a, s };
  }
  stopDiff(k = 0) { const t = this.peek(k), n = this.peek(k + 1); return this.diff.length > 0 && t && t.t === 'id' && t.v === 'd' && n && n.t === 'id' && n.v !== 'd'; }
  startsFactor(t) {
    if (!t) return false;
    if (t.t === 'num' || t.t === 'id' || t.t === 'fn' || t.t === 'ufn' || t.t === 'cmd' || t.t === 'lb' || t.t === 'open' || t.t === 'partial') return true;
    if (t.t === 'bar') return this.absD === 0;
    return false;
  }
  product() {
    const fs = [this.power()], inv = [false];
    for (;;) {
      const t = this.peek(); if (!t) break;
      if (t.t === 'op' && t.v === '*') { this.next(); fs.push(this.power()); inv.push(false); continue; }
      if (t.t === 'op' && t.v === '/') { this.next(); fs.push(this.power()); inv.push(true); continue; }
      if (this.stopDiff()) break;
      if (t.t === 'bar' && this.absD === 0 && (this.is('_', undefined, 1) || this.is('^', undefined, 1))) {
        this.next(); const sc = this.scripts(); if (!sc.lo || !sc.hi) throw new PErr('An evaluation bar needs both limits');
        const e = fs.length === 1 ? fs[0] : { k: 'mul', a: fs.slice(), inv: inv.slice() };
        fs.length = 0; inv.length = 0; fs.push({ k: 'evb', e, lo: sc.lo, hi: sc.hi }); inv.push(false); continue;
      }
      if (this.startsFactor(t)) { fs.push(this.power()); inv.push(false); continue; }
      break;
    }
    return fs.length === 1 && !inv[0] ? fs[0] : { k: 'mul', a: fs, inv };
  }
  power() {
    if (this.is('op', '-')) { this.next(); return { k: 'neg', a: this.power() }; }
    if (this.is('op', '+')) { this.next(); return this.power(); }
    let b = this.primary();
    for (;;) {
      if (this.is('^')) {
        this.next();
        if (this.is('id', '\\circ')) { this.next(); b = { k: 'mul', a: [b, num(Math.PI / 180)], inv: [false, false] }; continue; }
        b = { k: 'pow', b, e: this.scriptArg() }; continue;
      }
      if (this.is('!')) { this.next(); b = { k: 'fact', a: b }; continue; }
      if (this.is('pct')) { this.next(); b = { k: 'mul', a: [b, num(.01)], inv: [false, false] }; continue; }
      break;
    }
    return b;
  }
  groupToks() {
    const t = this.peek(); if (!t) throw new PErr('Missing argument');
    if (t.t === 'lb') { this.next(); const out = []; let d = 1; for (;;) { const x = this.next(); if (!x) throw new PErr('Missing }'); if (x.t === 'lb') d++; else if (x.t === 'rb' && !--d) break; out.push(x); } return out; }
    if (t.t === 'num' && t.v.length > 1) { this.T[this.i] = { ...t, v: t.v.slice(1), s: t.s + 1 }; return [{ ...t, v: t.v[0], e: t.s + 1 }]; }
    this.next(); return [t];
  }
  scriptArg() {
    const t = this.peek(); if (!t) throw new PErr('Missing exponent');
    if (t.t === 'lb') return this.sub(this.groupToks()).all();
    if (t.t === 'num') return this.sub(this.groupToks()).all();
    if (t.t === 'op' && (t.v === '-' || t.v === '+')) { this.next(); const a = this.scriptArg(); return t.v === '-' ? { k: 'neg', a } : a; }
    if (t.t === 'id') { this.next(); return { k: 'var', n: t.v }; }
    return this.primary();
  }
  scripts() { const r = {}; for (;;) { if (this.is('_') && !r.lo) { this.next(); r.lo = this.scriptArg(); continue; } if (this.is('^') && !r.hi) { this.next(); r.hi = this.scriptArg(); continue; } break; } return r; }
  args() {
    this.expect('open'); const a = [this.sum()];
    while (this.is('comma')) { this.next(); a.push(this.sum()); }
    if (!this.is('close')) throw new PErr('Missing )'); this.next(); return a;
  }
  idName(t) {
    let name = t.v;
    if (this.is('_')) { this.next(); const g = this.groupToks(); name += '_' + g.map(x => x.v).join(''); }
    return name;
  }
  fnArg() {
    const fs = [this.power()];
    for (;;) {
      const t = this.peek(); if (!t || this.stopDiff()) break;
      if (t.t === 'fn' || t.t === 'open' || t.t === 'bar' || (t.t === 'cmd' && t.v !== 'frac' && t.v !== 'sqrt')) break;
      if (t.t === 'cmd' && t.v === 'frac' && this.derivAhead()) break;
      if (!this.startsFactor(t)) break;
      fs.push(this.power());
    }
    return mulOf(fs);
  }
  derivAhead() { const save = this.i; try { this.next(); const n = this.groupToks(), d = this.groupToks(); return !!derivPattern(n, d); } catch { return false; } finally { this.i = save; } }
  primary() {
    const t = this.next(); if (!t) throw new PErr('Something is missing at the end');
    const ctx = this.ctx;
    switch (t.t) {
      case 'num': return num(parseFloat(t.v));
      case 'id': {
        if (t.v === 'd' && this.diff.length) throw new PErr('Unexpected d');
        let name = this.idName(t), primes = 0;
        while (this.is("'")) { this.next(); primes++; }
        const def = ctx.defs.get(name);
        if ((def?.params || FNLIKE.has(name)) && this.is('open', '(')) {
          const a = this.args();
          if (name === '\\Gamma' && !def) return { k: 'fn', f: 'gamma', a };
          return { k: 'call', n: name, a, d: primes };
        }
        if (primes) name += "'".repeat(primes);
        ctx.disp.has(name) || ctx.disp.set(name, ctx.src.slice(t.s, this.T[this.i - 1].e));
        return { k: 'var', n: name };
      }
      case 'fn': case 'ufn': {
        const f = t.v; let base = null, pw = null;
        for (;;) { if (this.is('_') && !base) { this.next(); base = this.scriptArg(); continue; } if (this.is('^') && !pw) { this.next(); pw = this.scriptArg(); continue; } break; }
        const a = this.is('open', '(') ? this.args() : [this.fnArg()];
        let node = t.t === 'ufn' ? { k: 'call', n: f, a, d: 0 } : { k: 'fn', f, a, base };
        if (pw) { const m = constVal(pw); if (m && Math.abs(m.re + 1) < 1e-12 && m.im === 0 && INV[f]) node = { k: 'fn', f: INV[f], a }; else node = { k: 'pow', b: node, e: pw }; }
        return node;
      }
      case 'cmd': return this.command(t);
      case 'lb': { const e = this.sum(); this.expect('rb'); return e; }
      case 'open': {
        const e = this.sum(); const c = this.next();
        if (!c || c.t !== 'close') throw new PErr(`Missing closing bracket for “${t.v}”`);
        let node = t.v === '|' || (c.v === '|' && t.v === '|') ? { k: 'abs', a: e } : t.v === 'floor' ? { k: 'fn', f: 'floor', a: [e] } : t.v === 'ceil' ? { k: 'fn', f: 'ceil', a: [e] } : e;
        if ((c.v === ']' || (c.v === '|' && t.v === '.')) && (this.is('_') || (this.is('^') && this.scriptThenSub()))) {
          const sc = this.scripts(); if (!sc.lo || !sc.hi) throw new PErr('An evaluation bar needs both limits');
          node = { k: 'evb', e, lo: sc.lo, hi: sc.hi };
        }
        return node;
      }
      case 'bar': { this.absD++; const e = this.sum(); this.expect('bar'); this.absD--; return { k: 'abs', a: e }; }
      case 'partial': throw new PErr('A ∂ outside a derivative');
      default: throw new PErr(`Could not read “${t.v}”`);
    }
  }
  scriptThenSub() { const save = this.i; try { this.next(); this.groupToks(); return this.is('_'); } catch { return false; } finally { this.i = save; } }
  command(t) {
    const ctx = this.ctx;
    switch (t.v) {
      case 'frac': {
        let n = this.groupToks(); const d = this.groupToks();
        const dp = derivPattern(n, d);
        if (dp) {
          const operand = dp.rest.length ? this.sub(dp.rest).all() : this.product();
          let node = operand;
          for (const o of dp.ops.slice().reverse()) node = { k: 'D', v: o.v, n: o.n, e: node };
          return node;
        }
        if (this.diff.length && n.length >= 2 && n.at(-2).t === 'id' && n.at(-2).v === 'd' && n.at(-1).t === 'id') {
          this.diff.at(-1).v = n.at(-1).v; n = n.slice(0, -2);
        }
        const N = n.length ? new Parser(n, ctx).all() : num(1), D = new Parser(d, ctx).all();
        return { k: 'mul', a: [N, D], inv: [false, true] };
      }
      case 'sqrt': {
        let idx = null;
        if (this.is('open', '[')) { this.next(); const T = []; let d = 1; for (;;) { const x = this.next(); if (!x) throw new PErr('Missing ]'); if (x.t === 'open') d++; if (x.t === 'close' && !--d) break; T.push(x); } idx = new Parser(T, ctx).all(); }
        const a = this.sub(this.groupToks()).all();
        return idx ? { k: 'root', n: idx, a } : { k: 'fn', f: 'sqrt', a: [a] };
      }
      case 'binom': { const n = this.sub(this.groupToks()).all(), k = this.sub(this.groupToks()).all(); return { k: 'binom', n, kk: k }; }
      case 'conj': return { k: 'conj', a: this.sub(this.groupToks()).all() };
      case 'sum': case 'prod': {
        let v = null, lo = null, hi = null;
        for (;;) {
          if (this.is('_') && !v) {
            this.next(); const g = this.groupToks(); const eq = g.findIndex(x => x.t === 'rel' && x.v === 'eq');
            if (eq < 1) throw new Unsup(`a ${t.v === 'sum' ? 'sum' : 'product'} without a range like k=1`);
            v = g.slice(0, eq).map(x => x.v).join(''); if (g[1]?.t === '_') v = g[0].v + '_' + g.slice(2, eq).map(x => x.v).join('');
            lo = new Parser(g.slice(eq + 1), ctx).all(); continue;
          }
          if (this.is('^') && !hi) { this.next(); hi = this.scriptArg(); continue; }
          break;
        }
        if (!v || !hi) throw new Unsup(`a ${t.v === 'sum' ? 'sum' : 'product'} without both limits`);
        const e = this.product();
        return { k: 'sum', prod: t.v === 'prod', v, lo, hi, e };
      }
      case 'int': {
        const sc = this.scripts();
        const frame = { v: null }; this.diff.push(frame);
        let e;
        try {
          e = this.stopDiff() ? num(1) : this.sum();
          if (this.stopDiff()) { this.next(); const vt = this.next(); frame.v = vt.v; if (this.is('_')) { this.next(); frame.v += '_' + this.groupToks().map(x => x.v).join(''); } }
        } finally { this.diff.pop(); }
        if (!frame.v) throw new PErr('This integral has no dx');
        if ((sc.lo == null) !== (sc.hi == null)) throw new PErr('An integral needs both limits or none');
        return { k: 'int', v: frame.v, lo: sc.lo, hi: sc.hi, e };
      }
      case 'lim': {
        if (!this.is('_')) throw new PErr('A limit needs x \\to a');
        this.next(); const g = this.groupToks(); const to = g.findIndex(x => x.t === 'to');
        if (to < 1) throw new PErr('A limit needs x \\to a');
        const v = g.slice(0, to).map(x => x.v).join('');
        let rest = g.slice(to + 1), side = 0;
        const L = rest.length;
        if (L >= 2 && rest[L - 2].t === '^' && rest[L - 1].t === 'op') { side = rest[L - 1].v === '+' ? 1 : -1; rest = rest.slice(0, -2); }
        else if (L >= 4 && rest[L - 4].t === '^' && rest[L - 3].t === 'lb' && rest[L - 2].t === 'op' && rest[L - 1].t === 'rb') { side = rest[L - 2].v === '+' ? 1 : -1; rest = rest.slice(0, -4); }
        const a = new Parser(rest, ctx).all();
        return { k: 'lim', v, to: a, side, e: this.product() };
      }
      default: throw new PErr(`Could not read ${t.v}`);
    }
  }
}
// d/dx, d^2/dx^2, ∂/∂x ∂y, dy/dx: returns { ops: [{v, n}], rest } or null
function derivPattern(n, d) {
  const isD = x => x && ((x.t === 'id' && x.v === 'd') || x.t === 'partial');
  if (!isD(n[0])) return null;
  let i = 1, total = 1;
  if (n[i]?.t === '^') { const o = n[i + 1]; if (!o || o.t !== 'num') return null; total = +o.v; i += 2; }
  const rest = n.slice(i);
  const ops = []; let j = 0;
  while (j < d.length) {
    if (!isD(d[j])) return null; j++;
    const v = d[j]; if (!v || v.t !== 'id' || v.v === 'd') return null; let name = v.v; j++;
    if (d[j]?.t === '_') { const g = d[j + 1]; if (!g) return null; if (g.t === 'lb') { let k = j + 2; const parts = []; while (k < d.length && d[k].t !== 'rb') parts.push(d[k++].v); name += '_' + parts.join(''); j = k + 1; } else { name += '_' + g.v; j += 2; } }
    let o = 1; if (d[j]?.t === '^') { const p = d[j + 1]; if (!p || p.t !== 'num') return null; o = +p.v; j += 2; }
    ops.push({ v: name, n: o });
  }
  if (!ops.length || ops.reduce((s, o) => s + o.n, 0) !== total) return null;
  return { ops, rest };
}
function constVal(n) { try { return ev(n, Object.create(null), { defs: new Map(), fns: new Map() }); } catch { return null; } }

/* ================= evaluation ================= */
const CONST = { '\\pi': PI, e: EU, i: IU, '\\infty': C(Infinity), '\\imath': IU };
const child = (env, o) => Object.assign(Object.create(env), o);
function lookup(name, env, X) {
  const v = env[name]; if (v !== undefined) return v;
  const def = X.defs.get(name);
  const pm = /^(.*?)('+)$/.exec(name);
  if (!def && pm && X.defs.get(pm[1]) && !X.defs.get(pm[1]).params) {
    const body = X.defs.get(pm[1]).body, fv = [...freeVars(body, X)];
    if (fv.length !== 1) throw new PErr(`${name}: ${pm[1]} must depend on one variable`);
    return nderiv(t => ev(body, child(env, { [fv[0]]: t }), X), lookup(fv[0], env, X), pm[2].length);
  }
  if (def && !def.params) { if ((X.depth = (X.depth || 0) + 1) > 40) throw new PErr(`${name} is defined in terms of itself`); try { return ev(def.body, env, X); } finally { X.depth--; } }
  if (CONST[name]) return CONST[name];
  throw new PErr(`No value for ${name}`);
}
function nderiv(f, x, n) {
  if (n === 0) return f(x);
  if (n === 1) {
    const h = 1e-3 * Math.max(1, cabs(x));
    const D = h => scale(sub(f(add(x, C(h))), f(sub(x, C(h)))), 1 / (2 * h));
    const a = D(h), b = D(h / 2); return C((4 * b.re - a.re) / 3, (4 * b.im - a.im) / 3);
  }
  if (n === 2) {
    const h = 1e-2 * Math.max(1, cabs(x)), f0 = f(x);
    const S = h => { const p = f(add(x, C(h))), m = f(sub(x, C(h))); return C((p.re - 2 * f0.re + m.re) / (h * h), (p.im - 2 * f0.im + m.im) / (h * h)); };
    const a = S(h), b = S(h / 2); return C((4 * b.re - a.re) / 3, (4 * b.im - a.im) / 3);
  }
  return nderiv(t => nderiv(f, t, n - 1), x, 1);
}
// tanh–sinh quadrature on [a, b] (finite), with refinement
function quadFinite(f, a, b) {
  if (a === b) return ZERO;
  const c = (a + b) / 2, hw = (b - a) / 2;
  const level = h => {
    let s = ZERO; const N = Math.ceil(3.2 / h);
    for (let k = -N; k <= N; k++) {
      const t = k * h, u = Math.PI / 2 * Math.sinh(t), ch = Math.cosh(u);
      const w = Math.PI / 2 * Math.cosh(t) / (ch * ch);
      const om = 1 / (Math.exp(2 * Math.abs(u)) + 1) * 2;     // 1 − |tanh u|
      const x = t >= 0 ? b - hw * om : a + hw * om;
      if (x <= Math.min(a, b) && hw > 0 || x >= Math.max(a, b) && hw > 0) continue;
      if (x === a || x === b) continue;
      const y = f(x); if (!fin(y)) { if (w * hw < 1e-14) continue; return C(NaN); }
      s = add(s, scale(y, w));
    }
    return scale(s, h * hw);
  };
  let prev = level(1 / 4), cur = level(1 / 8);
  for (let h = 1 / 16; h >= 1 / 64; h /= 2) {
    if (!fin(cur)) return cur;
    if (cabs(sub(cur, prev)) <= 1e-11 * Math.max(1, cabs(cur))) return cur;
    prev = cur; cur = level(h);
  }
  return cur;
}
function quad(f, a, b) {
  if (a > b) return neg(quad(f, b, a));
  if (a === -Infinity && b === Infinity) return add(quad(f, -Infinity, 0), quad(f, 0, Infinity));
  if (b === Infinity) return quadFinite(s => scale(f(a + s / (1 - s)), 1 / ((1 - s) * (1 - s))), 0, 1);
  if (a === -Infinity) return quadFinite(s => scale(f(b - s / (1 - s)), 1 / ((1 - s) * (1 - s))), 0, 1);
  return quadFinite(f, a, b);
}
function sumInf(term, lo) {
  let S = ZERO, k = lo, small = 0, t1000 = null, t; const T = [], marks = [1000, 2000, 4000];
  for (let n = 1; n <= 4000; n++, k++) {
    t = term(k); if (!fin(t)) return C(NaN);
    if (n === 1000) t1000 = cabs(t);
    S = add(S, t);
    if (cabs(t) < 1e-17 * Math.max(1, cabs(S))) { if (++small > 30 && n > 40) return S; } else small = 0;
    if (marks.includes(n)) { const t1 = term(k + 1); T.push(add(S, scale(t1, .5))); }
  }
  if (cabs(t) > 1e-12 && cabs(t) >= .5 * t1000) return C(NaN);      // terms don’t shrink: diverges
  const [a, b, c] = T, d1 = sub(b, a), d2 = sub(c, b);
  if (cabs(d1) < 1e-15 * Math.max(1, cabs(c))) return c;
  const r = div(d2, d1); if (cabs(r) > .9) return C(NaN);
  return add(c, div(mul(d2, r), sub(ONE, r)));
}
function randFn(name, X) {
  if (X.fns.has(name)) return X.fns.get(name);
  let h = 2166136261; for (const ch of name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = mulberry(h >>> 0), c = Array.from({ length: 8 }, () => .4 + r());
  const g = z => add(add(scale(csin(add(scale(z, c[0]), C(c[1]))), c[2]), scale(cexp(scale(z, c[3] / 2)), c[4])), scale(mul(z, z), c[5] / 3));
  const f = args => args.length === 1 ? g(args[0]) : args.reduce((s, z, i) => add(s, g(scale(z, 1 + i * .37))), scale(mul(args[0], args[1]), c[6]));
  X.fns.set(name, f); return f;
}
function toInt(z, what) { if (!isRealC(z) || Math.abs(z.re - Math.round(z.re)) > 1e-9) throw new PErr(`${what} must be a whole number`); return Math.round(z.re); }
function ev(n, env, X) {
  switch (n.k) {
    case 'num': return n.v;
    case 'var': return lookup(n.n, env, X);
    case 'add': {
      let s = ZERO;
      for (let j = 0; j < n.a.length; j++) {
        const sg = n.s[j], v = ev(n.a[j], env, X);
        const k = sg === 'pm' ? (env.$pm ?? 1) : sg === 'mp' ? -(env.$pm ?? 1) : sg;
        s = k === 1 ? add(s, v) : sub(s, v);
      }
      return s;
    }
    case 'mul': { let p = ONE; for (let j = 0; j < n.a.length; j++) { const v = ev(n.a[j], env, X); p = n.inv[j] ? div(p, v) : mul(p, v); } return p; }
    case 'neg': return neg(ev(n.a, env, X));
    case 'pow': {
      if (n.b.k === 'var' && n.b.n === 'e' && env.e === undefined && !X.defs.has('e')) return cexp(ev(n.e, env, X));
      return cpow(ev(n.b, env, X), ev(n.e, env, X));
    }
    case 'fn': {
      if (n.f === 'max' || n.f === 'min' || n.f === 'gcd') {
        const vs = n.a.map(a => ev(a, env, X)); if (!vs.every(isRealC)) return C(NaN);
        if (n.f === 'gcd') { const g = (a, b) => b ? g(b, a % b) : Math.abs(a); return C(vs.map(v => toInt(v, 'gcd')).reduce(g)); }
        return C(Math[n.f](...vs.map(v => v.re)));
      }
      const f = FN[n.f]; if (!f) throw new Unsup(`\\${n.f}`);
      const v = f(ev(n.a[0], env, X));
      return n.base ? div(v, clog(ev(n.base, env, X))) : v;
    }
    case 'call': {
      const args = n.a.map(a => ev(a, env, X)), def = X.defs.get(n.n);
      const at = def?.params ? (as => { if (as.length !== def.params.length) throw new PErr(`${n.n} takes ${def.params.length} argument(s)`); const o = {}; def.params.forEach((p, i) => o[p] = as[i]); return ev(def.body, child(env, o), X); }) : randFn(n.n, X);
      if (!n.d) return at(args);
      if (args.length !== 1) throw new Unsup('primes on a function of several variables');
      return nderiv(t => at([t]), args[0], n.d);
    }
    case 'D': return nderiv(t => ev(n.e, child(env, { [n.v]: t }), X), lookup(n.v, env, X), n.n);
    case 'int': {
      const f = t => ev(n.e, child(env, { [n.v]: C(t) }), X);
      if (n.lo) {
        const a = ev(n.lo, env, X), b = ev(n.hi, env, X);
        if (!isRealC(a) || !isRealC(b)) throw new Unsup('an integral with complex limits');
        return quad(f, a.re, b.re);
      }
      const base = env.$ib?.[n.v]; if (base == null) throw new Unsup('an indefinite integral here');
      const x = lookup(n.v, env, X); if (!isRealC(x)) return C(NaN);
      return quad(f, base, x.re);
    }
    case 'sum': {
      const lo = toInt(ev(n.lo, env, X), 'A lower limit'), hv = ev(n.hi, env, X);
      if (hv.re === Infinity) { if (n.prod) throw new Unsup('an infinite product'); return sumInf(k => ev(n.e, child(env, { [n.v]: C(k) }), X), lo); }
      const hi = toInt(hv, 'An upper limit'); if (hi - lo > 2e5) throw new Unsup('a sum with that many terms');
      let s = n.prod ? ONE : ZERO;
      for (let k = lo; k <= hi; k++) { const t = ev(n.e, child(env, { [n.v]: C(k) }), X); s = n.prod ? mul(s, t) : add(s, t); }
      return s;
    }
    case 'lim': {
      const a = ev(n.to, env, X), f = t => ev(n.e, child(env, { [n.v]: C(t) }), X);
      if (!isRealC(a)) throw new Unsup('a limit to a complex point');
      if (Math.abs(a.re) === Infinity) { const s = Math.sign(a.re), X1 = 1e4; return sub(scale(f(2 * s * X1), 2), f(s * X1)); }
      const side = h => sub(scale(f(a.re + h / 2), 2), f(a.re + h));
      const h = 1e-3 * Math.max(1, Math.abs(a.re));
      if (n.side) return side(n.side * h);
      const r = side(h), l = side(-h);
      if (!fin(r) || !fin(l) || cabs(sub(r, l)) > 1e-4 * Math.max(1, cabs(r))) return C(NaN);
      return scale(add(r, l), .5);
    }
    case 'evb': return sub(ev(n.e, child(env, { [n.v]: ev(n.hi, env, X) }), X), ev(n.e, child(env, { [n.v]: ev(n.lo, env, X) }), X));
    case 'fact': {
      const v = ev(n.a, env, X);
      if (isRealC(v) && Number.isInteger(Math.round(v.re)) && Math.abs(v.re - Math.round(v.re)) < 1e-9 && v.re >= 0) { let p = 1; for (let k = 2; k <= Math.round(v.re); k++) p *= k; return C(p); }
      return cgamma(add(v, ONE));
    }
    case 'binom': {
      const a = ev(n.n, env, X), b = ev(n.kk, env, X);
      if (isRealC(a) && isRealC(b) && Number.isInteger(Math.round(b.re)) && Math.abs(b.re - Math.round(b.re)) < 1e-9) {
        const k = Math.round(b.re); if (k < 0) return ZERO; let p = ONE; for (let j = 0; j < k; j++) p = div(mul(p, sub(a, C(j))), C(j + 1)); return p;
      }
      return div(cgamma(add(a, ONE)), mul(cgamma(add(b, ONE)), cgamma(add(sub(a, b), ONE))));
    }
    case 'abs': return C(cabs(ev(n.a, env, X)));
    case 'conj': { const v = ev(n.a, env, X); return C(v.re, -v.im); }
    case 'root': {
      const k = ev(n.n, env, X), x = ev(n.a, env, X);
      if (isRealC(k) && isRealC(x) && x.re < 0 && Math.round(k.re) % 2 === 1) return C(-Math.pow(-x.re, 1 / k.re));
      return cpow(x, div(ONE, k));
    }
  }
  throw new PErr(`Cannot evaluate ${n.k}`);
}

/* ================= analysis helpers ================= */
function walk(n, f) { if (!n || typeof n !== 'object') return; f(n); for (const k of ['a', 'b', 'e', 'lo', 'hi', 'to', 'n', 'kk', 'base']) { const c = n[k]; if (Array.isArray(c)) c.forEach(x => walk(x, f)); else if (c && typeof c === 'object' && c.k) walk(c, f); } }
function freeVars(n, X, bound = new Set(), out = new Set(), seen = new Set()) {
  if (!n) return out;
  switch (n.k) {
    case 'var':
      if (bound.has(n.n)) return out;
      { const pm = /^(.*?)'+$/.exec(n.n); if (pm && !X.defs.has(n.n) && X.defs.get(pm[1]) && !X.defs.get(pm[1]).params) return freeVars(X.defs.get(pm[1]).body, X, bound, out, seen); }
      if (X.defs.has(n.n)) { if (!seen.has(n.n)) { seen.add(n.n); freeVars(X.defs.get(n.n).body, X, bound, out, seen); } return out; }
      if (!CONST[n.n]) out.add(n.n); return out;
    case 'call': {
      n.a.forEach(a => freeVars(a, X, bound, out, seen));
      const d = X.defs.get(n.n); if (d?.params && !seen.has(n.n)) { seen.add(n.n); freeVars(d.body, X, new Set([...bound, ...d.params]), out, seen); }
      return out;
    }
    case 'int': if (n.lo) { freeVars(n.lo, X, bound, out, seen); freeVars(n.hi, X, bound, out, seen); freeVars(n.e, X, new Set([...bound, n.v]), out, seen); } else freeVars(n.e, X, bound, out, seen), bound.has(n.v) || out.add(n.v); return out;
    case 'sum': freeVars(n.lo, X, bound, out, seen); freeVars(n.hi, X, bound, out, seen); freeVars(n.e, X, new Set([...bound, n.v]), out, seen); return out;
    case 'lim': freeVars(n.to, X, bound, out, seen); freeVars(n.e, X, new Set([...bound, n.v]), out, seen); return out;
    case 'evb': freeVars(n.lo, X, bound, out, seen); freeVars(n.hi, X, bound, out, seen); freeVars(n.e, X, new Set([...bound, n.v]), out, seen); return out;
    case 'D': freeVars(n.e, X, bound, out, seen); if (!bound.has(n.v)) out.add(n.v); return out;
  }
  for (const k of ['a', 'b', 'e', 'n', 'kk', 'base']) { const c = n[k]; if (Array.isArray(c)) c.forEach(x => freeVars(x, X, bound, out, seen)); else if (c && c.k) freeVars(c, X, bound, out, seen); }
  return out;
}
// evaluation bars need to know which variable they substitute
function resolveBars(n, X, hint) {
  walk(n, m => {
    if (m.k === 'int' && !hint) hint = m.v;
    if (m.k === 'evb' && !m.v) {
      const fv = [...freeVars(m.e, X)];
      m.v = fv.length === 1 ? fv[0] : fv.includes(hint) ? hint : fv.includes('x') ? 'x' : fv.includes('t') ? 't' : fv[0] || 'x';
    }
  });
}
const INTNAME = new Set(['n', 'm', 'k', 'j', 'l', 'N', 'M', 'K']);
function intVars(nodes, X) {
  const s = new Set();
  for (const n of nodes) walk(n, m => {
    if (m.k === 'sum') { for (const v of freeVars(m.hi, X)) s.add(v); for (const v of freeVars(m.lo, X)) s.add(v); }
    if (m.k === 'fact' || m.k === 'binom') { for (const v of freeVars(m.k === 'fact' ? m.a : m.n, X)) s.add(v); if (m.kk) for (const v of freeVars(m.kk, X)) s.add(v); }
  });
  return s;
}
const numericHeavy = n => { let h = false; walk(n, m => { if (m.k === 'D' || m.k === 'int' || m.k === 'lim' || (m.k === 'call' && m.d) || (m.k === 'sum' && m.hi?.k === 'var' && m.hi.n === '\\infty')) h = true; }); return h; };
const hasPM = n => { let h = false; walk(n, m => { if (m.k === 'add' && m.s.some(s => s === 'pm' || s === 'mp')) h = true; }); return h; };
const indefVars = n => { const s = new Set(); walk(n, m => { if (m.k === 'int' && !m.lo) s.add(m.v); }); return s; };

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- numbers for messages ---------- */
function ratApprox(x, maxDen = 24, tol = 1e-9) { for (let q = 1; q <= maxDen; q++) { const p = Math.round(x * q); if (Math.abs(p / q - x) < tol * Math.max(1, Math.abs(x))) return [p, q]; } return null; }
function fmtReal(x, pretty) {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : x < 0 ? '-\\infty' : '\\text{undefined}';
  if (Math.abs(x - Math.round(x)) < 1e-9 * Math.max(1, Math.abs(x))) return String(Math.round(x));
  if (pretty) {
    const r = ratApprox(x, 12, 1e-7); if (r) return `${r[0] < 0 ? '-' : ''}\\tfrac{${Math.abs(r[0])}}{${r[1]}}`;
    for (const [k, t] of [[Math.PI, '\\pi'], [Math.SQRT2, '\\sqrt2'], [Math.sqrt(3), '\\sqrt3'], [Math.E, 'e'], [Math.LN2, '\\ln 2']]) {
      const q = ratApprox(x / k, 12, 1e-7); if (q) { const [p, d] = q; const c = Math.abs(p) === 1 ? '' : String(Math.abs(p)); return `${p < 0 ? '-' : ''}${d === 1 ? c + t : `\\tfrac{${c || 1}${t}}{${d}}`}`.replace('\\tfrac{1\\pi}', '\\tfrac{\\pi}').replace(/\\tfrac\{1(\\[a-z]+\d?|e)\}/, '\\tfrac{$1}'); }
    }
  }
  return String(+x.toPrecision(5)).replace(/e\+?(-?\d+)/, '\\times10^{$1}');
}
function fmtC(z, pretty = true) { if (!fin(z)) return '\\text{undefined}'; if (isRealC(z)) return fmtReal(z.re, pretty); const im = z.im; return `${Math.abs(z.re) > 1e-12 ? fmtReal(z.re, pretty) : ''}${im < 0 ? '-' : Math.abs(z.re) > 1e-12 ? '+' : ''}${Math.abs(Math.abs(im) - 1) < 1e-12 ? '' : fmtReal(Math.abs(im), pretty) + '\\,'}i`; }

/* ================= checks ================= */
function relHolds(rel, l, r, tol) {
  const sc = Math.max(1, cabs(l), cabs(r));
  if (rel === 'eq') return cabs(sub(l, r)) <= tol * sc;
  if (rel === 'approx') return cabs(sub(l, r)) <= Math.max(tol, 1e-2) * Math.max(cabs(l), cabs(r), 1e-12);
  if (!isRealC(l) || !isRealC(r)) return null;
  const d = l.re - r.re, e = tol * sc;
  return rel === 'lt' || rel === 'le' ? d <= e : rel === 'gt' || rel === 'ge' ? d >= -e : rel === 'ne' ? Math.abs(d) > e : null;
}
function condsOk(conds, env, X) {
  for (const c of conds) { try { const ok = relHolds(c.rel, ev(c.l, env, X), ev(c.r, env, X), 1e-12); if (ok === false || ok === null) return false; } catch { return false; } }
  return true;
}
const isInt = (v, ints, X) => { const d = X?.dom?.get(v); return d ? d === 'int' : ints.has(v) || INTNAME.has(v); };
function sampleEnv(vars, ints, dom, rnd, X) {
  const env = Object.create(null);
  for (const v of vars) {
    if (isInt(v, ints, X)) env[v] = C(1 + Math.floor(rnd() * 6));
    else if (dom === 'pos' || X?.dom?.get(v) === 'pos') env[v] = C(.3 + 2.1 * rnd());
    else env[v] = C((rnd() < .5 ? -1 : 1) * (.15 + 2.25 * rnd()));
  }
  return env;
}
const NICE = [1, 2, 3, .5, -1, -2, 1.5, 4, -.5, 5];
function witnessText(env, vars, X) { return vars.map(v => `${X.disp.get(v) || v} = ${fmtReal(env[v].re)}`).join(',\\ '); }

// one identity or inequality "L rel R"
function testIdentity(L, R, rel, conds, X) {
  const nodes = [L, R, ...conds.flatMap(c => [c.l, c.r])];
  const vars = [...new Set(nodes.flatMap(n => [...freeVars(n, X)]))];
  const ints = intVars(nodes, X);
  const iv = new Set([...indefVars(L), ...indefVars(R)]);
  if (iv.size > 1) return { ok: null, msg: 'Indefinite integrals in several variables can’t be checked.' };
  const iVar = [...iv][0];
  if (iVar && rel !== 'eq') return { ok: null, msg: 'Indefinite integrals can only be compared with =.' };
  const heavy = numericHeavy(L) || numericHeavy(R);
  const tol = rel === 'approx' ? 1e-2 : heavy ? 2e-6 : 1e-9;
  const pms = hasPM(L) || hasPM(R) ? [1, -1] : [1];
  const side = (n, env) => {
    if (!iVar) return ev(n, env, X);
    const x = env[iVar]; const e2 = child(env, { $ib: { [iVar]: x.re } });
    return nderiv(t => ev(n, child(e2, { [iVar]: t }), X), x, 1);
  };
  const evalBoth = env => { const out = []; for (const pm of pms) { const e = child(env, { $pm: pm }); let l, r; try { l = side(L, e); r = side(R, e); } catch (err) { if (err instanceof Unsup) throw err; return null; } if (!fin(l) || !fin(r)) return null; out.push([l, r]); } return out; };
  const run = dom => {
    const rnd = mulberry(1234 + (dom === 'pos' ? 0 : 99)); const pts = []; const fails = [];
    for (let s = 0; s < 80 && pts.length < 12; s++) {
      const env = sampleEnv(vars, ints, dom, rnd, X); if (!condsOk(conds, env, X)) continue;
      const lr = evalBoth(env); if (!lr) continue;
      pts.push({ env, lr });
      if (lr.some(([l, r]) => relHolds(rel, l, r, tol) === false)) fails.push({ env, lr });
      else if (lr.some(([l, r]) => relHolds(rel, l, r, tol) === null)) return { complexIneq: true };
    }
    return { pts, fails };
  };
  let dom = 'pos', r1;
  try {
    r1 = run('pos');
    if (r1.complexIneq) return { ok: null, msg: 'The two sides are not real numbers, so the inequality can’t be checked.' };
    if (r1.pts.length < 4) { dom = 'all'; r1 = run('all'); if (r1.complexIneq) return { ok: null, msg: 'The two sides are not real numbers, so the inequality can’t be checked.' }; }
  } catch (err) { if (err instanceof Unsup) return { ok: null, msg: `Can’t check ${err.message} yet.` }; throw err; }
  if (r1.pts.length < 4) return { ok: null, msg: vars.length ? 'Could not evaluate both sides at enough points — check that the expressions are defined.' : 'Could not evaluate both sides.' };
  if (!r1.fails.length) {
    if (dom === 'pos' && !conds.length && vars.some(v => !isInt(v, ints, X) && X.dom?.get(v) !== 'pos')) {
      let r2; try { r2 = run('all'); } catch { r2 = null; }
      if (r2 && !r2.complexIneq && r2.pts.length >= 4 && r2.fails.length) {
        let w = r2.fails[0];
        for (const x of [-1, -2, -.5, -3]) {   // a simple negative value reads better
          const env = Object.create(null); vars.forEach(v => { env[v] = C(isInt(v, ints, X) ? 2 : X.dom?.get(v) === 'pos' ? -x : x); });
          if (!condsOk(conds, env, X)) continue;
          const lr = evalBoth(env); if (lr && lr.some(([l, r]) => relHolds(rel, l, r, tol) === false)) { w = { env, lr }; break; }
        }
        return { ok: true, warn: `Holds for positive values, but not for all: at $${witnessText(w.env, vars, X)}$ the left side is $${fmtC(w.lr[0][0])}$ and the right side $${fmtC(w.lr[0][1])}$. Add a condition such as $${X.disp.get(vars.find(v => !isInt(v, ints, X))) || 'x'} > 0$, or declare it positive under Notation, if that is intended.` };
      }
    }
    return { ok: true, approx: rel === 'approx', heavy, iVar };
  }
  // what kind of mistake?
  const P = r1.pts.map(p => p.lr[0]), sc = Math.max(1, ...P.map(([l, r]) => Math.max(cabs(l), cabs(r))));
  let diag = '';
  if (rel === 'eq' && !iVar) {
    const d = P.map(([l, r]) => sub(l, r)), q = P.map(([l, r]) => div(l, r));
    const constD = d.every(x => cabs(sub(x, d[0])) <= 1e-7 * sc), constQ = q.every(x => fin(x) && cabs(sub(x, q[0])) <= 1e-7 * Math.max(1, cabs(q[0])));
    if (constQ && cabs(add(q[0], ONE)) < 1e-7) diag = 'Sign error: the left side is minus the right side.';
    else if (constD && cabs(d[0]) > 1e-9) diag = `The two sides differ by a constant: left − right $= ${fmtC(d[0], true)}$.`;
    else if (constQ && cabs(q[0]) > 1e-9) diag = `The two sides differ by a factor: left $= ${fmtC(q[0], true)}\\times$ right.`;
  }
  if (iVar && !diag) diag = `Differentiating both sides with respect to $${X.disp.get(iVar) || iVar}$ gives different results, so they are not the same antiderivative.`;
  // a readable counterexample: try simple values first
  let w = null;
  if (!iVar) for (let k = 0; k < 60 && !w && vars.length; k++) {
    const env = Object.create(null); vars.forEach((v, j) => { env[v] = C(isInt(v, ints, X) ? 1 + ((k + j) % 4) : X.dom?.get(v) === 'pos' ? Math.abs(NICE[(k + 3 * j) % NICE.length]) : NICE[(k + 3 * j) % NICE.length]); });
    if (!condsOk(conds, env, X)) continue;
    const lr = evalBoth(env); if (lr && lr.some(([l, r]) => relHolds(rel, l, r, tol) === false)) w = { env, lr };
  }
  if (!w) w = r1.fails[0];
  const [l, r] = w.lr.find(([l, r]) => relHolds(rel, l, r, tol) === false);
  const at = vars.length ? `At $${witnessText(w.env, vars, X)}$` : 'Here';
  const what = iVar ? `the derivatives are $${fmtC(l)}$ and $${fmtC(r)}$` : `the left side is $${fmtC(l)}$ and the right side $${fmtC(r)}$`;
  return { ok: false, msg: `${diag ? diag + ' ' : ''}${at} ${what}.` };
}

/* ---------- equation and inequality steps ---------- */
function stmtKind(st) { const ks = new Set(st.alts.map(a => a.all ? (a.all.every(b => ['lt', 'le', 'gt', 'ge'].includes(b.rel)) ? 'ineq' : 'other') : a.rel === 'eq' ? 'eq' : ['lt', 'le', 'gt', 'ge'].includes(a.rel) ? 'ineq' : 'other')); return ks.size === 1 ? [...ks][0] : 'mixed'; }
function stmtVars(st, X) { return new Set(st.alts.flatMap(a => (a.all || [a]).flatMap(b => [...freeVars(b.l, X), ...freeVars(b.r, X)]))); }
function residual(st, X) {   // product of (l − r) over the alternatives
  return env => { let p = 1; for (const a of st.alts) { let v; try { v = sub(ev(a.l, child(env, { $pm: a.pm ?? 1 }), X), ev(a.r, child(env, { $pm: a.pm ?? 1 }), X)); } catch { return NaN; } if (!fin(v) || !isRealC(v)) return NaN; p *= v.re; } return p; };
}
function truth(st, X) {
  const one = (a, env) => { let l, r; try { l = ev(a.l, env, X); r = ev(a.r, env, X); } catch { return null; } if (!fin(l) || !fin(r)) return null; return relHolds(a.rel, l, r, 1e-12); };
  return env => { let any = null; for (const a of st.alts) { let h; if (a.all) { h = true; for (const b of a.all) { const x = one(b, env); if (x === null) { h = null; break; } if (!x) h = false; } } else h = one(a, env); if (h === null) continue; if (h) return true; any = false; } return any; };
}
const GRID = (() => { const g = []; for (let k = -1500; k <= 1500; k++) g.push(Math.sinh(k * 6 / 1500)); return g; })();
function roots(f) {
  const ys = GRID.map(x => f(x)), good = ys.filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b);
  if (good.length < 50) return null;
  const med = good[good.length >> 1] || 1, sc = Math.max(med, 1e-300);
  if (good[good.length - 1] <= 1e-10 * Math.max(1, good[good.length - 1]) || good.at(-1) < 1e-11) return { always: true };
  const out = [];
  const addR = x => { if (!out.some(y => Math.abs(y - x) <= 1e-6 * (1 + Math.abs(x)))) out.push(x); };
  for (let j = 0; j < GRID.length - 1; j++) {
    const a = ys[j], b = ys[j + 1];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (a === 0) { addR(GRID[j]); continue; }
    if (a * b < 0) {
      let lo = GRID[j], hi = GRID[j + 1], flo = a, ok = true;
      for (let it = 0; it < 80; it++) { const m = (lo + hi) / 2, fm = f(m); if (!Number.isFinite(fm)) { ok = false; break; } if (fm === 0) { lo = hi = m; break; } if (fm * flo < 0) hi = m; else { lo = m; flo = fm; } }
      const x = (lo + hi) / 2, fx = f(x);
      if (ok && Number.isFinite(fx) && Math.abs(fx) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))) addR(x);
      continue;
    }
    // touching zero (double roots)
    if (j > 0 && Number.isFinite(ys[j - 1]) && Math.abs(a) <= Math.abs(ys[j - 1]) && Math.abs(a) <= Math.abs(b) && Math.abs(a) < 1e-3 * sc && ys[j - 1] * a > 0) {
      let lo = GRID[j - 1], hi = GRID[j + 1];
      for (let it = 0; it < 100; it++) { const m1 = lo + (hi - lo) * .382, m2 = lo + (hi - lo) * .618; if (Math.abs(f(m1)) < Math.abs(f(m2))) hi = m2; else lo = m1; }
      const x = (lo + hi) / 2; if (Math.abs(f(x)) <= 1e-9 * sc) addR(x);
    }
  }
  return { list: out.sort((a, b) => a - b) };
}
const sameSet = (A, B) => ({ lost: A.filter(x => !B.some(y => Math.abs(x - y) <= 1e-5 * (1 + Math.abs(x)))), gained: B.filter(x => !A.some(y => Math.abs(x - y) <= 1e-5 * (1 + Math.abs(x)))) });
function testStep(P, S, how, conds, X) {
  const kP = stmtKind(P), kS = stmtKind(S);
  if (kP === 'other' || kS === 'other' || kP === 'mixed' || kS === 'mixed' || kP !== kS) return { s: 'unk', msg: kP !== kS && kP !== 'other' && kS !== 'other' ? 'An equation turned into an inequality (or back) — this step can’t be compared.' : 'This kind of statement can’t be compared with the previous one.' };
  const vP = stmtVars(P, X), vS = stmtVars(S, X), V = [...new Set([...vP, ...vS])];
  const fresh = [...vS].filter(v => !vP.has(v));
  if (fresh.length && vP.size) return { s: 'unk', msg: `$${fresh.map(v => X.disp.get(v) || v).join(', ')}$ ${fresh.length > 1 ? 'are' : 'is'} new here. To compare with the previous line, define ${fresh.length > 1 ? 'them' : 'it'} with $:=$ (e.g. $u := x^2$).` };
  const ints = intVars(P.alts.concat(S.alts).flatMap(a => (a.all || [a]).flatMap(b => [b.l, b.r])), X);
  if (!V.length) {
    const tP = kP === 'eq' ? Math.abs(residual(P, X)({})) < 1e-9 : truth(P, X)({}), tS = kS === 'eq' ? Math.abs(residual(S, X)({})) < 1e-9 : truth(S, X)({});
    return tP === tS ? { s: 'ok', msg: '' } : { s: 'bad', msg: `The previous line is ${tP ? 'true' : 'false'}, this one is ${tS ? 'true' : 'false'}.` };
  }
  const lone = S.alts.map(a => a.l?.k === 'var' ? a.l.n : null).find(Boolean);
  const solve = V.filter(v => !isInt(v, ints, X)).sort((a, b) => (b === lone) - (a === lone)).slice(0, 3);
  if (!solve.length) return { s: 'unk', msg: 'Only whole-number unknowns — this step can’t be compared.' };
  const rnd = mulberry(777);
  const disp = v => X.disp.get(v) || v;
  let found = null, trivial = false, compared = 0;
  for (const v of solve) {
    const others = V.filter(u => u !== v);
    const slices = others.length ? [others.map((u, j) => [u, [1.3, 2.1, .7, 1.7][j % 4]]), others.map(u => [u, .4 + 2 * rnd()])] : [[]];
    for (const sl of slices) {
      const base = Object.create(null); for (const [u, x] of sl) base[u] = C(isInt(u, ints, X) ? 2 : x);
      const ok = env => condsOk(conds, env, X);
      const mk = st => kP === 'eq' ? (f => x => { const env = child(base, { [v]: C(x) }); return ok(env) ? f(env) : NaN; })(residual(st, X)) : (f => x => { const env = child(base, { [v]: C(x) }); return ok(env) ? f(env) : null; })(truth(st, X));
      const fP = mk(P), fS = mk(S);
      const ctxT = sl.length ? ` (with $${sl.map(([u, x]) => `${disp(u)} = ${fmtReal(x)}`).join(',\\ ')}$)` : '';
      if (kP === 'eq') {
        let A = roots(fP), B = roots(fS);
        if (!A || !B) continue;
        if (X.dom?.get(v) === 'pos') { const keep = r => r.list ? { list: r.list.filter(x => x > 0) } : r; A = keep(A); B = keep(B); }
        compared++;
        if (B.always && !A.always) { trivial = true; continue; }
        if (B.list && B.list.length > 60 && !(A.list && A.list.length > 60)) return { s: 'notstep' };   // true on a whole interval: a claim, not a step
        if (A.always && B.always) continue;
        if (A.always) { found = { lost: [], gained: [], always: true, v, ctxT }; break; }
        const d = sameSet(A.list, B.list);
        if (d.lost.length || d.gained.length) { found = { ...d, v, ctxT }; break; }
      } else {
        let lost = null, gained = null, n = 0;
        for (const x of GRID) { if (Math.abs(x) > 60 || (X.dom?.get(v) === 'pos' && x <= 0)) continue; const a = fP(x), b = fS(x); if (a === null || b === null) continue; n++; if (a && !b && lost === null) lost = x; if (b && !a && gained === null) gained = x; }
        if (n < 50) continue;
        compared++;
        if (lost !== null || gained !== null) { found = { lost: lost === null ? [] : [lost], gained: gained === null ? [] : [gained], v, ctxT, ineq: true }; break; }
      }
    }
    if (found) break;
  }
  if (!compared) return { s: 'unk', msg: 'Could not evaluate these lines over the real numbers.' };
  if (!found) return trivial ? { s: 'warn', msg: 'This line is true for every value, so the information in the previous line was lost.' } : { s: 'ok', msg: '' };
  const v = disp(found.v), list = xs => { const ys = xs.slice().sort((a, b) => Math.abs(a) - Math.abs(b)); const sh = ys.slice(0, 4).sort((a, b) => a - b); return sh.map(x => `${v} = ${fmtReal(x, true)}`).join(',\\ ') + (ys.length > 4 ? `\\text{ and ${ys.length - 4} more}` : ''); };
  const sys = V.length > 1 && !lone && found.lost.length && found.gained.length ? ' If these lines are a system of equations rather than steps, they can’t be checked yet.' : '';
  if (found.ineq) {
    const x = (found.lost[0] ?? found.gained[0]), which = found.lost.length ? 'satisfies the previous line but not this one' : 'satisfies this line but not the previous one';
    const ok = (how === 'imp' && !found.lost.length) || (how === 'rimp' && !found.gained.length);
    return { s: ok ? 'ok' : 'bad', msg: ok ? '' : `$${v} = ${fmtReal(x)}$ ${which}${found.ctxT}.` };
  }
  const L = found.lost, G = found.gained;
  if (how === 'imp') return L.length ? { s: 'bad', msg: `Does not follow: the previous line has the solution $${list(L)}$ but this one doesn’t${found.ctxT}.` } : { s: 'ok', msg: '' };
  if (how === 'rimp') return G.length ? { s: 'bad', msg: `Does not imply the previous line: $${list(G)}$ solves this one but not the previous one${found.ctxT}.` } : { s: 'ok', msg: '' };
  if (how === 'iff' && (L.length || G.length)) return { s: 'bad', msg: `Not equivalent: ${L.length ? `$${list(L)}$ solves the previous line but not this one` : ''}${L.length && G.length ? ', and ' : ''}${G.length ? `$${list(G)}$ solves this line but not the previous one` : ''}${found.ctxT}.${sys}` };
  if (L.length && !G.length && L.every(x => x < 0)) return { s: 'warn', msg: `Keeps only the positive solution: $${list(L)}$ is lost${found.ctxT}. Fine if $${v}$ can’t be negative.` };
  if (L.length) return { s: 'bad', msg: `This step loses the solution $${list(L)}$${found.ctxT}${G.length ? ` and adds $${list(G)}$` : ''}. ${G.length ? sys.trim() : 'Dividing by an expression that can be zero does this.'}`.trim() };
  return { s: 'warn', msg: `This step adds the solution $${list(G)}$${found.ctxT}, which doesn’t solve the previous line — squaring or multiplying by an expression can do this. Use $\\Rightarrow$ and check the solutions at the end.` };
}

/* ================= reading lines and statements ================= */
function splitLines(tex) {
  const out = []; let d = 0, cur = '';
  for (let i = 0; i < tex.length; i++) {
    const ch = tex[i];
    if (ch === '\\' && tex[i + 1] === '\\' && d === 0) { out.push(cur); cur = ''; i++; const m = /^\s*\[[^\]]*\]/.exec(tex.slice(i + 1)); if (m) i += m[0].length; continue; }
    if (ch === '\\') { cur += ch + (tex[i + 1] || ''); i++; continue; }
    if (ch === '{') d++; else if (ch === '}') d--;
    cur += ch;
  }
  out.push(cur);
  return out.map(s => s.trim()).filter(s => s && !/^\\(begin|end)\{[a-z*]+\}$/.test(s));
}
function depthSplit(T, isSep) {   // split a token list at top-level separators
  const parts = []; let cur = [], d = 0;
  for (const t of T) {
    if (t.t === 'open' || t.t === 'lb') d++; else if (t.t === 'close' || t.t === 'rb') d--;
    if (d === 0 && isSep(t)) { parts.push({ toks: cur, sep: t }); cur = []; continue; }
    cur.push(t);
  }
  parts.push({ toks: cur, sep: null });
  return parts;
}
const COND_WORD = /^(for|if|when|where|with|since|as|provided|assuming|for all|valid for|whenever)\b/i, OR_WORD = /^(or|oder|ou|o)$/i, AND_WORD = /^(and|und|et|y)$/i;
// one statement: pieces joined by relations, plus "or" alternatives and conditions
function readStatement(T, src, X) {
  const parts = depthSplit(T, t => t.t === 'sep' || t.t === 'comma' || t.t === 'text');
  const st = { pieces: [], rels: [], notes: [], alts: [], conds: [], extra: [] };
  // pieces of the main part
  const main = parts[0].toks;
  // a trailing "(x > 0)" is a condition
  let cut = main.length;
  if (main.length && main.at(-1).t === 'close' && main.at(-1).v === ')') {
    let d = 0, j = main.length - 1; for (; j >= 0; j--) { if (main[j].t === 'close') d++; else if (main[j].t === 'open' && !--d) break; }
    const inner = main.slice(j + 1, -1);
    if (j > 0 && inner.some(t => t.t === 'rel' && t.v !== 'eq')) { cut = j; st.extra.push({ conn: 'cond', toks: inner }); }
  }
  const segs = depthSplit(main.slice(0, cut), t => t.t === 'rel');
  segs.forEach((s, j) => { st.pieces.push(s.toks); if (s.sep) { st.rels.push(s.sep.v); if (s.sep.note) st.notes.push(s.sep.note); } });
  let conn = null;
  for (let j = 0; j < parts.length; j++) {
    const p = parts[j];
    if (j > 0 && p.toks.length) st.extra.push({ conn: conn || 'comma', toks: p.toks });
    const s = p.sep; if (!s) continue;
    if (s.t === 'text') { const w = s.v.replace(/^[\s,;.]+|[\s,;.:]+$/g, ''); conn = OR_WORD.test(w) ? 'or' : AND_WORD.test(w) ? 'and' : COND_WORD.test(w) ? 'cond' : w ? 'note' : conn; if (conn === 'note') st.notes.push(w); }
    else conn = conn === 'cond' || conn === 'or' ? conn : s.t === 'comma' ? 'comma' : 'quad';
  }
  return st;
}
const srcOf = (toks, src) => toks.length ? src.slice(toks[0].s, toks.at(-1).e).trim() : '';

function check(lines, opt = {}) {
  const X = { defs: new Map(), fns: new Map(), disp: new Map(), src: '', dom: new Map() };
  // the notation registry: declared kinds decide how a symbol is sampled, values and definitions are substituted
  for (const e of opt.notation || []) {
    if (!e || !String(e.sym || '').trim()) continue;
    let n; try { X.src = e.sym; n = new Parser(tokenize(e.sym), X).all(); } catch { continue; }
    if (n.k !== 'var') continue;
    const d = { positive: 'pos', nonneg: 'pos', integer: 'int', natural: 'int', real: 'real', complex: 'real' }[e.kind];
    if (d) X.dom.set(n.n, d);
    if ((e.kind === 'constant' || e.kind === 'defined') && String(e.value || '').trim()) {
      try { X.src = e.value; X.defs.set(n.n, { params: null, body: new Parser(tokenize(e.value), X).all() }); } catch { /* a value we can't read is ignored */ }
    }
  }
  const items = [];
  // statements in order: { id, line, src, logicRel, st, error }
  const stmts = [];
  for (const L of lines) {
    if (/\\begin\{(cases|[pbvBV]?matrix|array|smallmatrix)\}/.test(L.tex)) { stmts.push({ id: L.id, src: L.tex, error: 'Matrices and case distinctions can’t be checked yet.', unsup: true }); continue; }
    let raw; try { raw = splitLines(L.tex); } catch { raw = [L.tex]; }
    raw.forEach((line0, li) => {
      let src = line0; for (const [re, s] of UNI) src = src.replace(re, s);
      src = src.replace(/[,.;]\s*$/, '');
      let T; try { T = tokenize(src); } catch (e) { stmts.push({ id: L.id, line: li, src, error: e instanceof Unsup ? `Can’t check ${e.message} yet.` : e.message, unsup: e instanceof Unsup }); return; }
      if (!T.some(t => t.t === 'rel' || t.t === 'logic')) { if (T.length) stmts.push({ id: L.id, line: li, src, bare: true, T }); return; }
      const segs = depthSplit(T, t => t.t === 'logic');
      segs.forEach((g, j) => {
        const logicRel = j > 0 ? segs[j - 1].sep.v : null;
        if (!g.toks.length) { if (j === 0 && segs.length > 1) { /* line starts with ⇒ */ } return; }
        stmts.push({ id: L.id, line: li, src, T: g.toks, logicRel: logicRel || (j === 0 ? null : 'imp') });
      });
      // a line that starts with ⇒ carries the relation into its first statement
      if (segs.length > 1 && !segs[0].toks.length) { const s = stmts.findLast(s => s.id === L.id && s.line === li && s.T === segs[1].toks); if (s) s.logicRel = segs[0].sep.v; }
    });
  }
  let premise = null, prev = null;   // prev: { node, src } — last expression, for "= …" lines
  const push = (s, it) => { items.push(Object.assign({ id: s.id, line: s.line }, it)); return items.at(-1); };
  const parse = (toks, src) => { X.src = src; const n = new Parser(toks, X).all(); resolveBars(n, X); return n; };
  const finishPremise = () => { if (premise && !premise.used && premise.item && premise.claim) { premise.item.s = 'bad'; premise.item.msg = premise.claim; } };
  const expandPM = alts => alts.flatMap(a => hasPM(a.l) || hasPM(a.r) ? [{ ...a, pm: 1 }, { ...a, pm: -1 }] : [a]);
  const relTex = r => RELTEX[r] || r;
  for (let si = 0; si < stmts.length; si++) {
    const S = stmts[si];
    if (S.error) { push(S, { s: 'unk', tex: S.src, msg: S.error }); prev = null; continue; }
    if (S.bare) { continue; }
    X.src = S.src;
    let st; try { st = readStatement(S.T, S.src, X); } catch (e) { push(S, { s: 'unk', tex: S.src, msg: e.message }); prev = null; continue; }
    const cont = st.pieces[0].length === 0;
    let nodes = [], srcs = [];
    try {
      for (let j = 0; j < st.pieces.length; j++) {
        if (j === 0 && cont) { if (!prev) throw new PErr('This line continues a previous line, but there is none before it.'); nodes.push(prev.node); srcs.push(prev.src); continue; }
        if (!st.pieces[j].length) throw new PErr('Something is missing next to a relation sign.');
        if (st.rels[j] === 'in') continue;
        nodes.push(parse(st.pieces[j], S.src)); srcs.push(srcOf(st.pieces[j], S.src));
      }
    } catch (e) { push(S, { s: 'unk', tex: S.src, msg: e instanceof Unsup ? `Can’t check ${e.message} yet.` : e.message }); prev = null; continue; }
    const rels = st.rels.filter(r => r !== 'in');
    // "x \in \{a, b\}" → alternatives
    if (st.rels.includes('in')) {
      const j = st.rels.indexOf('in'), set = st.pieces[j + 1];
      if (st.rels.length === 1 && set[0]?.t === 'open' && set[0].v === '{') {
        const vals = depthSplit(set.slice(1, -1), t => t.t === 'comma').map(p => parse(p.toks, S.src));
        st.alts = vals.map(r => ({ l: nodes[0], rel: 'eq', r }));
      } else { push(S, { s: 'unk', tex: S.src, msg: 'Sets can’t be checked yet.' }); prev = null; continue; }
    }
    // conditions and alternatives
    const conds = [];
    try {
      for (const x of st.extra) {
        if (x.toks[0]?.t === 'open' && x.toks.at(-1)?.t === 'close') { let d = 0, whole = true; x.toks.forEach((t, j) => { if (t.t === 'open') d++; else if (t.t === 'close' && !--d && j < x.toks.length - 1) whole = false; }); if (whole) { x.toks = x.toks.slice(1, -1); x.conn = 'cond'; } }
        const sp = depthSplit(x.toks, t => t.t === 'rel');
        if (sp.length === 2 && sp[0].toks.length && sp[1].toks.length) {
          const l = parse(sp[0].toks, S.src), r = parse(sp[1].toks, S.src), rel = sp[0].sep.v;
          if (rel === 'eq' && (x.conn === 'or' || x.conn === 'comma' || x.conn === 'quad') && rels.length === 1 && rels[0] === 'eq') st.alts.push({ l, rel, r });
          else if (rel !== 'eq' || x.conn === 'cond') conds.push({ l, rel, r });
        } else if (sp.length === 1 && x.toks.length && (x.conn === 'comma' || x.conn === 'or') && rels.length === 1 && rels[0] === 'eq' && nodes[0].k === 'var') {
          st.alts.push({ l: nodes[0], rel: 'eq', r: parse(x.toks, S.src) });
        }
      }
    } catch { /* a note we can’t read: ignore */ }
    if (st.alts.length && !st.rels.includes('in')) st.alts.unshift({ l: nodes[0], rel: rels[0], r: nodes[1] });
    // ± in an equation means two alternatives
    const lineTex = srcs.map((s, j) => j ? `${relTex(rels[j - 1])} ${s}` : s).join(' ');
    // what comes next (skipping definitions): a continuation "= …", or another step?
    const ahead = (() => {
      for (let k = si + 1; k < stmts.length; k++) {
        const N = stmts[k]; if (N.error || N.bare || !N.T) return {};
        let ns; try { ns = readStatement(N.T, N.src, X); } catch { return {}; }
        if (ns.rels[0] === 'def') continue;
        const c = ns.pieces[0].length === 0;
        return { cont: c, step: !c && (ns.rels.length >= 1 || !!N.logicRel), names: new Set(N.T.filter((t, q) => t.t === 'id' && N.T[q + 1]?.t !== "'").map(t => t.v)) };
      }
      return {};
    })();
    const fresh = n => n.k === 'var' && !X.defs.has(n.n) && !CONST[n.n] && !X.defs.has(n.n.replace(/'+$/, ''));
    // definitions: a := …, f(x) := …, f(x) = …, or "I = …" naming a new quantity
    const isCallHead = n => n.k === 'call' && !n.d && n.a.every(a => a.k === 'var') && new Set(n.a.map(a => a.n)).size === n.a.length;
    let start = 0;
    if (!cont && nodes.length >= 2) {
      const h = nodes[0];
      const asDef = rels[0] === 'def' ? (isCallHead(h) || fresh(h))
        : rels[0] === 'eq' && !premise && !S.logicRel && ((isCallHead(h) && !X.defs.has(h.n) && FNLIKE.has(h.n)) || (fresh(h) && !freeVars(nodes[1], X).has(h.n) && (rels.length > 1 || !ahead.step || !ahead.names.has(h.n))));
      if (rels[0] === 'def' && !asDef) { push(S, { s: 'unk', tex: lineTex, msg: 'Only a name or f(x) can be defined.' }); prev = null; continue; }
      if (asDef) {
        X.defs.set(h.n, h.k === 'call' ? { params: h.a.map(a => a.n), body: nodes[1] } : { params: null, body: nodes[1] });
        push(S, { s: 'given', tex: `${srcs[0]} ${relTex(rels[0])} ${srcs[1]}`, msg: `Defines $${h.k === 'call' ? srcs[0] : X.disp.get(h.n) || h.n}$.` });
        start = 1;
        if (rels.length === 1) { prev = { node: nodes[1], src: srcs[1] }; continue; }
      }
    }
    if (rels.slice(start).includes('def')) { push(S, { s: 'unk', tex: lineTex, msg: 'A definition (:=) must stand on its own.' }); prev = null; continue; }
    const stmtOf = () => ({ alts: expandPM(st.alts.length ? st.alts : [{ l: nodes[0], rel: rels[0], r: nodes[1] }]) });
    const newPremise = (stt, item, claim) => { finishPremise(); premise = { st: stt, used: false, item, claim }; };
    const stepOrGiven = (stt, tex, claim) => {
      if (premise) {
        const t = testStep(premise.st, stt, S.logicRel || 'step', conds, X);
        if (t.s === 'notstep') return false;
        premise.used = true; push(S, { s: t.s, tex, msg: t.msg }); premise = { st: stt, used: true };
      }
      else { const it = push(S, { s: 'given', tex, msg: 'Starting point: a statement to solve (it isn’t true for every value).' }); newPremise(stt, it, claim); }
      return true;
    };
    // equations with alternatives ("x = 2 or x = 3", "x = ±2", "x ∈ {…}")
    if (st.alts.length) { stepOrGiven(stmtOf(), S.src, null); prev = { node: nodes.at(-1), src: srcs.at(-1) }; continue; }
    const INEQ = ['lt', 'le', 'gt', 'ge'];
    // a < x < b: both must hold
    if (!cont && rels.length >= 2 && rels.every(r => INEQ.includes(r)) && (premise || S.logicRel || ahead.step)) {
      const links = rels.map((rel, j) => ({ l: nodes[j], rel, r: nodes[j + 1] }));
      let allTrue = true; for (const k of links) { const r = testIdentity(k.l, k.r, k.rel, conds, X); if (r.ok !== true || r.warn) { allTrue = false; break; } }
      if (!allTrue) { stepOrGiven({ alts: [{ all: links }] }, lineTex, null); prev = null; continue; }
    }
    // links
    for (let j = start; j < rels.length; j++) {
      const L = nodes[j], R = nodes[j + 1], rel = rels[j];
      const tex = `${srcs[j]} ${relTex(rel)} ${srcs[j + 1]}`;
      if (rel === 'ne') { push(S, { s: 'given', tex, msg: 'A condition (≠) — not checked.' }); continue; }
      let r; try { r = testIdentity(L, R, rel, conds, X); } catch (e) { r = { ok: null, msg: e.message }; }
      const firstLink = j === 0 && !cont && rels.length === 1;
      const solvable = rel === 'eq' || INEQ.includes(rel);
      if (firstLink && solvable && (r.ok === false || (r.ok === true && r.warn)) && (premise || S.logicRel || ahead.step)) {
        if (stepOrGiven(stmtOf(), tex, r.ok === false ? `Not true for every value, and nothing below is derived from it. ${r.msg}` : null)) continue;
      }
      if (r.ok === true) { push(S, { s: r.warn ? 'warn' : 'ok', tex, msg: r.warn || (r.approx ? 'Agrees to within 1%.' : r.iVar ? `Both sides have the same derivative in $${X.disp.get(r.iVar) || r.iVar}$, so they agree up to a constant.` : '') }); continue; }
      if (r.ok === null) { push(S, { s: 'unk', tex, msg: r.msg }); continue; }
      push(S, { s: 'bad', tex, msg: r.msg });
    }
    if (nodes.length) prev = { node: nodes.at(-1), src: srcs.at(-1) };
  }
  // a starting point that nothing was derived from was really a wrong claim
  finishPremise();
  const counts = { ok: 0, warn: 0, bad: 0, unk: 0, given: 0 };
  for (const it of items) counts[it.s]++;
  return { items, counts };
}

window.SymvoloDerive = { check, _t: { tokenize, Parser, ev, testIdentity } };
})();
