/* Symvolo — Feynman diagram → amplitude.
   Reads a drawn diagram as a graph, decides which legs are incoming and outgoing (time runs left
   to right, or bottom to top), routes momenta by conservation with one loop momentum per loop,
   follows every fermion line against its arrow and applies the Feynman rules (Peskin & Schroeder
   conventions, Feynman gauge). The result is the amplitude iM as written from the rules, and the
   same amplitude with phases, couplings and denominators collected and metric tensors contracted. */
(function () {
'use strict';

const BOSON = { photon: 'photon', gluon: 'gluon', wboson: 'W', scalar: 'scalar', chscalar: 'scalar', plain: 'scalar', ghost: 'ghost' };
const isF = t => t === 'fermion' || t === 'antifermion';
const SYMRE = String.raw`(?:\\ell|\\kappa|[pkPKlqr])(?:_\{[^{}]*\}|_\w|'+)*`;
const MOMRE = new RegExp(`^[+-]?\\s*${SYMRE}(?:\\s*[+-]\\s*${SYMRE})*$`);
const ONESYM = new RegExp(`^${SYMRE}$`);
const PARTICLE = /^(?:\\bar\{?\s*)?(?:e|\\mu|\\tau|\\nu|q|u|d|s|c|b|t|\\gamma|g|W|Z|H|h|\\phi|\\pi|\\psi|\\chi|f|\\bar)/;
// a label is a momentum when it reads like one (p, k', p_1 + p_2); "q" alone is a quark unless it has a sign or a subscript
const isMom = (t, et) => { t = String(t || '').trim(); if (!t || !MOMRE.test(t)) return false; return !/^\\bar/.test(t) && !(t === 'q' && isF(et)); };
const greek = ['\\mu', '\\nu', '\\rho', '\\sigma', '\\alpha', '\\beta', '\\lambda', '\\kappa', '\\tau', '\\xi', '\\eta', '\\zeta'];
const colorL = 'abcdfghjklmn'.split('');
// the bare particle name inside a label: e^- → e, \bar q → q, \mu^+ → \mu
function particleBase(t) {
  let s = String(t || '').trim().replace(/\^\{[^{}]*\}|\^[+\-*0]|\^\\pm/g, '').replace(/\\(?:bar|overline)\{([^{}]*)\}/g, '$1').replace(/\\bar\s*/g, '').trim();
  s = s.replace(/[{}]/g, ''); return s;
}
const massOf = lab => { const b = particleBase(lab).trim(); if (!b || b === 'f') return 'm'; if (/^\\?gamma$|^g$/.test(b)) return '0'; return `m_{${b}}`; };

/* ---------- momenta: integer combinations of symbols ---------- */
const LC = { of: (s, c = 1) => new Map([[s, c]]), add(a, b, k = 1) { const r = new Map(a); for (const [s, c] of b) { const v = (r.get(s) || 0) + k * c; if (v) r.set(s, v); else r.delete(s); } return r; } };
function lcTex(m, order) {
  const ts = [...m.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  if (!ts.length) return '0';
  return ts.map(([s, c], i) => `${i ? (c < 0 ? ' - ' : ' + ') : c < 0 ? '-' : ''}${Math.abs(c) === 1 ? '' : Math.abs(c)}${s}`).join('');
}
const single = m => m.size === 1 && Math.abs([...m.values()][0]) === 1;
function sqTex(m, order) { const t = lcTex(m, order); return single(m) && [...m.values()][0] === 1 ? `${t}^2` : `(${t.replace(/^-/, '-')})^2`.replace('(-', '(-'); }
function slash(sym) { const m = /^(\\[A-Za-z]+|[A-Za-z])(.*)$/.exec(sym); return m ? `\\not{${m[1]}}${m[2]}` : `\\not{${sym}}`; }
function slashTex(m, order) {
  const ts = [...m.entries()].sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
  return ts.map(([s, c], i) => `${i ? (c < 0 ? ' - ' : ' + ') : c < 0 ? '-' : ''}${Math.abs(c) === 1 ? '' : Math.abs(c)}${slash(s)}`).join('') || '0';
}

function analyze(d, opt = {}) {
  const warn = [], timeUp = opt.time === 'up';
  const V = new Map(d.v.map(v => [v.id, v]));
  const E = d.e.filter(e => V.has(e.a) && V.has(e.b) && e.a !== e.b && !(V.get(e.a).x === V.get(e.b).x && V.get(e.a).y === V.get(e.b).y));
  const deg = new Map(); for (const e of E) for (const k of [e.a, e.b]) deg.set(k, (deg.get(k) || 0) + 1);
  const ext = new Set([...deg].filter(([, n]) => n === 1).map(([k]) => k));
  const intV = [...deg.keys()].filter(k => !ext.has(k));
  if (!intV.length) throw new Error('Draw at least one vertex where lines meet.');
  const other = (e, v) => e.a === v ? e.b : e.a;
  const tailHead = e => e.t === 'antifermion' ? [e.b, e.a] : [e.a, e.b];   // fermion-number flow
  // incoming or outgoing, from the drawing
  const isIn = (X, Y) => timeUp ? (X.y > Y.y || (X.y === Y.y && X.x < Y.x)) : (X.x < Y.x || (X.x === Y.x && X.y > Y.y));
  const legs = [];
  for (const e of E) {
    const xa = ext.has(e.a), xb = ext.has(e.b);
    if (xa && xb) throw new Error('A line with free ends on both sides is not part of a diagram — connect it to a vertex.');
    if (!xa && !xb) continue;
    const X = V.get(xa ? e.a : e.b), Y = V.get(xa ? e.b : e.a);
    const userMom = e.mom && !e.momAuto ? e.mom : isMom(e.label, e.t) ? e.label : null;
    const name = X.label && !isMom(X.label, e.t) ? X.label : e.label && !isMom(e.label, e.t) ? e.label : isF(e.t) ? 'f' : { photon: '\\gamma', gluon: 'g', wboson: 'W', scalar: 'H', chscalar: '\\phi', plain: '\\phi', ghost: 'c' }[e.t];
    legs.push({ e, X, Y, inc: isIn(X, Y), userMom, name });
  }
  const sortKey = l => timeUp ? l.X.x : l.X.y;
  const ins = legs.filter(l => l.inc).sort((a, b) => sortKey(a) - sortKey(b)), outs = legs.filter(l => !l.inc).sort((a, b) => sortKey(a) - sortKey(b));
  const usedSyms = new Set(legs.map(l => l.userMom).filter(Boolean));
  let k = 0; for (const l of [...ins, ...outs]) { if (l.userMom && ONESYM.test(l.userMom)) l.p = l.userMom; else { let s; do s = `p_{${++k}}`.replace(/_\{(\d)\}/, '_$1'); while (usedSyms.has(s)); l.p = s; usedSyms.add(s); } }
  const legOf = new Map(legs.map(l => [l.e.id, l]));
  // momentum orientation of each line: [from, to]
  const dirOf = new Map();
  for (const e of E) {
    const l = legOf.get(e.id);
    if (l) { const X = l.X.id, Y = l.Y.id; dirOf.set(e.id, l.inc ? [X, Y] : [Y, X]); continue; }
    if (isF(e.t) || e.t === 'ghost' || e.t === 'chscalar') { dirOf.set(e.id, tailHead(e)); continue; }
    const A = V.get(e.a), B = V.get(e.b), fwd = timeUp ? (A.y > B.y || (A.y === B.y && A.x < B.x)) : (A.x < B.x || (A.x === B.x && A.y < B.y));
    dirOf.set(e.id, fwd ? [e.a, e.b] : [e.b, e.a]);
  }
  // loops: chords of a spanning tree of the internal lines carry loop momenta
  const internal = E.filter(e => !legOf.has(e.id));
  const pref = e => { const m = e.mom && !e.momAuto ? e.mom : isMom(e.label, e.t) ? e.label : null; return m && ONESYM.test(m) && !legs.some(l => l.p === m) ? m : null; };
  const uf = new Map(intV.map(v => [v, v])), find = x => { while (uf.get(x) !== x) { uf.set(x, uf.get(uf.get(x))); x = uf.get(x); } return x; };
  const order = [...internal].sort((a, b) => (pref(a) ? 1 : 0) - (pref(b) ? 1 : 0) || (BOSON[a.t] ? 1 : 0) - (BOSON[b.t] ? 1 : 0));
  const chords = [];
  for (const e of order) { const a = find(e.a), b = find(e.b); if (a === b) chords.push(e); else uf.set(a, b); }
  if (new Set(intV.map(find)).size > 1) warn.push('The diagram falls apart into separate pieces; each piece is treated on its own.');
  const loopSyms = [];
  chords.forEach((e, i) => { const s = pref(e) || (chords.length > 1 ? `\\ell_${i + 1}` : '\\ell'); loopSyms.push(s); });
  // solve momentum conservation
  const mom = new Map();
  for (const l of legs) mom.set(l.e.id, LC.of(l.p));
  chords.forEach((e, i) => mom.set(e.id, LC.of(loopSyms[i])));
  let progress = true;
  while (progress) {
    progress = false;
    for (const v of intV) {
      const inc = E.filter(e => e.a === v || e.b === v), unk = inc.filter(e => !mom.has(e.id));
      if (unk.length !== 1) continue;
      let sum = new Map();       // momentum flowing in through the known lines
      for (const e of inc) if (mom.has(e.id)) sum = LC.add(sum, mom.get(e.id), dirOf.get(e.id)[1] === v ? 1 : -1);
      const u = unk[0]; mom.set(u.id, dirOf.get(u.id)[0] === v ? sum : LC.add(new Map(), sum, -1));
      progress = true;
    }
  }
  let qn = 0; for (const e of internal) if (!mom.has(e.id)) mom.set(e.id, LC.of(`q_{${++qn}}`));
  const symOrder = [...ins.map(l => l.p), ...outs.map(l => l.p), ...loopSyms];
  // a user's name for an internal momentum (q) is kept, with its value listed
  const momName = new Map(), defs = [];
  for (const e of internal) { const u = e.mom && !e.momAuto ? e.mom : isMom(e.label, e.t) ? e.label : null; if (u && ONESYM.test(u) && !chords.includes(e) && !legs.some(l => l.p === u)) { momName.set(e.id, u); defs.push(`${u} = ${lcTex(mom.get(e.id), symOrder)}`); } }
  const qOf = e => momName.has(e.id) ? LC.of(momName.get(e.id)) : mom.get(e.id);
  const ordQ = [...symOrder, ...momName.values()];

  /* ---- indices ---- */
  let li = 0, ci = 0; const lorentz = [], colour = [];
  const newL = () => { lorentz.push(li); return li++; }, newC = () => { colour.push(ci); return ci++; };
  const idxAt = new Map();          // `${vertex}|${edge}` → { L, C }
  const needsL = t => BOSON[t] === 'photon' || BOSON[t] === 'gluon' || BOSON[t] === 'W';
  for (const e of E) if (needsL(e.t) || BOSON[e.t] === 'ghost') for (const v of [e.a, e.b]) if (!ext.has(v)) idxAt.set(v + '|' + e.id, { v, L: needsL(e.t) ? newL() : null, C: BOSON[e.t] === 'gluon' || BOSON[e.t] === 'ghost' ? newC() : null });
  const LT = (i, pos) => `\u0001${pos}${i}\u0001`, CT = i => `\u0002${i}\u0002`;      // placeholders, resolved at the end

  /* ---- vertex factors ---- */
  const chainMass = new Map();
  function vertexFactor(v) {
    const inc = E.filter(e => e.a === v || e.b === v), vx = V.get(v);
    const F = inc.filter(e => isF(e.t)), B = inc.filter(e => !isF(e.t)), kind = t => BOSON[t];
    const ix = e => idxAt.get(v + '|' + e.id) || {};
    if (vx.style === 'blob' || vx.style === 'cross') {
      const L = B.filter(e => needsL(e.t)).map(e => LT(ix(e).L, 'u')).join('');
      return vx.style === 'blob' ? { phase: 'i', coup: [], mat: `\\Gamma${L ? `^{${L}}` : ''}`, generic: true } : { phase: 'i', coup: [], mat: `\\delta${L ? `^{${L}}` : ''}`, generic: true, ct: true };
    }
    if (F.length === 2 && B.length === 1) {
      const b = B[0], t = kind(b.t), L = ix(b).L, C = ix(b).C;
      if (t === 'photon') return { phase: '-i', coup: ['e'], mat: `\\gamma^{${LT(L, 'u')}}` };
      if (t === 'gluon') return { phase: '-i', coup: ['g_s'], mat: `\\gamma^{${LT(L, 'u')}} t^{${CT(C)}}` };
      if (t === 'W') return { phase: '-i', coup: ['g_W'], mat: `\\gamma^{${LT(L, 'u')}} P_L` };
      if (t === 'scalar') return { phase: '-i', coup: ['y'], mat: '' };
    }
    if (F.length === 2 && !B.length) return { phase: 'i', coup: [], mat: '\\delta', generic: true, ct: true };
    if (!F.length) {
      const gl = B.filter(e => kind(e.t) === 'gluon'), sc = B.filter(e => kind(e.t) === 'scalar');
      if (gl.length === 3 && B.length === 3) {
        // all momenta into the vertex
        const kin = gl.map(e => { const m = qOf(e); return dirOf.get(e.id)[1] === v ? m : LC.add(new Map(), m, -1); });
        const [a, b, c] = gl.map(e => ix(e)), L = x => LT(x.L, 'u'), Cc = x => CT(x.C);
        const diff = (x, y) => `(${lcTex(LC.add(x, y, -1), ordQ)})`;
        return { phase: '1', coup: ['g_s'], std: `f^{${Cc(a)}${Cc(b)}${Cc(c)}}\\left[g^{${L(a)}${L(b)}}${diff(kin[0], kin[1])}^{${L(c)}} + g^{${L(b)}${L(c)}}${diff(kin[1], kin[2])}^{${L(a)}} + g^{${L(c)}${L(a)}}${diff(kin[2], kin[0])}^{${L(b)}}\\right]` };
      }
      if (gl.length === 4 && B.length === 4) {
        const [a, b, c, dd] = gl.map(e => ix(e)), L = x => LT(x.L, 'u'), Cc = x => CT(x.C), e5 = 'e';
        return { phase: '-i', coup: ['g_s', 'g_s'], std: `\\left[f^{${Cc(a)}${Cc(b)}${e5}}f^{${Cc(c)}${Cc(dd)}${e5}}(g^{${L(a)}${L(c)}}g^{${L(b)}${L(dd)}} - g^{${L(a)}${L(dd)}}g^{${L(b)}${L(c)}}) + f^{${Cc(a)}${Cc(c)}${e5}}f^{${Cc(b)}${Cc(dd)}${e5}}(g^{${L(a)}${L(b)}}g^{${L(c)}${L(dd)}} - g^{${L(a)}${L(dd)}}g^{${L(b)}${L(c)}}) + f^{${Cc(a)}${Cc(dd)}${e5}}f^{${Cc(b)}${Cc(c)}${e5}}(g^{${L(a)}${L(b)}}g^{${L(c)}${L(dd)}} - g^{${L(a)}${L(c)}}g^{${L(b)}${L(dd)}})\\right]` };
      }
      if (sc.length === B.length && (B.length === 3 || B.length === 4) && !B.some(e => e.t === 'chscalar')) return { phase: '-i', coup: ['\\lambda'], std: '' };
      const gh = B.filter(e => kind(e.t) === 'ghost'), ch = B.filter(e => e.t === 'chscalar'), ph = B.filter(e => kind(e.t) === 'photon');
      // momentum of a line flowing out of this vertex
      const outOf = e => { const m = qOf(e); return dirOf.get(e.id)[0] === v ? m : LC.add(new Map(), m, -1); };
      if (gh.length === 2 && gl.length === 1 && B.length === 3) {
        const go = gh.find(e => e.a === v) || gh[0], gi = gh.find(e => e !== go), g = gl[0];
        return { phase: '-1', coup: ['g_s'], std: `f^{${CT(ix(g).C)}${CT(ix(go).C)}${CT(ix(gi).C)}}\\,${paren(outOf(go))}^{${LT(ix(g).L, 'u')}}` };
      }
      if (ch.length === 2 && ph.length === 1 && B.length === 3) {
        const ci = ch.find(e => e.b === v) || ch[0], co = ch.find(e => e !== ci);
        return { phase: '-i', coup: ['e'], std: `${paren(LC.add(LC.add(new Map(), outOf(ci), -1), outOf(co)))}^{${LT(ix(ph[0]).L, 'u')}}` };
      }
      if (ch.length === 2 && ph.length === 2 && B.length === 4) return { phase: '2i', coup: ['e', 'e'], std: `g^{${LT(ix(ph[0]).L, 'u')}${LT(ix(ph[1]).L, 'u')}}` };
    }
    const L = B.filter(e => needsL(e.t)).map(e => LT(ix(e).L, 'u')).join('');
    warn.push('Some vertices have no standard rule here and are written as $iV$ — replace them with the rule of your theory.');
    return { phase: 'i', coup: [], mat: `V${L ? `^{${L}}` : ''}`, std: F.length ? undefined : `V${L ? `^{${L}}` : ''}`, generic: true };
  }
  function paren(m) { const t = lcTex(m, ordQ); return single(m) && !t.startsWith('-') ? t : `(${t})`; }
  const VF = new Map(intV.map(v => [v, vertexFactor(v)]));

  /* ---- propagators and external factors ---- */
  const coupTex = { e: 'e', g_s: 'g_s', g_W: '\\frac{g}{\\sqrt{2}}', y: 'y', '\\lambda': '\\lambda' };
  const phaseTex = p => ({ 1: '', '-1': '-', i: 'i', '-i': '-i' })[p];
  function propOf(e, mass) {
    const q = qOf(e), t = isF(e.t) ? 'f' : BOSON[e.t], [u, w] = [e.a, e.b].map(v => idxAt.get(v + '|' + e.id) || {});
    const q2 = sqTex(q, ordQ);
    if (t === 'f') { const m = mass; return { phase: 'i', num: `${slashTex(q, ordQ)}${m === '0' ? '' : ` + ${m}`}`, den: m === '0' ? q2 : `${q2} - ${m}^2` }; }
    if (t === 'photon') return { phase: '-i', num: `g_{${LT(u.L, 'd')}${LT(w.L, 'd')}}`, den: q2, metric: [u.L, w.L] };
    if (t === 'gluon') return { phase: '-i', num: `g_{${LT(u.L, 'd')}${LT(w.L, 'd')}}\\delta^{${CT(u.C)}${CT(w.C)}}`, den: q2, metric: [u.L, w.L], delta: [u.C, w.C] };
    if (t === 'W') return { phase: '-i', num: `g_{${LT(u.L, 'd')}${LT(w.L, 'd')}}`, den: `${q2} - M_W^2`, metric: [u.L, w.L] };
    if (t === 'ghost') return { phase: 'i', num: `\\delta^{${CT(u.C)}${CT(w.C)}}`, den: q2, delta: [u.C, w.C] };
    const pb = particleBase(e.label).trim(), m = pb && !isMom(e.label, e.t) ? `m_{${pb}}` : 'm';
    return { phase: 'i', num: '', den: `${q2} - ${m}^2` };
  }
  const polOf = l => {
    const t = BOSON[l.e.t], ix = idxAt.get(l.Y.id + '|' + l.e.id) || {};
    if (t === 'photon' || t === 'W') return `\\epsilon${l.inc ? '' : '^*'}_{${LT(ix.L, 'd')}}(${l.p})`;
    if (t === 'gluon') return `\\epsilon^{${l.inc ? '' : '*'}${CT(ix.C)}}_{${LT(ix.L, 'd')}}(${l.p})`;
    return '';
  };

  /* ---- fermion lines, followed against the arrow ---- */
  const fEdges = E.filter(e => isF(e.t)), seenF = new Set(), chains = [];
  const headOf = new Map(), tailOf = new Map();
  for (const e of fEdges) { const [t, h] = tailHead(e); (headOf.get(h) || headOf.set(h, []).get(h)).push(e); (tailOf.get(t) || tailOf.set(t, []).get(t)).push(e); }
  const label4 = e => e.label && !isMom(e.label, e.t) ? e.label : null;
  function walk(start, closed) {
    const items = []; let e = start, mass = null; const path = [e];
    // mass of the line: from a particle label on it or its ends
    let guard = 0;
    while (true) {
      if (++guard > 200) break;
      const [t] = tailHead(e); seenF.add(e.id);
      const l = legOf.get(e.id);
      if (!l) items.push({ k: 'prop', e });
      if (l && l.X.id === t) { items.push({ k: 'spin', l, bar: false }); break; }   // external end of the line
      const vf = VF.get(t); items.push({ k: 'vtx', v: t, vf });
      const nxt = (headOf.get(t) || []).filter(x => !seenF.has(x.id) || (closed && x === start));
      if (!nxt.length || (closed && nxt[0] === start)) break;
      e = nxt[0]; path.push(e);
    }
    for (const x of path) { const lb = label4(x) || (legOf.get(x.id)?.name); if (lb && lb !== 'f') { mass = massOf(lb); break; } }
    return { items, mass: mass || 'm' };
  }
  for (const l of legs.filter(l => isF(l.e.t) && tailHead(l.e)[1] === l.X.id)) {          // arrow ends at an external point
    const w = walk(l.e, false); chains.push({ head: l, items: [{ k: 'spin', l, bar: true }, ...w.items.filter(x => !(x.k === 'spin' && x.l === l))], mass: w.mass });
  }
  for (const e of fEdges) if (!seenF.has(e.id)) { const w = walk(e, true); const r = w.items.findIndex(x => x.k === 'vtx'); chains.push({ loop: true, items: r > 0 ? [...w.items.slice(r), ...w.items.slice(0, r)] : w.items, mass: w.mass }); }
  const inChain = new Set(chains.flatMap(c => c.items.filter(x => x.k === 'vtx').map(x => x.v)));
  // order lines as they are read: incoming side first, then top to bottom
  const tpos = v => timeUp ? -V.get(v).y : V.get(v).x, spos = v => timeUp ? V.get(v).x : V.get(v).y;
  const avg = (c, f) => { const vs = c.items.filter(x => x.k === 'vtx').map(x => f(x.v)); return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : 0; };
  chains.sort((a, b) => (a.loop ? 1 : 0) - (b.loop ? 1 : 0) || avg(a, tpos) - avg(b, tpos) || avg(a, spos) - avg(b, spos));

  /* ---- assemble ---- */
  const extPolAt = new Map(); for (const l of legs) if (!isF(l.e.t)) { const p = polOf(l); if (p) (extPolAt.get(l.Y.id) || extPolAt.set(l.Y.id, []).get(l.Y.id)).push(p); }
  const usedPol = new Set();
  const spinTex = (l, bar) => { const inc = l.inc; const u = bar ? (inc ? '\\bar{v}' : '\\bar{u}') : (inc ? 'u' : 'v'); return `${u}(${l.p})`; };
  const cTex = c => { const x = c.length ? coupTex[c[0]] : ''; return x; };
  const coupList = list => { const n = {}; list.forEach(c => n[c] = (n[c] || 0) + 1); return Object.entries(n).map(([c, k]) => k === 1 ? coupTex[c] : `${coupTex[c]}^${k}`).join(''); };
  const vtxRaw = vf => { const ph = vf.phase === '1' ? '' : vf.phase === '-1' ? '-' : vf.phase, cp = coupList(vf.coup); return `\\left(${ph}${cp}${vf.mat ?? vf.std ?? ''}\\right)`; };
  const chainRaw = [], bosRaw = [], extraRaw = [], colParts = { chains: [], extra: [], pols: [] };
  let phase = 0, sign = 1; const coup = {}, dens = [], metrics = [], deltas = [];
  let num = 1; const addPhase = p => { if (p === '2i') { num *= 2; p = 'i'; } if (p === 'i') phase++; else if (p === '-i') { phase++; sign = -sign; } else if (p === '-1') sign = -sign; };
  const addCoup = list => list.forEach(c => { coup[c] = (coup[c] || 0) + 1; });
  for (const c of chains) {
    const raw = [], col = [], outside = [];
    for (const it of c.items) {
      if (it.k === 'spin') { raw.push(spinTex(it.l, it.bar)); col.push(spinTex(it.l, it.bar)); continue; }
      if (it.k === 'vtx') {
        const vf = it.vf; raw.push(vtxRaw(vf)); addPhase(vf.phase); addCoup(vf.coup);
        if (vf.mat) col.push(vf.mat);
        // polarisation vectors: beside their vertex on an open line, in front of a trace
        for (const p of extPolAt.get(it.v) || []) { (c.loop ? outside : raw).push(p); colParts.pols.push(p); usedPol.add(p); }
        continue;
      }
      const pr = propOf(it.e, c.mass); raw.push(`\\frac{i(${pr.num})}{${pr.den}}`); addPhase('i'); dens.push(pr.den); col.push(`(${pr.num})`);
    }
    if (c.loop) { sign = -sign; chainRaw.push(`${outside.join('\\,')}${outside.length ? '\\,' : ''}(-1)\\,\\mathrm{Tr}\\left[${raw.join('\\,')}\\right]`); colParts.chains.push(`\\mathrm{Tr}\\left[${col.join('\\,')}\\right]`); }
    else { chainRaw.push(raw.join('\\,')); colParts.chains.push(`\\left[${col.join('\\,')}\\right]`); }
  }
  for (const e of internal) {
    if (isF(e.t)) continue;
    const pr = propOf(e); pr.ends = [e.a, e.b]; bosRaw.push(`\\frac{${pr.phase === '-i' ? '-i' : 'i'}${pr.num}}{${pr.den}}`); addPhase(pr.phase); dens.push(pr.den);
    // contract the metric unless both ends are three- or four-boson vertices with sums of terms
    const cx = pr.ends.map(v => !!VF.get(v)?.std);
    if (pr.metric && !(cx[0] && cx[1])) metrics.push([...pr.metric, cx]); else if (pr.metric) colParts.extra.push(pr.num.replace(/\\delta\^\{[^{}]*\}/, ''));
    if (pr.delta) deltas.push(pr.delta);
    if (!pr.metric && !pr.delta && pr.num) colParts.extra.push(pr.num);
  }
  // closed ghost loops: −1 each
  const ghE = E.filter(e => e.t === 'ghost'), gp = new Map(); const gf = x => { while (gp.get(x) !== x) x = gp.get(x); return x; };
  for (const e of ghE) for (const v of [e.a, e.b]) if (!gp.has(v)) gp.set(v, v);
  for (const e of ghE) gp.set(gf(e.a), gf(e.b));
  const ghostLoops = new Set(ghE.map(e => gf(e.a))).size - new Set(ghE.filter(e => ext.has(e.a) || ext.has(e.b)).map(e => gf(e.a))).size;
  for (let i = 0; i < ghostLoops; i++) sign = -sign;
  if (ghostLoops) extraRaw.push('(-1)');
  for (const v of intV) if (!inChain.has(v)) {
    const vf = VF.get(v); extraRaw.push(vtxRaw(vf)); addPhase(vf.phase); addCoup(vf.coup); if (vf.std || vf.mat) colParts.extra.push(vf.std || vf.mat);
    for (const p of extPolAt.get(v) || []) { extraRaw.push(p); colParts.pols.push(p); usedPol.add(p); }
  }
  // read as on paper: first line, the bosons exchanged, then the next lines
  const rawParts = chainRaw.length >= 2 ? [chainRaw[0], ...bosRaw, ...chainRaw.slice(1), ...extraRaw] : [...chainRaw, ...extraRaw, ...bosRaw];
  const loops = loopSyms.map(s => `\\int\\!\\frac{d^4${s}}{(2\\pi)^4}\\,`).join('');

  /* ---- resolve index placeholders ---- */
  const resolve = (tex, merge) => {
    const name = new Map(), cname = new Map(), first = new Map(); let gi = 0, cc = 0;
    const findL = i => { while (merge.L.has(i)) i = merge.L.get(i); return i; }, findC = i => { while (merge.C.has(i)) i = merge.C.get(i); return i; };
    tex = tex.replace(/\u0001([ud])(\d+)\u0001/g, (m, pos, i) => {
      const r = findL(+i); if (!name.has(r)) name.set(r, greek[gi++ % greek.length]);
      if (merge.flip && merge.A.has(r)) { if (!first.has(r)) first.set(r, pos); else if (first.get(r) === pos) return `\u0003${pos === 'u' ? 'd' : 'u'}${name.get(r)}\u0003`; }
      if (merge.flip && merge.F.has(+i)) return `\u0003${pos === 'u' ? 'd' : 'u'}${name.get(r)}\u0003`;
      return `\u0003${pos}${name.get(r)}\u0003`;
    });
    tex = tex.replace(/\u0002(\d+)\u0002/g, (m, i) => { const r = findC(+i); if (!cname.has(r)) cname.set(r, colorL[cc++ % colorL.length]); return cname.get(r); });
    // an index that flipped from upper to lower: move it out of ^{…} into _{…}
    tex = tex.replace(/\^\{\u0003d([^\u0003]+)\u0003\}/g, '_{$1}').replace(/_\{\u0003u([^\u0003]+)\u0003\}/g, '^{$1}').replace(/\u0003[ud]([^\u0003]+)\u0003/g, '$1');
    // symmetric tensors: write their indices in alphabetical (Greek) order
    const gi2 = x => greek.indexOf(x);
    tex = tex.replace(/([gδ]|\\delta)([_^])\{(\\[a-z]+|[a-z])(\\[a-z]+|[a-z])\}/g, (m, g, pos, x, y) => {
      const o = g === 'g' ? gi2(x) > gi2(y) : x > y; return o ? `${g}${pos}{${y}${x}}` : m; });
    return tex;
  };
  const raw = resolve(`i\\mathcal{M} = ${loops}${rawParts.join('\\,')}`, { L: new Map(), C: new Map(), F: new Set() });
  // collected: metric tensors and colour deltas contracted
  const mergeL = new Map(), mergeC = new Map();
  const flipL = new Set(), autoL = new Set();
  for (const [a, b, cx] of metrics) if (a != null && b != null) { mergeL.set(b, a); if (cx[1]) flipL.add(a); else if (cx[0]) flipL.add(b); else autoL.add(a); }
  for (const [a, b] of deltas) if (a != null && b != null) mergeC.set(b, a);
  const r4 = phase % 4, sgn = sign * (r4 >= 2 ? -1 : 1), ph = (sgn < 0 ? '-' : '') + (num > 1 ? num : '') + (r4 % 2 ? 'i' : '');
  const cps = Object.entries(coup).map(([c, n]) => {
    if (c === 'g_W') return n % 2 === 0 ? (n === 2 ? '\\frac{g^2}{2}' : `\\frac{g^{${n}}}{${2 ** (n / 2)}}`) : (n === 1 ? '\\frac{g}{\\sqrt{2}}' : `\\frac{g^{${n}}}{${2 ** ((n - 1) / 2)}\\sqrt{2}}`);
    return n === 1 ? coupTex[c] : `${coupTex[c]}^${n > 9 ? `{${n}}` : n}`;
  }).join(' ');
  const numer = [...colParts.chains, ...colParts.extra].filter(Boolean).join('\\,');
  const topLevelSum = x => { let dpt = 0; for (const ch of x) { if ('({['.includes(ch)) dpt++; else if (')}]'.includes(ch)) dpt--; else if (!dpt && (ch === '+' || ch === '-')) return true; } return false; };
  const denTex = dens.map(x => dens.length > 1 && topLevelSum(x) ? `\\left[${x}\\right]` : x).join('\\,');
  let pre = ph + cps; if (pre === '-') pre = '-'; 
  const pols = colParts.pols.join('\\,');
  let col = `${pre}${pre && pre !== '-' ? '\\,' : ''}${loops}${pols}${pols ? '\\,' : ''}${denTex ? `\\frac{${numer || '1'}}{${denTex}}` : numer || (pre && pre !== '-' ? '' : '1')}`.replace(/\\,$/, '');
  col = resolve(`i\\mathcal{M} = ${col}`, { L: mergeL, C: mergeC, F: flipL, A: autoL, flip: true });

  /* ---- sections ---- */
  const sections = [];
  const procIn = ins.map(l => `${l.name}(${l.p})`).join('\\,'), procOut = outs.map(l => `${l.name}(${l.p})`).join('\\,');
  const cons = ins.map(l => l.p).sort().join() === outs.map(l => l.p).sort().join() ? '' : `${ins.map(l => l.p).join(' + ') || '0'} = ${outs.map(l => l.p).join(' + ') || '0'}`;
  if (opt.process !== false) sections.push({ title: 'Process and momenta', tex: `\\begin{aligned}\n&${procIn || '\\varnothing'} \\;\\to\\; ${procOut || '\\varnothing'}${cons || defs.length ? `\\\\\n&${[cons, ...defs].filter(Boolean).join(',\\quad ')}` : ''}\n\\end{aligned}` });
  if (opt.rules !== false) sections.push({ title: 'Amplitude from the Feynman rules', tex: raw });
  if (opt.collected !== false) sections.push({ title: 'Collected (metric tensors contracted)', tex: col });
  const notes = [`Time runs ${timeUp ? 'from bottom to top' : 'from left to right'}; QED vertex $-ie\\gamma^\\mu$, Feynman gauge. Symmetry factors and relative signs between diagrams are not included.`];
  if (loopSyms.length) notes.push(`${loopSyms.length === 1 ? 'The loop is' : 'The loops are'} integrated over ${loopSyms.map(s => '$' + s + '$').join(', ')}.`);
  if (chains.some(c => c.loop)) notes.push('A closed fermion loop gives a trace and a factor $-1$.');
  if (ghostLoops) notes.push('A closed ghost loop gives a factor $-1$.');
  // momentum labels to write on the drawing: arrows follow the momentum flow
  const userMom = e => (e.mom && !e.momAuto) || isMom(e.label, e.t);
  const labels = E.filter(e => !userMom(e)).map(e => { const [f] = dirOf.get(e.id); return { id: e.id, mom: lcTex(mom.get(e.id), symOrder), rev: f !== e.a }; });
  return { sections, warnings: [...new Set([...notes, ...warn])], labels };
}

// the diagram with the routed momenta written on its lines (lines the user labelled keep their own)
function withMomenta(d, labels) {
  const out = JSON.parse(JSON.stringify(d)), by = new Map(labels.map(l => [l.id, l]));
  const V = new Map(out.v.map(v => [v.id, v])), deg = new Map();
  for (const e of out.e) for (const k of [e.a, e.b]) deg.set(k, (deg.get(k) || 0) + 1);
    for (const e of out.e) {
    const l = by.get(e.id); if (!l) continue;
    e.mom = l.mom; e.momRev = l.rev; e.momAuto = true; delete e.momSide;
    // on a free line, put the momentum on the side away from the other lines at its vertex
    const A = V.get(e.a), B = V.get(e.b);
    if (A && B && (deg.get(e.a) === 1) !== (deg.get(e.b) === 1) && !e.label) {
      const Y = deg.get(e.a) === 1 ? B : A, L = Math.hypot(B.x - A.x, B.y - A.y) || 1, nx = (B.y - A.y) / L, ny = -(B.x - A.x) / L;
      let sx = 0, sy = 0;
      for (const f of out.e) { if (f === e || (f.a !== Y.id && f.b !== Y.id)) continue; const Z = V.get(f.a === Y.id ? f.b : f.a); if (!Z) continue; const l = Math.hypot(Z.x - Y.x, Z.y - Y.y) || 1; sx += (Z.x - Y.x) / l; sy += (Z.y - Y.y) / l; }
      const dot = nx * sx + ny * sy;
      if (Math.abs(dot) > 1e-6) e.momSide = dot > 0 ? -1 : 1;
    }
    // on a curved line, outside the bulge (a loop keeps its momenta outside)
    else if (A && B && e.bend && !e.label) e.momSide = Math.sign(e.bend);
  }
  return out;
}
const clearAuto = d => { const out = JSON.parse(JSON.stringify(d)); for (const e of out.e) if (e.momAuto) { e.mom = ''; delete e.momRev; delete e.momAuto; delete e.momSide; } return out; };
window.SymvoloFeynman = { analyze, withMomenta, clearAuto };
})();
