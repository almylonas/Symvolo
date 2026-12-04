/* Symvolo — circuit → equations.
   Exact, symbolic nodal analysis of a circuit drawn in the circuit editor. Nodes come from the
   drawing (wires merge points), Kirchhoff's current law is written per node or supernode, and the
   node voltages and transfer functions are solved with modified nodal analysis in the Laplace
   domain using exact rational arithmetic and fraction-free (Bareiss) elimination. Everything is
   returned as LaTeX. No approximation and no network: it all runs in the browser. */
(function () {
'use strict';

/* ---------- exact rationals ---------- */
const gcd = (a, b) => { if (a < 0n) a = -a; if (b < 0n) b = -b; while (b) [a, b] = [b, a % b]; return a; };
class Q {
  constructor(n, d = 1n) { if (d === 0n) throw new Error('division by zero'); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; this.n = n / g; this.d = d / g; }
  static parse(s) {
    const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(s); if (!m || (!m[2] && !m[3])) return null;
    let n = BigInt((m[2] || '0') + (m[3] || '')), d = 10n ** BigInt((m[3] || '').length); const e = +(m[4] || 0);
    if (e > 0) n *= 10n ** BigInt(e); else if (e < 0) d *= 10n ** BigInt(-e);
    return new Q(m[1] === '-' ? -n : n, d);
  }
  add(o) { return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Q(this.n * o.n, this.d * o.d); }
  div(o) { return new Q(this.n * o.d, this.d * o.n); }
  neg() { return new Q(-this.n, this.d); }
  get zero() { return this.n === 0n; }
  get value() { return Number(this.n) / Number(this.d); }
}
const Q1 = new Q(1n);
const lcm = (a, b) => a / gcd(a, b) * b;

/* ---------- Laurent polynomials in s and the component symbols ----------
   A polynomial is a Map from an exponent-vector key to { e, c }. Exponents may be negative
   (1/R, 1/(sL)), which keeps every matrix entry a polynomial and every Bareiss division exact. */
let NV = 1;
const cmpE = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const P = {
  c(q) { const p = new Map(); if (!q.zero) { const e = new Array(NV).fill(0); p.set(e.join(','), { e, c: q }); } return p; },
  v(i, k = 1) { const e = new Array(NV).fill(0); e[i] = k; return new Map([[e.join(','), { e, c: Q1 }]]); },
  add(a, b) {
    const r = new Map(a);
    for (const [k, t] of b) { const u = r.get(k); if (!u) r.set(k, t); else { const c = u.c.add(t.c); if (c.zero) r.delete(k); else r.set(k, { e: u.e, c }); } }
    return r;
  },
  neg(a) { const r = new Map(); for (const [k, t] of a) r.set(k, { e: t.e, c: t.c.neg() }); return r; },
  sub(a, b) { return P.add(a, P.neg(b)); },
  mul(a, b) {
    const r = new Map();
    for (const t of a.values()) for (const u of b.values()) {
      const e = t.e.map((x, i) => x + u.e[i]), k = e.join(','), c = t.c.mul(u.c), w = r.get(k);
      if (!w) r.set(k, { e, c }); else { const s = w.c.add(c); if (s.zero) r.delete(k); else r.set(k, { e, c: s }); }
    }
    return r;
  },
  scale(a, q) { if (q.zero) return new Map(); const r = new Map(); for (const [k, t] of a) r.set(k, { e: t.e, c: t.c.mul(q) }); return r; },
  lt(a) { let b = null; for (const t of a.values()) if (!b || cmpE(t.e, b.e) > 0) b = t; return b; },
  // exact division; with poly = true it gives up as soon as the quotient would need a negative power
  divExact(a, b, poly = false) {
    let q = new Map(), r = a; const lb = P.lt(b); let guard = 0; const cap = 8 * (a.size + b.size) + 400;
    while (r.size) {
      if (++guard > cap) throw new Error(poly ? 'not divisible' : 'The circuit is too large to solve exactly here.');
      const t = P.lt(r), e = t.e.map((x, i) => x - lb.e[i]);
      if (poly && e.some(x => x < 0)) throw new Error('not divisible');
      const m = new Map([[e.join(','), { e, c: t.c.div(lb.c) }]]);
      q = P.add(q, m); r = P.sub(r, P.mul(m, b));
    }
    return q;
  },
  mono(a, e) { const r = new Map(); for (const t of a.values()) { const f = t.e.map((x, i) => x + e[i]); r.set(f.join(','), { e: f, c: t.c }); } return r; },
  minE(a) { const m = new Array(NV).fill(Infinity); for (const t of a.values()) t.e.forEach((x, i) => { if (x < m[i]) m[i] = x; }); return m; },
  eq(a, b) { return P.sub(a, b).size === 0; },
};
function det(M) {                                    // Bareiss fraction-free elimination
  const n = M.length; if (!n) return P.c(Q1);
  M = M.map(r => r.slice()); let sign = 1, prev = P.c(Q1);
  for (let k = 0; k < n - 1; k++) {
    if (!M[k][k].size) {
      let i = -1, best = Infinity;
      for (let r = k + 1; r < n; r++) if (M[r][k].size && M[r][k].size < best) { best = M[r][k].size; i = r; }
      if (i < 0) return new Map();
      [M[k], M[i]] = [M[i], M[k]]; sign = -sign;
    }
    for (let i = k + 1; i < n; i++) for (let j = k + 1; j < n; j++) M[i][j] = P.divExact(P.sub(P.mul(M[i][j], M[k][k]), P.mul(M[i][k], M[k][j])), prev);
    prev = M[k][k];
  }
  return sign < 0 ? P.neg(M[n - 1][n - 1]) : M[n - 1][n - 1];
}
// N/D in lowest monomial terms, denominator with integer coprime coefficients and positive leading term
function ratio(N, D) {
  if (!N.size) return { N, D: P.c(Q1) };
  const a = P.minE(N), b = P.minE(D), sh = a.map((x, i) => -Math.min(x, b[i]));
  N = P.mono(N, sh); D = P.mono(D, sh);
  let L = 1n, G = 0n;
  for (const t of D.values()) L = lcm(L, t.c.d);
  for (const t of D.values()) G = gcd(G, t.c.n * (L / t.c.d));
  const lead = P.lt(D), f = new Q(L * (lead.c.n < 0n ? -1n : 1n), G || 1n);
  N = P.scale(N, f); D = P.scale(D, f);
  ({ N, D } = cancel(N, D));
  const c0 = [...D.values()].find(t => t.e.every(x => !x));    // a constant term reads best as 1 (RCs + 1)
  if (c0 && D.size > 1 && !(c0.c.n === c0.c.d)) { const k = Q1.div(c0.c); N = P.scale(N, k); D = P.scale(D, k); }
  return { N, D };
}
// cancel a common factor that is linear in some symbol (e.g. R_1 + R_2) — tried by exact division
function cancel(N, D) {
  for (let pass = 0; pass < 3; pass++) {
    let done = false;
    for (const f of candidates(D)) {
      try { const n2 = P.divExact(N, f, true), d2 = P.divExact(D, f, true); if (P.eq(P.mul(n2, f), N) && P.eq(P.mul(d2, f), D)) { N = n2; D = d2; done = true; break; } } catch {}
    }
    if (!done) break;
  }
  return { N, D };
}
function candidates(D) {               // D itself, and factors of D found by splitting it by powers of one variable
  const out = [];
  if (D.size < 2) return out;
  out.push(D);
  for (let v = 0; v < NV; v++) {
    const by = new Map();
    for (const t of D.values()) { const k = t.e[v]; const e = t.e.slice(); e[v] = 0; if (!by.has(k)) by.set(k, new Map()); by.get(k).set(e.join(','), { e, c: t.c }); }
    if (by.size < 2) continue;
    // D = sum_k g_k v^k; any common factor of all g_k divides D
    const gs = [...by.values()].sort((x, y) => x.size - y.size);
    for (const g of gs) if (g.size > 1) out.push(g);
  }
  return out;
}

/* ---------- reading the drawing ---------- */
const r2 = v => Math.round(v * 100) / 100;
const key = p => `${r2(p.x)},${r2(p.y)}`;
const onSeg = (p, a, b) => { const cr = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x), dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y), l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; return Math.abs(cr) < 1e-6 && dot > 1e-6 && dot < l2 - 1e-6; };
const PREFIX = { p: -12, n: -9, u: -6, 'µ': -6, 'μ': -6, m: -3, k: 3, M: 6, G: 9 };
function parseNum(t) {
  let s = t.replace(/\\[,;:! ]/g, '').replace(/\\(?:mathrm|text|textrm|operatorname|mathit)\s*\{([^{}]*)\}/g, '$1').replace(/\\Omega/g, 'Ω').replace(/\\mu\s*/g, 'µ').replace(/\\cdot\s*10\^\{?(-?\d+)\}?/, 'e$1').replace(/[{}\s~]/g, '').replace(/,/g, '.');
  const m = /^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(p|n|u|µ|μ|m|k|M|G)?(Ω|ohm|Ohm|F|H|V|A|W)?$/.exec(s);
  if (!m) return null;
  let q = Q.parse(m[1]); if (!q) return null;
  const e = PREFIX[m[2]] || 0; q = e > 0 ? q.mul(new Q(10n ** BigInt(e))) : e < 0 ? q.div(new Q(10n ** BigInt(-e))) : q;
  return q;
}
const SYM = /^(\\?[A-Za-z]+(?:_(?:\{[^{}]*\}|\\(?:text|mathrm)\{[^{}]*\}|[A-Za-z0-9]))?(?:'{1,2})?)(\((?:t|s)\))?$/;
function parseLabel(label) {
  let t = String(label || '').trim(); if (!t) return null;
  if (t.includes('=')) { const [l, r] = t.split('='); const m = SYM.exec(l.trim()); if (m) return { sym: m[1], fn: !!m[2] }; t = r.trim(); }
  const m = SYM.exec(t); if (m) return { sym: m[1], fn: !!m[2] };
  const q = parseNum(t); if (q) return { q, tex: t };
  return null;
}
const KIND = { R: 'R', lamp: 'R', C: 'C', L: 'L', V: 'V', bat: 'V', I: 'I' };
const PRE = { R: 'R', C: 'C', L: 'L', V: 'U', I: 'I' };
const ORDER = { R: 0, L: 1, C: 2, V: 3, I: 4 };

/* ---------- analysis ---------- */
function analyze(d, opt = {}) {
  const dom = opt.domain || 's', dc = dom === 'dc', warn = [];
  const els = d.el.filter(e => Math.hypot(e.a.x - e.b.x, e.a.y - e.b.y) > 1e-9);
  const isShort = e => e.t === 'wire' || e.t === 'A' || (dc && e.t === 'L');
  const isOpen = e => ['sw', 'Vm', 'D', 'led'].includes(e.t) || (dc && e.t === 'C');
  if (els.some(e => e.t === 'D' || e.t === 'led')) warn.push('Diodes are not linear, so they are left out here (treated as open).');
  if (els.some(e => e.t === 'sw')) warn.push('Switches are taken as open.');
  // nodes: union-find over drawing points
  const par = new Map(), add = k => { if (!par.has(k)) par.set(k, k); return k; };
  const find = k => { add(k); while (par.get(k) !== k) { par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
  const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par.set(a, b); };
  for (const e of els) { add(key(e.a)); add(key(e.b)); if (isShort(e)) uni(key(e.a), key(e.b)); }
  const shorts = els.filter(e => e.t === 'wire' || e.t === 'A');
  for (const p of [...els.flatMap(e => [e.a, e.b]), ...d.pt]) for (const w of shorts) if (onSeg(p, w.a, w.b)) uni(key(p), key(w.a));
  const parts = els.filter(e => !isShort(e) && !isOpen(e) && KIND[e.t]);
  if (!parts.length) throw new Error('There are no components to analyse — add resistors, capacitors, inductors or sources.');
  // ground
  const grounds = d.pt.filter(p => p.t === 'ground' && par.has(key(p))).map(p => find(key(p)));
  let gnd = grounds[0], gndNote = '';
  grounds.slice(1).forEach(g => uni(g, gnd)); if (gnd) gnd = find(gnd);
  const terms = d.pt.filter(p => p.t === 'term' && par.has(key(p)));
  const hasSrc = parts.some(e => KIND[e.t] === 'V' || KIND[e.t] === 'I');
  if (!gnd) {
    const src = parts.find(e => KIND[e.t] === 'V');
    if (src) { gnd = find(key(src.a)); gndNote = 'There is no ground symbol, so the minus side of the first voltage source is taken as 0 V.'; }
    else {
      // a two-port drawn with terminals: an unlabelled terminal, or else the lowest node, is the 0 V rail
      const bare = terms.find(p => !p.label);
      if (bare) gnd = find(key(bare));
      else { let low = null; for (const k of par.keys()) { const y = +k.split(',')[1]; if (!low || y > low.y) low = { k, y }; } gnd = find(low.k); }
      gndNote = 'There is no ground symbol, so the bottom rail is taken as 0 V.';
    }
  }
  // no sources: drive the circuit from its input terminal (U_in, U_1, or the leftmost labelled terminal)
  if (!hasSrc) {
    const lab = terms.filter(p => p.label && find(key(p)) !== gnd).sort((a, b) => a.x - b.x);
    const inp = lab.find(p => /in|ein|_1\b|_\{?1\}?$/i.test(p.label)) || (lab.length > 1 ? lab[0] : null);
    const gk = [...par.keys()].find(k => find(k) === gnd);
    if (inp && gk) {
      const [gx, gy] = gk.split(',').map(Number);
      parts.push({ id: 'in:' + inp.id, t: 'V', a: { x: gx, y: gy }, b: { x: inp.x, y: inp.y }, label: inp.label.replace(/\((?:t|s)\)$/, ''), virtual: true });
      warn.push(`There is no source, so the circuit is driven by the voltage $${inp.label}$ at its input terminal.`);
    } else throw new Error('There is no source to drive the circuit. Add a voltage or current source, or label an input terminal (for example U_\\text{in}).');
  }
  // keep what is connected to ground
  const adj = new Map(), link = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); };
  for (const e of parts) { const a = find(key(e.a)), b = find(key(e.b)); link(a, b); link(b, a); }
  const seen = new Set([gnd]), stack = [gnd];
  while (stack.length) for (const m of adj.get(stack.pop()) || []) if (!seen.has(m)) { seen.add(m); stack.push(m); }
  const live = parts.filter(e => seen.has(find(key(e.a))));
  if (live.length < parts.length) warn.push('Some parts are not connected to the rest of the circuit and were left out.');
  // node list, positions and names
  const degree = new Map(); for (const e of els) for (const p of [e.a, e.b]) degree.set(key(p), (degree.get(key(p)) || 0) + 1);
  const roots = [...new Set(live.flatMap(e => [find(key(e.a)), find(key(e.b))]))].filter(r => r !== gnd);
  const rep = r => {
    let best = null;
    for (const k of par.keys()) if (find(k) === r) { const [x, y] = k.split(',').map(Number), dg = degree.get(k) || 0; if (!best || dg > best.dg || (dg === best.dg && (x < best.x || (x === best.x && y < best.y)))) best = { x, y, dg }; }
    return best;
  };
  const nodes = roots.map(r => ({ r, ...rep(r) })).sort((a, b) => a.x - b.x || a.y - b.y);
  let auto = 0;
  const taken = new Set(d.pt.filter(p => p.label).map(p => p.label));
  for (const n of nodes) {
    // a terminal or label on the node names it; labels Symvolo wrote itself (node: true) keep the v_k style
    const lp = d.pt.find(p => (p.t === 'term' || p.t === 'label') && p.label && par.has(key(p)) && find(key(p)) === n.r);
    n.base = lp ? lp.label.replace(/\((?:t|s)\)$/, '') : null;
    n.labelled = !!lp && !lp.node;
    if (lp?.node) { n.x = lp.x; n.y = lp.y; n.fixed = true; }
    if (!n.base) { let nm; do nm = `v_{${++auto}}`; while (taken.has(nm)); n.base = nm; }
  }
  const idx = new Map(nodes.map((n, i) => [n.r, i]));
  // component symbols (and names for unlabelled parts)
  const used = new Set(), named = {}, info = new Map();
  for (const e of live) { const p = parseLabel(e.label); if (p?.sym) used.add(p.sym); }
  const counter = {};
  for (const e of live) {
    let p = parseLabel(e.label);
    if (!p) { const k = PRE[KIND[e.t]]; let i = counter[k] || 0, nm; do { nm = `${k}_{${++i}}`.replace(/_\{(\d)\}$/, '_$1'); } while (used.has(nm)); counter[k] = i; used.add(nm); named[e.id] = nm; p = { sym: nm }; }
    info.set(e.id, { ...p, kind: KIND[e.t], tex: p.sym || p.tex || e.label });
  }
  // variables: s first, then R, L, C, sources
  const syms = [];
  for (const e of [...live].sort((a, b) => ORDER[KIND[a.t]] - ORDER[KIND[b.t]])) { const p = info.get(e.id); if (p.sym && !syms.includes(p.sym)) syms.push(p.sym); }
  NV = 1 + syms.length;
  const vi = s => 1 + syms.indexOf(s);
  const srcKinds = new Set(live.filter(e => KIND[e.t] === 'V' || KIND[e.t] === 'I').map(e => info.get(e.id).sym).filter(Boolean));
  // how symbols and node voltages read in each domain
  const fnOf = new Map(live.map(e => [info.get(e.id).sym, info.get(e.id).fn]));
  const dispVar = s => {
    if (!srcKinds.has(s)) return s;
    if (dom === 's') return `${s}(s)`;
    if (dom === 'jw') return `\\underline{${s}}`;
    return fnOf.get(s) && dom === 'time' ? `${s}(t)` : s;
  };
  const VARD = ['s', ...syms.map(dispVar)];
  const nodeTex = n => n === null ? '0' : dom === 's' ? (n.labelled ? `${n.base}(s)` : n.base.replace(/^v_/, 'V_') + '(s)') : dom === 'jw' ? (n.labelled ? `\\underline{${n.base}}` : `\\underline{${n.base.replace(/^v_/, 'V_')}}`) : n.base;
  const nodeOf = p => { const r = find(key(p)); return r === gnd ? null : nodes[idx.get(r)]; };
  const valTex = e => { const p = info.get(e.id); return p.sym ? dispVar(p.sym) : dom === 's' && (KIND[e.t] === 'V' || KIND[e.t] === 'I') ? `\\frac{${p.tex}}{s}` : p.tex; };
  const numeric = z => /^[\d.]/.test(z);
  const withS = z => { const pre = dom === 's' ? 's' : 'j\\omega '; return numeric(z) ? `${pre.trim()}\\cdot ${z}` : `${pre}${z}`; };

  /* ---- Kirchhoff's current law, per node or supernode ---- */
  const vsrc = live.filter(e => KIND[e.t] === 'V'), isrc = live.filter(e => KIND[e.t] === 'I');
  const sp = new Map(); const sfind = k => { while (sp.has(k) && sp.get(k) !== k) k = sp.get(k); return k; };
  const all = [gnd, ...nodes.map(n => n.r)]; all.forEach(r => sp.set(r, r));
  for (const e of vsrc) { const a = sfind(find(key(e.a))), b = sfind(find(key(e.b))); if (a !== b) sp.set(a, b); }
  const groups = new Map(); for (const r of all) { const g = sfind(r); (groups.get(g) || groups.set(g, []).get(g)).push(r); }
  const lines = [];
  const vdiff = (a, b) => b === null ? nodeTex(a) : a === null ? `-${nodeTex(b)}` : `${nodeTex(a)} - ${nodeTex(b)}`;
  const paren = (a, b) => b === null ? nodeTex(a) : `(${vdiff(a, b)})`;
  const dterm = (a, b) => b === null ? `\\frac{d${nodeTex(a)}}{dt}` : `\\frac{d}{dt}(${vdiff(a, b)})`;
  for (const e of vsrc) {
    if (e.virtual) continue;
    const a = nodeOf(e.a), b = nodeOf(e.b), v = valTex(e);
    if (a === null && b) lines.push(`${nodeTex(b)} &= ${v}`);
    else if (b === null && a) lines.push(`${nodeTex(a)} &= -${v}`);
    else if (a && b) lines.push(`${nodeTex(b)} - ${nodeTex(a)} &= ${v}`);
  }
  for (const [g, members] of groups) {
    if (members.includes(gnd)) continue;
    const S = new Set(members), terms = [], rhs = [];
    for (const e of live) {
      const ra = find(key(e.a)), rb = find(key(e.b)), ina = S.has(ra), inb = S.has(rb), k = KIND[e.t];
      if (ina === inb) continue;
      if (k === 'V') continue;
      if (k === 'I') { const v = valTex(e); if (inb) rhs.push(`+ ${v}`); else rhs.push(`- ${v}`); continue; }
      const n = ina ? nodeOf(e.a) : nodeOf(e.b), m = ina ? nodeOf(e.b) : nodeOf(e.a), z = valTex(e);
      if (k === 'R') terms.push(`\\frac{${vdiff(n, m)}}{${z}}`);
      else if (k === 'C') terms.push(dom === 'time' ? `${z}\\,${dterm(n, m)}` : `${withS(z)}\\,${paren(n, m)}`);
      else if (k === 'L') terms.push(dom === 'time' ? `\\frac{1}{${z}}\\int ${paren(n, m)}\\,dt` : `\\frac{${vdiff(n, m)}}{${withS(z)}}`);
    }
    if (!terms.length && !rhs.length) continue;
    let r = rhs.join(' ').replace(/^\+ /, '').replace(/^- /, '-') || '0';
    lines.push(`${terms.join(' + ') || '0'} &= ${r}`);
  }

  /* ---- modified nodal analysis, solved exactly ---- */
  const N = nodes.length, M = vsrc.length, n = N + M;
  if (n > 16) throw new Error('This circuit has too many nodes to solve symbolically here (16 at most).');
  const val = e => { const p = info.get(e.id); return p.sym ? P.v(vi(p.sym)) : P.c(p.q); };
  const inv = e => { const p = info.get(e.id); return p.sym ? P.v(vi(p.sym), -1) : P.c(Q1.div(p.q)); };
  const S1 = P.v(0), Sm1 = P.v(0, -1);
  function system(only) {
    const A = Array.from({ length: n }, () => Array.from({ length: n }, () => new Map())), b = Array.from({ length: n }, () => new Map());
    const ix = p => { const r = find(key(p)); return r === gnd ? -1 : idx.get(r); };
    const stamp = (Y, i, j) => { if (i >= 0) A[i][i] = P.add(A[i][i], Y); if (j >= 0) A[j][j] = P.add(A[j][j], Y); if (i >= 0 && j >= 0) { A[i][j] = P.sub(A[i][j], Y); A[j][i] = P.sub(A[j][i], Y); } };
    const on = e => !only || only === e.id;
    // a constant source switched on at t = 0 has the Laplace transform value / s
    const srcVal = e => { const p = info.get(e.id), v = val(e); return dom === 's' && !p.sym ? P.mul(v, Sm1) : v; };
    for (const e of live) {
      const i = ix(e.a), j = ix(e.b), k = KIND[e.t];
      if (k === 'R') stamp(inv(e), i, j);
      else if (k === 'C') stamp(P.mul(S1, val(e)), i, j);
      else if (k === 'L') stamp(P.mul(Sm1, inv(e)), i, j);
      else if (k === 'I' && on(e)) { const v = srcVal(e); if (j >= 0) b[j] = P.add(b[j], v); if (i >= 0) b[i] = P.sub(b[i], v); }
    }
    vsrc.forEach((e, m) => {
      const r = N + m, i = ix(e.a), j = ix(e.b), one = P.c(Q1);
      if (j >= 0) { A[j][r] = P.add(A[j][r], one); A[r][j] = P.add(A[r][j], one); }
      if (i >= 0) { A[i][r] = P.sub(A[i][r], one); A[r][i] = P.sub(A[r][i], one); }
      if (on(e)) b[r] = srcVal(e);
    });
    return { A, b };
  }
  function solve(only, which) {
    const { A, b } = system(only), D = det(A);
    if (!D.size) throw new Error('The equations have no unique solution — check for a loop of voltage sources, or a part of the circuit that only connects through current sources.');
    return which.map(i => { const Ai = A.map((row, r) => row.map((x, c) => c === i ? b[r] : x)); return ratio(det(Ai), D); });
  }

  /* ---- LaTeX ---- */
  const sTex = dom === 'jw' ? '\\omega' : 's';
  const fmtQ = q => {
    const v = Math.abs(q.value);
    if (q.d === 1n && v < 1e6) return (q.n < 0n ? -q.n : q.n).toString();
    let d = q.d; while (d % 2n === 0n) d /= 2n; while (d % 5n === 0n) d /= 5n;
    if (d === 1n && v >= 1e-3 && v < 1e6) { const s = v.toPrecision(12).replace(/\.?0+$/, ''); if (s.replace(/[-.]/g, '').replace(/^0+/, '').length <= 7) return s; }
    if (q.n < 1000n && q.n > -1000n && q.d < 1000n) return `\\tfrac{${q.n < 0n ? -q.n : q.n}}{${q.d}}`;
    const ex = Math.floor(Math.log10(v)), man = +(v / 10 ** ex).toPrecision(4);
    return man === 1 ? `10^{${ex}}` : `${man}\\cdot 10^{${ex}}`;
  };
  const mono = t => {               // { neg, s } for a term, without its power of s
    const vars = [];
    t.e.forEach((x, i) => { if (i && x) vars.push(x === 1 ? VARD[i] : `${VARD[i]}^{${x}}`); });
    const neg = t.c.n < 0n, num = fmtQ(t.c);
    const isOne = t.c.n === t.c.d || t.c.n === -t.c.d;
    return { neg, s: vars.length ? (isOne ? '' : num + (/\\cdot|\\tfrac/.test(num) ? '\\,' : ' ')) + vars.join(' ') : num };
  };
  const join = terms => terms.map((t, i) => (i ? (t.neg ? ' - ' : ' + ') : t.neg ? '-' : '') + t.s).join('') || '0';
  // powers of s descending (LC s^2 + RC s + 1); phasors ascending (1 - omega^2 LC + j omega RC)
  const byPow = (p, v = 0, asc = false) => { const g = new Map(); for (const t of p.values()) { const k = t.e[v], e = t.e.slice(); e[v] = 0; (g.get(k) || g.set(k, []).get(k)).push({ e, c: t.c }); } return [...g.entries()].sort((a, b) => asc ? a[0] - b[0] : b[0] - a[0]); };
  const powTex = (k, x) => k === 0 ? '' : k === 1 ? x : `${x}^{${k}}`;
  const polyTerms = (p, x = sTex) => {
    const out = [];
    for (const [k, ts] of byPow(p, 0, x === '\\omega')) {
      const sp = powTex(k, x);
      const ms = ts.sort((a, b) => cmpE(b.e, a.e)).map(mono);
      if (!k) { out.push(...ms); continue; }
      if (ms.length === 1) { const m = ms[0]; out.push({ neg: m.neg, s: m.s === '1' ? sp : x === '\\omega' ? `${sp} ${m.s}` : `${m.s} ${sp}` }); continue; }
      const allNeg = ms.every(m => m.neg);
      out.push({ neg: allNeg, s: `(${join(allNeg ? ms.map(m => ({ ...m, neg: false })) : ms)})\\,${sp}` });
    }
    return out;
  };
  const polyTex = (p, x) => join(polyTerms(p, x));
  const isOneP = p => p.size === 1 && P.lt(p).e.every(x => !x) && P.lt(p).c.n === P.lt(p).c.d;
  const jwParts = p => { let re = new Map(), im = new Map(); for (const t of p.values()) { const k = ((t.e[0] % 4) + 4) % 4, c = k >= 2 ? t.c.neg() : t.c, m = new Map([[t.e.join(','), { e: t.e, c }]]); if (k % 2) im = P.add(im, m); else re = P.add(re, m); } return { re, im }; };
  const jwTex = p => {
    const { re, im } = jwParts(p), a = polyTerms(re), b = polyTerms(im);
    if (!b.length) return join(a);
    const imS = b.length === 1 ? `j${/^[(\\]/.test(b[0].s) ? '' : '\\,'}${b[0].s}` : `j\\,(${join(b)})`, neg = b.length === 1 && b[0].neg;
    return (a.length ? join(a) + (neg ? ' - ' : ' + ') : neg ? '-' : '') + imS;
  };
  const fracTex = ({ N, D }) => {
    const f = dom === 'jw' ? jwTex : p => polyTex(p);
    if (!N.size) return '0';
    // pull a common symbol factor (usually the source) out of a sum: (1 - omega^2 LC) U
    let top = f(N);
    if (N.size > 1) {
      const m = P.minE(N); m[0] = 0;
      if (m.some(x => x > 0)) {
        const rest = P.mono(N, m.map(x => -x)), fac = m.map((x, i) => x ? (x === 1 ? VARD[i] : `${VARD[i]}^{${x}}`) : '').filter(Boolean).join(' ');
        const r = f(rest); top = /^[^+-]*$/.test(r.slice(1)) ? `${r}\\,${fac}` : `(${r})\\,${fac}`;
      }
    }
    return isOneP(D) ? top : `\\frac{${top}}{${f(D)}}`;
  };
  const sections = [];
  const domName = { time: 'time domain', s: 'Laplace domain, zero initial conditions', jw: 'phasors, angular frequency $\\omega$', dc: 'DC: capacitors open, inductors shorted' }[dom];
  if (opt.kcl !== false && lines.length) sections.push({ title: `Node equations (${domName})`, tex: `\\begin{aligned}\n${lines.join(' \\\\\n')}\n\\end{aligned}` });
  // node voltages
  if (opt.sol !== false && dom !== 'time' && N) {
    const res = solve(null, nodes.map((_, i) => i)), out = [];
    nodes.forEach((nd, i) => {
      const r = res[i];
      const trivial = vsrc.some(e => { const a = nodeOf(e.a), b = nodeOf(e.b); return (a === null && b === nd) || (b === null && a === nd); });
      const pure = [...r.N.values(), ...r.D.values()].every(t => t.e.every(x => !x));
      if (!trivial) out.push(`${nodeTex(nd)} &= ${fracTex(r)}${pure && dom === 'dc' && r.N.size ? '\\,\\mathrm{V}' : ''}`);
    });
    if (out.length) sections.push({ title: 'Node voltages', tex: `\\begin{aligned}\n${out.join(' \\\\\n')}\n\\end{aligned}` });
  }
  // transfer function and differential equation
  const sources = [...vsrc, ...isrc].map(e => ({ id: e.id, tex: valTex(e), kind: KIND[e.t] }));
  const outs = nodes.map((nd, i) => ({ i, tex: nodeTex(nd), base: nd.base }));
  let outI = opt.out != null ? outs.findIndex(o => o.base === opt.out) : -1;
  if (outI < 0) { outI = outs.findIndex(o => /out|aus|2$/i.test(o.base)); if (outI < 0) outI = outs.length - 1; }
  const src = sources.find(s => s.id === opt.src) || sources[0];
  if (opt.tf !== false && src && outs.length && dom !== 'dc') {
    const e = live.find(x => x.id === src.id), p = info.get(e.id);
    const [r] = solve(e.id, [outs[outI].i]);
    // divide by the source value
    const sv = p.sym ? P.v(vi(p.sym)) : P.c(p.q);
    const sv2 = dom === 's' && !p.sym ? P.mul(sv, Sm1) : sv;
    const H = ratio(r.N, P.mul(r.D, sv2));
    if (opt.debug) opt.debug.H = H, opt.debug.syms = syms.slice();
    const outT = outs[outI].tex, inT = src.tex;
    const tl = [];
    if (dom === 'jw') tl.push(`H(j\\omega) &= ${p.sym ? `\\frac{${outT}}{${inT}} = ` : ''}${fracTex(H)}`);
    else {
      const Hs = { ...H };
      const sT = s => dom === 's' ? s : s;
      const outS = dom === 's' ? outT : (outs[outI].base.startsWith('v_') ? outs[outI].base.replace(/^v_/, 'V_') : outs[outI].base) + '(s)';
      const mid = p.sym ? `\\frac{${outS}}{${p.sym}(s)} = ` : '';
      tl.push(`H(s) &= ${mid}${isOneP(Hs.D) ? polyTex(Hs.N) : `\\frac{${polyTex(Hs.N)}}{${polyTex(Hs.D)}}`}`);
      if (dom === 'time') {
        // D(s) Vout = N(s) U  →  differential equation
        const side = (poly, x) => {
          const terms = [];
          for (const [k, ts] of byPow(poly)) {
            const ms = ts.sort((a, b) => cmpE(b.e, a.e)).map(mono), xx = x.replace(/\(t\)$/, '');
            const der = k === 0 ? x : k === 1 ? `\\frac{d${xx}}{dt}` : `\\frac{d^{${k}}${xx}}{dt^{${k}}}`;
            if (ms.length === 1) { const m = ms[0]; terms.push({ neg: m.neg, s: (m.s === '1' ? '' : m.s + (/^[\d.]/.test(der) ? '\\cdot ' : '\\,')) + der }); }
            else { const allNeg = ms.every(m => m.neg); terms.push({ neg: allNeg, s: `(${join(allNeg ? ms.map(m => ({ ...m, neg: false })) : ms)})\\,${der}` }); }
          }
          return join(terms);
        };
        const inTime = p.sym ? dispVar(p.sym) : p.tex;
        tl.push(`${side(H.D, outs[outI].base)} &= ${side(H.N, inTime)}`);
      }
    }
    sections.push({ title: dom === 'time' ? 'Transfer function and differential equation' : 'Transfer function', tex: `\\begin{aligned}\n${tl.join(' \\\\\n')}\n\\end{aligned}` });
  }
  return {
    sections, warnings: [gndNote, ...warn].filter(Boolean), named,
    nodes: nodes.map(nd => ({ x: nd.x, y: nd.y, name: nd.base, labelled: nd.labelled, fixed: !!nd.fixed })),
    sources, outs: outs.map(o => ({ base: o.base, tex: o.tex })), out: outs[outI]?.base ?? null, src: src?.id ?? null,
  };
}

window.SymvoloCircuitEq = { analyze, _test: { Q, P, det, ratio, parseLabel, parseNum, setNV: n => { NV = n; } } };
})();
