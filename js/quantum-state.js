/* Symvolo — quantum circuit → state and matrix.
   Exact simulation of a circuit drawn in the quantum-circuit editor. Amplitudes live in
   Q(√2)(i) — every Clifford+T gate has its entries there — and symbolic angles θ are carried as
   e^{iθ/2}, so results print as 1/√2 (|00⟩ + |11⟩) or cos(θ/2) rather than decimals. Symbolic
   inputs such as |ψ⟩ become α|0⟩ + β|1⟩. Measurements are deferred to the end of the circuit. */
(function () {
'use strict';

/* ---------- exact rationals ---------- */
const gcd = (a, b) => { if (a < 0n) a = -a; if (b < 0n) b = -b; while (b) [a, b] = [b, a % b]; return a; };
class Q {
  constructor(n, d = 1n) { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; this.n = n / g; this.d = d / g; }
  add(o) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Q(this.n * o.n, this.d * o.d); }
  div(o) { return new Q(this.n * o.d, this.d * o.n); }
  neg() { return new Q(-this.n, this.d); }
  get zero() { return this.n === 0n; }
  get int() { return this.d === 1n; }
}
const q0 = new Q(0n), q1 = new Q(1n), qh = new Q(1n, 2n), q2 = new Q(2n);

/* ---------- K = Q(√2)(i): (a + b√2) + i(c + d√2) ---------- */
const Kn = (a = q0, b = q0, c = q0, d = q0) => ({ a, b, c, d });
const K = {
  one: Kn(q1), i: Kn(q0, q0, q1), zero: Kn(),
  r2: Kn(q0, qh), // 1/√2
  add: (x, y) => Kn(x.a.add(y.a), x.b.add(y.b), x.c.add(y.c), x.d.add(y.d)),
  neg: x => Kn(x.a.neg(), x.b.neg(), x.c.neg(), x.d.neg()),
  conj: x => Kn(x.a, x.b, x.c.neg(), x.d.neg()),
  isZero: x => x.a.zero && x.b.zero && x.c.zero && x.d.zero,
  mul(x, y) {
    const m = (p, q, r, s) => [p.mul(r).add(q.mul(s).mul(q2)), p.mul(s).add(q.mul(r))];   // (p + q√2)(r + s√2)
    const [ra, rb] = m(x.a, x.b, y.a, y.b), [ia, ib] = m(x.c, x.d, y.c, y.d), [xa, xb] = m(x.a, x.b, y.c, y.d), [ya, yb] = m(x.c, x.d, y.a, y.b);
    return Kn(ra.sub(ia), rb.sub(ib), xa.add(ya), xb.add(yb));
  },
  scaleQ: (x, q) => Kn(x.a.mul(q), x.b.mul(q), x.c.mul(q), x.d.mul(q)),
  eq: (x, y) => K.isZero(K.add(x, K.neg(y))),
  // e^{i m π/4}
  unit(m) {
    m = ((m % 8) + 8) % 8;
    return [Kn(q1), Kn(q0, qh, q0, qh), Kn(q0, q0, q1), Kn(q0, qh.neg(), q0, qh), Kn(q1.neg()), Kn(q0, qh.neg(), q0, qh.neg()), Kn(q0, q0, q1.neg()), Kn(q0, qh, q0, qh.neg())][m];
  },
  inv(x) {   // 1/x = conj(x) / |x|², |x|² = u + v√2 ∈ Q(√2), 1/(u + v√2) = (u − v√2)/(u² − 2v²)
    const n = K.mul(x, K.conj(x)), u = n.a, v = n.b, den = u.mul(u).sub(v.mul(v).mul(q2));
    return K.mul(K.conj(x), Kn(u.div(den), v.neg().div(den)));
  },
};

/* ---------- Laurent polynomials over K ---------- */
let NV = 0, VARS = [];
const P = {
  c(k) { const p = new Map(); if (!K.isZero(k)) { const e = new Array(NV).fill(0); p.set(e.join(','), { e, c: k }); } return p; },
  v(i, k = 1) { const e = new Array(NV).fill(0); e[i] = k; return new Map([[e.join(','), { e, c: K.one }]]); },
  add(a, b) { const r = new Map(a); for (const [k, t] of b) { const u = r.get(k); if (!u) r.set(k, t); else { const c = K.add(u.c, t.c); if (K.isZero(c)) r.delete(k); else r.set(k, { e: u.e, c }); } } return r; },
  mul(a, b) {
    const r = new Map();
    for (const t of a.values()) for (const u of b.values()) {
      const e = t.e.map((x, i) => x + u.e[i]), k = e.join(','), c = K.mul(t.c, u.c), w = r.get(k);
      if (!w) r.set(k, { e, c }); else { const s = K.add(w.c, c); if (K.isZero(s)) r.delete(k); else r.set(k, { e, c: s }); }
    }
    return r;
  },
  scale(a, k) { if (K.isZero(k)) return new Map(); const r = new Map(); for (const [key, t] of a) r.set(key, { e: t.e, c: K.mul(t.c, k) }); return r; },
  neg(a) { return P.scale(a, K.neg(K.one)); },
  // complex conjugate: angles are real (z → 1/z), state symbols swap with their conjugates
  conj(a) {
    const r = new Map();
    for (const t of a.values()) {
      const e = new Array(NV).fill(0);
      t.e.forEach((x, i) => { const v = VARS[i]; if (v.kind === 'ang') e[i] -= x; else e[v.partner] += x; });
      r.set(e.join(','), { e, c: K.conj(t.c) });
    }
    return r;
  },
  eq(a, b) { return P.add(a, P.neg(b)).size === 0; },
};

/* ---------- parsing labels ---------- */
function parseAngle(t) {
  const s = String(t || '').replace(/\\[td]?frac/g, '\\frac').replace(/\s+/g, '').replace(/\\left|\\right/g, '');
  let m;
  if (s === '0') return { r: q0 };
  if ((m = /^(-?)(\d*)\\pi$/.exec(s))) return { r: new Q(BigInt((m[1] ? -1 : 1) * (+m[2] || 1))) };
  if ((m = /^(-?)\\frac\{(\d*)\\pi\}\{(\d+)\}$/.exec(s))) return { r: new Q(BigInt((m[1] ? -1 : 1) * (+m[2] || 1)), BigInt(m[3])) };
  if ((m = /^(-?)(\d*)\\pi\/(\d+)$/.exec(s))) return { r: new Q(BigInt((m[1] ? -1 : 1) * (+m[2] || 1)), BigInt(m[3])) };
  if ((m = /^(-?)\\frac\{(\d+)\}\{(\d+)\}\\pi$/.exec(s))) return { r: new Q(BigInt((m[1] ? -1 : 1) * +m[2]), BigInt(m[3])) };
  return { name: t };
}
function parseKet(t) {
  const s = String(t || '').trim();
  const m = /^\\ket\{(.*)\}$/.exec(s) || /^\|(.*)\\rangle$/.exec(s) || /^\\left\|(.*)\\right\\rangle$/.exec(s);
  if (!m) return s ? { plain: s } : { k: '0' };
  const x = m[1].trim();
  if (['0', '1', '+', '-', 'i', '-i'].includes(x)) return { k: x };
  return { sym: x };
}
const GATE_ALIAS = { 'H': 'H', 'X': 'X', 'Y': 'Y', 'Z': 'Z', 'S': 'S', 'T': 'T', 'S^\\dagger': 'Sdg', 'T^\\dagger': 'Tdg', 'I': 'I', '\\mathbb{1}': 'I' };

/* ---------- simulation ---------- */
function simulate(d, opt = {}) {
  const n = d.n, warn = [];
  if (n > 6) throw new Error('Exact simulation is limited to 6 qubits here.');
  const used = Math.max(-1, ...d.g.map(g => g.c), ...d.bar) + 1;
  // variables: angles (as e^{iθ/2}) and symbolic input amplitudes with their conjugates
  VARS = []; const angIx = new Map();
  const angVar = a => { const k = a.r ? 'r' + a.r.n + '/' + a.r.d : 'n' + a.name; if (!angIx.has(k)) { angIx.set(k, VARS.length); VARS.push({ kind: 'ang', ...a }); } return angIx.get(k); };
  for (const g of d.g) if (['Rx', 'Ry', 'Rz', 'P'].includes(g.t)) { const a = parseAngle(g.p || (g.t === 'P' ? '\\varphi' : '\\theta')); if (!a.r) angVar(a); else { /* exact angles may still need a variable */ } }
  const kets = d.inL.map(parseKet), symQ = kets.map((k, i) => k.sym ? i : -1).filter(i => i >= 0);
  const symName = (base, i) => symQ.length > 1 ? `${base}_{${i + 1}}` : base;
  const stIx = new Map();
  for (const i of symQ) for (const base of ['\\alpha', '\\beta']) { const a = VARS.length; VARS.push({ kind: 'st', name: symName(base, i) }); VARS.push({ kind: 'stc', name: `\\bar{${symName(base, i)}}` }); VARS[a].partner = a + 1; VARS[a + 1].partner = a; stIx.set(base + i, a); }
  if (kets.some(k => k.plain)) warn.push('Wire labels that are not kets (like $q_0$) are taken as $\\ket{0}$.');
  // gate parameters that are multiples of π but not exact in Q(√2)(i) also become variables
  const preAng = [];
  for (const g of d.g) if (['Rx', 'Ry', 'Rz', 'P'].includes(g.t)) { const a = parseAngle(g.p || (g.t === 'P' ? '\\varphi' : '\\theta')); if (a.r) { const need = g.t === 'P' ? a.r.mul(new Q(4n)) : a.r.mul(q2); if (!need.int) angVar(a); } }
  NV = VARS.length;
  // e^{i k θ/2}
  const ex = (a, k) => {
    if (a.r) { const m = a.r.mul(new Q(BigInt(2 * k))); if (m.int) return P.c(K.unit(Number(m.n))); }
    const key = a.r ? 'r' + a.r.n + '/' + a.r.d : 'n' + a.name; return P.v(angIx.get(key), k);
  };
  const C = k => P.c(k), one = C(K.one), zero = new Map(), half = C(Kn(qh)), mhalf = C(Kn(qh.neg())), I = C(K.i);
  const add = P.add, mul = P.mul;
  function gateMatrix(g) {
    let t = g.t;
    if (t === 'U' || t === 'box') { const a = GATE_ALIAS[(g.p || '').trim()]; if (a && t === 'U') t = a; else throw new Error(`The custom gate $${g.p || 'U'}$ has no matrix, so the circuit cannot be simulated. Use the named gates (H, X, rotations…) instead.`); }
    const r2 = C(K.r2);
    switch (t) {
      case 'I': return [[one, zero], [zero, one]];
      case 'H': return [[r2, r2], [r2, P.neg(r2)]];
      case 'X': return [[zero, one], [one, zero]];
      case 'Y': return [[zero, P.neg(I)], [I, zero]];
      case 'Z': return [[one, zero], [zero, P.neg(one)]];
      case 'S': return [[one, zero], [zero, I]];
      case 'Sdg': return [[one, zero], [zero, P.neg(I)]];
      case 'T': return [[one, zero], [zero, C(K.unit(1))]];
      case 'Tdg': return [[one, zero], [zero, C(K.unit(-1))]];
      case 'Rx': case 'Ry': case 'Rz': case 'P': {
        const a = parseAngle(g.p || (t === 'P' ? '\\varphi' : '\\theta')), zp = ex(a, 1), zm = ex(a, -1);
        const cos = mul(half, add(zp, zm));                         // cos(θ/2)
        const isin = mul(half, add(zp, P.neg(zm)));                 // i sin(θ/2)
        if (t === 'Rx') { const m = P.neg(isin); return [[cos, m], [m, cos]]; }
        if (t === 'Ry') { const s = mul(C(K.neg(K.i)), isin); return [[cos, P.neg(s)], [s, cos]]; }   // sin = -i · (i sin)
        if (t === 'Rz') return [[zm, zero], [zero, zp]];
        return [[one, zero], [zero, ex(a, 2)]];
      }
    }
    throw new Error('Unknown gate ' + t);
  }
  const bit = (i, q) => (i >> (n - 1 - q)) & 1;
  const ok = (i, conds) => conds.every(([q, v]) => bit(i, q) === v);
  function apply1(s, q, U, conds) {
    const mask = 1 << (n - 1 - q);
    for (let i = 0; i < s.length; i++) if (!(i & mask) && ok(i, conds)) { const j = i | mask, a0 = s[i], a1 = s[j]; s[i] = add(mul(U[0][0], a0), mul(U[0][1], a1)); s[j] = add(mul(U[1][0], a0), mul(U[1][1], a1)); }
  }
  function applySwap(s, a, b, conds) {
    for (let i = 0; i < s.length; i++) if (bit(i, a) === 0 && bit(i, b) === 1 && ok(i, conds)) { const j = i ^ (1 << (n - 1 - a)) ^ (1 << (n - 1 - b)); [s[i], s[j]] = [s[j], s[i]]; }
  }
  // the circuit as a list of steps; each step applies its operations under its controls
  const steps = [], measured = new Set();
  for (let c = 0; c < used; c++) {
    const items = d.g.filter(g => g.c === c); if (!items.length) continue;
    const conds = items.filter(g => g.t === 'ctrl' || g.t === 'octrl').map(g => [g.r, g.t === 'ctrl' ? 1 : 0]);
    const ops = [];
    for (const g of items) {
      if (g.t === 'meas') { measured.add(g.r); continue; }
      if (g.t === 'ctrl' || g.t === 'octrl' || g.t === 'bar') continue;
      if (g.t === 'targ') ops.push({ q: g.r, U: gateMatrix({ t: 'X' }) });
      else if (g.t === 'swap') continue;
      else ops.push({ q: g.r, U: gateMatrix(g), g });
    }
    const sw = items.filter(g => g.t === 'swap');
    if (sw.length === 2) ops.push({ swap: [sw[0].r, sw[1].r] });
    // controls on their own: a (multi-)controlled Z
    if (!ops.length && conds.length >= 2) {           // controls on their own: a (multi-)controlled Z
      const [q, v] = conds.pop(), m1 = P.neg(one);
      ops.push({ q, U: v ? [[one, zero], [zero, m1]] : [[m1, zero], [zero, one]] });
    }
    if (ops.length) steps.push({ c, conds, ops });
  }
  if ([...measured].length && d.g.some(g => g.t !== 'meas' && measured.has(g.r) && g.c > Math.min(...d.g.filter(x => x.t === 'meas' && x.r === g.r).map(x => x.c))))
    warn.push('Gates after a measurement are applied as if the measurement came at the end (the deferred-measurement principle), so the result is the same.');
  const run = (s, upto = steps.length) => { s = s.slice(); for (const st of steps.slice(0, upto)) for (const op of st.ops) { if (op.swap) applySwap(s, op.swap[0], op.swap[1], st.conds); else apply1(s, op.q, op.U, st.conds); } return s; };
  // input state
  const single = (k, i) => {
    const r2 = C(K.r2);
    if (k.sym) return [P.v(stIx.get('\\alpha' + i)), P.v(stIx.get('\\beta' + i))];
    switch (k.k) {
      case '1': return [zero, one];
      case '+': return [r2, r2];
      case '-': return [r2, P.neg(r2)];
      case 'i': return [r2, mul(r2, I)];
      case '-i': return [r2, P.neg(mul(r2, I))];
      default: return [one, zero];
    }
  };
  let psi0 = [one];
  kets.forEach((k, i) => { const v = single(k, i), nx = []; for (const a of psi0) for (const b of v) nx.push(mul(a, b)); psi0 = nx; });
  return { n, steps, run, psi0, measured, warn, kets, symQ, stIx };
}

/* ---------- LaTeX ---------- */
const qTex = q => { const n = q.n < 0n ? -q.n : q.n; return q.d === 1n ? `${n}` : `\\frac{${n}}{${q.d}}`; };
// one complex number as a list of signed parts
function kParts(x) {
  const parts = [];
  const rt = (q, root, im) => {     // |q| · (√2)^root · i^im
    let n = q.n < 0n ? -q.n : q.n, dd = q.d, s;
    const I = im ? 'i' : '';
    if (!root) s = dd === 1n ? (n === 1n && I ? I : `${n}${I}`) : `\\frac{${n === 1n && I ? '' : n}${I}}{${dd}}`;
    else if (dd % 2n === 0n) { const m = dd / 2n; s = `\\frac{${n === 1n && I ? '' : n}${I}}{${m === 1n ? '' : m}\\sqrt{2}}`; }
    else s = dd === 1n ? `${n === 1n ? '' : n}${I}\\sqrt{2}` : `\\frac{${n === 1n ? '' : n}${I}\\sqrt{2}}{${dd}}`;
    return { neg: q.n < 0n, s };
  };
  if (!x.a.zero) parts.push(rt(x.a, 0, 0));
  if (!x.b.zero) parts.push(rt(x.b, 1, 0));
  if (!x.c.zero) parts.push(rt(x.c, 0, 1));
  if (!x.d.zero) parts.push(rt(x.d, 1, 1));
  return parts;
}
const join = ts => ts.map((t, i) => (i ? (t.neg ? ' - ' : ' + ') : t.neg ? '-' : '') + t.s).join('') || '0';
// ±e^{±iπ/4} as a phase
function phase(x) {
  for (const [m, neg, s] of [[1, false, 'e^{i\\pi/4}'], [7, false, 'e^{-i\\pi/4}'], [3, true, 'e^{-i\\pi/4}'], [5, true, 'e^{i\\pi/4}']]) if (K.eq(x, K.unit(m))) return { neg, s };
  return null;
}
// coefficient in front of a factor: { neg, s } where s is '' for 1
function kCoef(x) {
  const ph = phase(x); if (ph) return ph;
  const p = kParts(x);
  if (p.length === 1) return { neg: p[0].neg, s: p[0].s === '1' ? '' : p[0].s };
  // (a + b i)/q when the parts share a plain denominator
  const all = [x.a, x.b, x.c, x.d];
  if (x.b.zero && x.d.zero) { const L = [x.a, x.c].reduce((m, q) => q.zero ? m : m * q.d / gcd(m, q.d), 1n); if (L > 1n) { const re = x.a.mul(new Q(L)), im = x.c.mul(new Q(L)); return { neg: false, s: `\\frac{${join(kParts(Kn(re, q0, im)))}}{${L}}` }; } }
  if (x.a.zero && x.c.zero) { const L = [x.b, x.d].reduce((m, q) => q.zero ? m : m * q.d / gcd(m, q.d), 1n); const re = x.b.mul(new Q(L)), im = x.d.mul(new Q(L)); if (L % 2n === 0n) return { neg: false, s: `\\frac{${join(kParts(Kn(re, q0, im)))}}{${L / 2n === 1n ? '' : L / 2n}\\sqrt{2}}` }; }
  void all;
  return { neg: false, s: `(${join(p)})`, paren: true };
}
function angleTex(v, k) {       // k θ/2 for variable v
  if (v.r) { const q = v.r.mul(new Q(BigInt(k), 2n)); const n = q.n < 0n ? -q.n : q.n; return { neg: q.n < 0n, s: q.d === 1n ? `${n === 1n ? '' : n}\\pi` : `\\frac{${n === 1n ? '' : n}\\pi}{${q.d}}` }; }
  const a = Math.abs(k), neg = k < 0, nm = v.name;
  return { neg, s: a % 2 === 0 ? `${a / 2 === 1 ? '' : a / 2}${nm}` : `\\frac{${a === 1 ? '' : a}${nm}}{2}` };
}
// one amplitude as items { c, f, st }: coefficient, trig/exponential factor, state symbols
function ampItems(p) {
  const groups = new Map();       // by state monomial
  for (const t of p.values()) {
    const se = t.e.map((x, i) => VARS[i].kind === 'ang' ? 0 : x), key = se.join(',');
    if (!groups.has(key)) groups.set(key, { se, terms: [] });
    groups.get(key).terms.push(t);
  }
  const items = [];
  const stTex = se => {
    const f = []; const done = new Set();
    se.forEach((x, i) => {
      if (!x || done.has(i)) return; const v = VARS[i];
      if (v.kind === 'st' && se[v.partner] === x) { f.push(`|${v.name}|^{${2 * x}}`.replace('^{2}', '^2')); done.add(v.partner); return; }
      if (v.kind === 'stc' && se[v.partner] === x) return;
      f.push(x === 1 ? v.name : `${v.name}^{${x}}`);
    });
    return f.join(' ');
  };
  const emit = (coef, factor, st) => { if (!K.isZero(coef)) items.push({ c: coef, f: factor, st }); };
  for (const { se, terms } of [...groups.values()].sort((a, b) => b.se.join().localeCompare(a.se.join()))) {
    const st = stTex(se);
    const angVars = new Set(); terms.forEach(t => t.e.forEach((x, i) => { if (x && VARS[i].kind === 'ang') angVars.add(i); }));
    if (!angVars.size) { emit(terms.reduce((s, t) => K.add(s, t.c), K.zero), '', st); continue; }
    if (angVars.size === 1) {
      const v = [...angVars][0], byK = new Map(); terms.forEach(t => byK.set(t.e[v], K.add(byK.get(t.e[v]) || K.zero, t.c)));
      const ks = [...new Set([...byK.keys()].map(Math.abs))].sort((a, b) => a - b);
      for (const k of ks) {
        if (k === 0) { emit(byK.get(0), '', st); continue; }
        const a = byK.get(k) || K.zero, b = byK.get(-k) || K.zero;
        if (K.isZero(a) || K.isZero(b)) { const kk = K.isZero(a) ? -k : k, at = angleTex(VARS[v], kk); emit(K.isZero(a) ? b : a, `e^{${at.neg ? '-' : ''}i${at.s}}`, st); continue; }
        const at = angleTex(VARS[v], k);
        emit(K.add(a, b), `\\cos${at.s.startsWith('\\frac') ? '' : ' '}${at.s}`, st);
        emit(K.mul(K.i, K.add(a, K.neg(b))), `\\sin${at.s.startsWith('\\frac') ? '' : ' '}${at.s}`, st);
      }
      continue;
    }
    for (const t of terms) {   // several angles: exponential form
      const ph = []; t.e.forEach((x, i) => { if (x && VARS[i].kind === 'ang') { const a = angleTex(VARS[i], x); ph.push((a.neg ? '-' : '+') + a.s); } });
      emit(t.c, `e^{i(${ph.join('').replace(/^\+/, '')})}`, st);
    }
  }
  return items;
}
function itemTerms(items) {
  const out = [];
  for (const { c: coef, f, st } of items) {
    const c = kCoef(coef), body = [f, st].filter(Boolean).join(' ');
    if (!body) { const ph = phase(coef); if (ph) out.push(ph); else out.push(...kParts(coef)); continue; }
    out.push({ neg: c.neg, s: (c.s ? c.s + (c.paren ? '' : ' ') : '') + body });
  }
  return out;
}
const ampTerms = p => itemTerms(ampItems(p));
const ampTex = p => join(ampTerms(p));
const ket = (i, n) => `\\ket{${i.toString(2).padStart(n, '0')}}`;
// pull a common factor 1/√2^k out of lists of items
function prefactor(lists) {
  const coefs = lists.flat().map(t => t.c);
  if (!coefs.length) return { k: 0, lists };
  for (let k = 0; k <= 12; k++) {
    const f = k % 2 ? Kn(q0, new Q(2n ** BigInt((k - 1) / 2))) : Kn(new Q(2n ** BigInt(k / 2)));   // (√2)^k
    const ok = coefs.every(c => { const x = K.mul(c, f); return [x.a, x.b, x.c, x.d].every(q => q.int) || !!phase(x); });
    if (ok) return { k, lists: k ? lists.map(l => l.map(t => ({ ...t, c: K.mul(t.c, f) }))) : lists };
  }
  return { k: 0, lists };
}
const preTex = k => k === 0 ? '' : k % 2 ? `\\frac{1}{${k > 1 ? 2 ** ((k - 1) / 2) : ''}\\sqrt{2}}` : `\\frac{1}{${2 ** (k / 2)}}`;
function stateTex(s, n) {
  const nz = s.map((p, i) => [p, i]).filter(([p]) => p.size);
  if (!nz.length) return '0';
  const { k, lists } = prefactor(nz.map(([p]) => ampItems(p)));
  const terms = lists.map((l, j) => {
    const t = itemTerms(l), kt = ket(nz[j][1], n);
    if (t.length === 1) { const s1 = t[0].s; return { neg: t[0].neg, s: (s1 === '1' ? '' : s1 + (s1.endsWith('}') || /[a-z]$/.test(s1) ? ' ' : '')) + kt }; }
    return { neg: false, s: `(${join(t)})\\,${kt}` };
  });
  const body = join(terms);
  return k ? `${preTex(k)}\\left(${body}\\right)` : body;
}
// split off qubits that are not entangled with the rest
function factorize(s, n) {
  const idx = [...Array(n).keys()], parts = [];
  let state = s, qs = idx.slice();
  for (let guard = 0; guard < n && qs.length > 1; guard++) {
    let found = false;
    for (let pos = 0; pos < qs.length && !found; pos++) {
      const m = qs.length, b = m - 1 - pos, pairs = [];
      for (let i = 0; i < state.length; i++) if (!((i >> b) & 1)) pairs.push([i, i | (1 << b)]);
      const ref = pairs.find(([i, j]) => state[i].size || state[j].size); if (!ref) continue;
      const chi = [state[ref[0]], state[ref[1]]], refIx = chi[0].size ? 0 : 1, lt = p => [...p.values()][0];
      let ok = true; const rest = [];
      for (const [i, j] of pairs) {
        const v = [state[i], state[j]];
        if (!v[0].size && !v[1].size) { rest.push(new Map()); continue; }
        const lr = lt(v[refIx]); if (!lr) { ok = false; break; }
        // v = λ χ with a constant λ
        const lc = lt(chi[refIx]); if (lr.e.join() !== lc.e.join()) { ok = false; break; }
        const lam = K.mul(lr.c, K.inv(lc.c));
        if (!P.eq(v[0], P.scale(chi[0], lam)) || !P.eq(v[1], P.scale(chi[1], lam))) { ok = false; break; }
        rest.push(P.c(lam));
      }
      if (!ok) continue;
      // normalise χ (a numeric χ to length 1, a symbolic one to a leading coefficient 1); the rest takes the factor
      let f = K.inv(lt(chi[refIx]).c);
      if ([...chi[0].values(), ...chi[1].values()].every(t => t.e.every(x => !x))) { const nf = unitFactor(chi); if (nf) f = nf; }
      chi.forEach((p, k) => { chi[k] = P.scale(p, f); });
      const g = K.inv(f); for (let k = 0; k < rest.length; k++) rest[k] = P.scale(rest[k], g);
      parts.push({ q: qs[pos], chi });
      state = rest; qs = qs.filter((_, k) => k !== pos); found = true;
    }
    if (!found) break;
  }
  if (parts.length && qs.length === 1 && [...state[0].values(), ...state[1].values()].every(t => t.e.every(x => !x))) { const f = unitFactor(state); if (f) state = state.map(p => P.scale(p, f)); }
  return { parts, rest: state, restQ: qs };
}
// 1/‖χ‖ for a numeric χ when the square root stays in Q(√2)
function unitFactor(chi) {
  let n2 = K.zero; for (const p of chi) for (const t of p.values()) n2 = K.add(n2, K.mul(t.c, K.conj(t.c)));
  if (!n2.b.zero || n2.a.zero) return null;
  const r = n2.a, sq = q => { const f = x => { let a = 0n, b = x; while (a < b) { const m = (a + b + 1n) / 2n; if (m * m <= x) a = m; else b = m - 1n; } return a * a === x ? a : null; }; const n = f(q.n), d = f(q.d); return n != null && d != null ? new Q(n, d) : null; };
  let s = sq(r); if (s) return Kn(q1.div(s));
  s = sq(r.mul(q2)); if (s) return Kn(q0, q1.div(s));   // 1/√r = √2 / √(2r)
  return null;
}
function singleName(chi) {
  const r2 = P.c(K.r2), m = P.neg(r2), one = P.c(K.one);
  const is = (a, b) => P.eq(chi[0], a) && P.eq(chi[1], b);
  if (is(one, new Map())) return '\\ket{0}'; if (is(new Map(), one)) return '\\ket{1}';
  if (is(r2, r2)) return '\\ket{+}'; if (is(r2, m)) return '\\ket{-}';
  return null;
}

function analyze(d, opt = {}) {
  const sim = simulate(d, opt), n = sim.n, sections = [];
  const qName = q => `q_{${q + 1}}`;
  const basis = `basis $\\ket{${[...Array(n).keys()].map(q => qName(q)).join('\\,')}}$, top wire first`;
  const final = sim.run(sim.psi0);
  if (opt.debug) { opt.debug.final = final; opt.debug.vars = VARS.slice(); opt.debug.n = n; }
  if (opt.input !== false) sections.push({ title: 'Input state', tex: `\\ket{\\Psi_0} = ${stateTex(sim.psi0, n)}` + (sim.symQ.length ? `\\qquad ${sim.symQ.map(i => `\\ket{${sim.kets[i].sym}} = ${VARS[sim.stIx.get('\\alpha' + i)].name}\\ket{0} + ${VARS[sim.stIx.get('\\beta' + i)].name}\\ket{1}`).join(',\\ ')}` : '') });
  if (opt.steps) {
    const lines = []; let s = sim.psi0;
    sim.steps.forEach((st, k) => { s = sim.run(sim.psi0, k + 1); lines.push(`\\ket{\\Psi_{${k + 1}}} &= ${stateTex(s, n)}`); });
    if (lines.length) sections.push({ title: 'State after each step', tex: `\\begin{aligned}\n${lines.join(' \\\\\n')}\n\\end{aligned}` });
  }
  if (opt.final !== false) {
    const lines = [`\\ket{\\Psi} &= ${stateTex(final, n)}`];
    const f = factorize(final, n);
    if (f.parts.length) {
      const pieces = [];
      const restS = f.restQ.length ? stateTex(f.rest, f.restQ.length) : '';
      const order = [...f.parts.map(p => ({ q: p.q, tex: singleName(p.chi) || `\\left(${stateTex(p.chi, 1)}\\right)` })), ...(f.restQ.length ? [{ q: f.restQ[0], qs: f.restQ, tex: f.restQ.length > 1 || !singleName(f.rest) ? `\\left(${restS}\\right)` : singleName(f.rest) }] : [])].sort((a, b) => a.q - b.q);
      for (const o of order) pieces.push(`${o.tex}_{${(o.qs || [o.q]).map(q => q + 1).join('')}}`);
      lines.push(`&= ${pieces.join(' \\otimes ')}`);
    }
    sections.push({ title: `Final state (${basis})`, tex: `\\begin{aligned}\n${lines.join(' \\\\\n')}\n\\end{aligned}` });
  }
  if (opt.prob !== false) {
    const mq = sim.measured.size ? [...sim.measured].sort((a, b) => a - b) : [...Array(n).keys()];
    const prob = new Map();
    final.forEach((amp, i) => {
      if (!amp.size) return;
      const key = mq.map(q => (i >> (n - 1 - q)) & 1).join('');
      prob.set(key, P.add(prob.get(key) || new Map(), P.mul(amp, P.conj(amp))));
    });
    // use |α|² + |β|² = 1
    for (const i of sim.symQ) {
      const a = sim.stIx.get('\\alpha' + i), b = sim.stIx.get('\\beta' + i);
      for (const [k, p] of prob) {
        let r = new Map(p), changed = true;
        while (changed) {
          changed = false;
          for (const [key, t] of r) if (t.e[a] > 0 && t.e[a + 1] > 0) {
            r.delete(key); const e = t.e.slice(); e[a]--; e[a + 1]--;
            const base = new Map([[e.join(','), { e, c: t.c }]]), eb = new Array(NV).fill(0); eb[b] = 1; eb[b + 1] = 1;
            r = P.add(r, P.add(base, P.neg(P.mul(base, new Map([[eb.join(','), { e: eb, c: K.one }]])))));
            changed = true; break;
          }
        }
        prob.set(k, r);
      }
    }
    // outcomes with the same probability share a line: P(00) = P(11) = 1/2
    const byVal = new Map();
    for (const [k, p] of [...prob.entries()].filter(([, p]) => p.size).sort((a, b) => a[0].localeCompare(b[0]))) { const t = ampTex(p); (byVal.get(t) || byVal.set(t, []).get(t)).push(k); }
    const lines = [...byVal.entries()].map(([t, ks]) => `${ks.map(k => `P(${k})`).join(' = ')} &= ${t}`);
    if (lines.length) sections.push({ title: `Measurement probabilities (${mq.map(q => '$' + qName(q) + '$').join(', ')})`, tex: `\\begin{aligned}\n${lines.join(' \\\\\n')}\n\\end{aligned}` });
  }
  if (opt.matrix !== false) {
    if (n > 4) sim.warn.push('The circuit matrix is shown for up to 4 qubits.');
    else {
      const N = 2 ** n, cols = [];
      for (let j = 0; j < N; j++) { const e = Array.from({ length: N }, (_, i) => i === j ? P.c(K.one) : new Map()); cols.push(sim.run(e)); }
      const flat = []; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) flat.push(cols[j][i]);
      const { k, lists } = prefactor(flat.filter(p => p.size).map(ampItems));
      let it = 0; const ent = flat.map(p => p.size ? lists[it++] : null);
      const rows = []; for (let i = 0; i < N; i++) rows.push(ent.slice(i * N, i * N + N).map(l => l ? join(itemTerms(l)) : '0').join(' & '));
      sections.push({ title: `Circuit matrix (${basis})`, tex: `U = ${preTex(k)}\\begin{pmatrix} ${rows.join(' \\\\ ')} \\end{pmatrix}` });
    }
  }
  return { sections, warnings: sim.warn };
}

window.SymvoloQuantum = { analyze, _test: { K, Kn, Q, P } };
})();
