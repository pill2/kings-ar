/* Turns one piece into what a fabricator needs: fittings and holes measured from end A, and where the camera cards sit. Metres in, millimetres out. */
(function (root) {
const snapD = x => Math.abs(x - Math.round(x)) < .16 ? Math.round(x) : Math.round(x * 10) / 10; // facets make an 18 hole read 18.1
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], len = a => Math.hypot(a[0], a[1], a[2]), scale = (a, s) => a.map(x => x * s), add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
function open(job, buf) { // buf: ArrayBuffer B|V|X
  const n = job.parts.length + job.soft.length, B = new Float32Array(buf, 0, n * 6); let nv = 0, ni = 0; const off = [];
  const each = (a, k) => { off.push([nv, ni, a[k], a[k + 1]]); nv += a[k]; ni += a[k + 1]; };
  job.parts.forEach(p => each(p, 7)); job.soft.forEach(p => each(p, 1));
  const V = new Uint16Array(buf, n * 24, nv * 3), at = n * 24 + nv * 6; const X = job.wide ? new Uint32Array(buf.slice(at)) : new Uint16Array(buf, at, ni);
  const part = i => { const [v, x, c, d] = off[i], P = new Float32Array(c * 3); for (let j = 0; j < c * 3; j++) { const k = j % 3; P[j] = B[i * 6 + k] + V[v * 3 + j] / 65535 * B[i * 6 + 3 + k]; } return { P, I: X.subarray(x, x + d) }; };
  return { part, soft: i => part(job.parts.length + i) };
}
// flat faces, then closed loops inside them that lie on a circle = holes
function holes(P, I) {
  // The stored shape is rounded to a 16-bit grid, so the corners of one flat face sit a fraction of a millimetre off it.
  // Faces are found from the biggest triangles first; every other triangle joins the face its three corners lie on.
  const faces = new Map(), out = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const tol = Math.max(1.5e-4, 2.5 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 65535), tris = [], fl = [], flat = [];
  for (let i = 0; i < I.length; i += 3) { const a = [P[I[i] * 3], P[I[i] * 3 + 1], P[I[i] * 3 + 2]], b = [P[I[i + 1] * 3], P[I[i + 1] * 3 + 1], P[I[i + 1] * 3 + 2]], c = [P[I[i + 2] * 3], P[I[i + 2] * 3 + 1], P[I[i + 2] * 3 + 2]]; const n = cross(sub(b, a), sub(c, a)), m = len(n); if (m < 1e-12 || m / Math.max(len(sub(b, a)), len(sub(c, b)), len(sub(a, c))) < tol) { flat.push({ i, a, b, c }); continue; } tris.push({ i, a, b, c, u: scale(n, 1 / m), ar: m / 2 }); }
  tris.sort((x, y) => y.ar - x.ar);
  for (const t of tris) { let f = null; for (const g of fl) if (dot(g.n, t.u) > 0 && Math.abs(dot(g.n, t.a) - g.d) < tol && Math.abs(dot(g.n, t.b) - g.d) < tol && Math.abs(dot(g.n, t.c) - g.d) < tol) { f = g; break; } if (!f) { if (t.ar < 2e-5) continue; fl.push(f = { n: t.u, d: dot(t.u, t.a), t: [], ar: 0 }); faces.set(fl.length, f); } f.t.push(I[t.i], I[t.i + 1], I[t.i + 2]); f.ar += t.ar; }
  // a triangle with no area, or thinner than the rounding, has no reliable facing direction: it belongs to the face whose
  // triangles share its edges; left out, it leaves a spike on a hole's edge
  const on = (g, t) => Math.abs(dot(g.n, t.a) - g.d) < tol && Math.abs(dot(g.n, t.b) - g.d) < tol && Math.abs(dot(g.n, t.c) - g.d) < tol, put = (g, t) => { for (let j = 0; j < 3; j++) { g.t.push(I[t.i + j]); if (g.E) g.E.add(I[t.i + j] + '_' + I[t.i + (j + 1) % 3]); } };
  let pend = flat, moved = true; while (pend.length && moved) { moved = false; const rest = []; for (const t of pend) { const e = [[I[t.i], I[t.i + 1]], [I[t.i + 1], I[t.i + 2]], [I[t.i + 2], I[t.i]]]; let best = null, bs = 0; for (const g of fl) { if (!on(g, t)) continue; if (!g.E) { g.E = new Set(); for (let i = 0; i < g.t.length; i += 3) for (let j = 0; j < 3; j++) g.E.add(g.t[i + j] + '_' + g.t[i + (j + 1) % 3]); } const s = e.filter(([a, b]) => g.E.has(b + '_' + a)).length; if (s > bs) { bs = s; best = g; } } if (best) { put(best, t); moved = true; } else rest.push(t); } pend = rest; }
  for (const t of pend) { const g = fl.find(g => on(g, t)); if (g) put(g, t); }
  for (const f of faces.values()) {
    if (f.t.length < 24) continue; const E = new Map();
    for (let i = 0; i < f.t.length; i += 3) for (let j = 0; j < 3; j++) { const a = f.t[i + j], b = f.t[i + (j + 1) % 3], r = b + '_' + a; if (E.has(r)) E.delete(r); else E.set(a + '_' + b, [a, b]); }
    const nx = new Map(); for (const [a, b] of E.values()) { if (!nx.has(a)) nx.set(a, []); nx.get(a).push(b); }
    while (nx.size) { const s = nx.keys().next().value, L = [s]; let q = s, g = 0; while (g++ < 5000) { const o = nx.get(q); if (!o) break; const b = o.pop(); if (!o.length) nx.delete(q); if (b === s) break; L.push(b); q = b; } if (L.length < 8) continue;
      const pt = L.map(i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]), lo = [0, 1, 2].map(k => Math.min(...pt.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...pt.map(p => p[k])));
      let c = [0, 1, 2].map(k => pt.reduce((s, p) => s + p[k], 0) / pt.length), r = pt.map(p => len(sub(p, c))), R = r.reduce((a, b) => a + b) / r.length;
      let area = [0, 0, 0]; for (let i = 1; i < pt.length - 1; i++) area = add(area, cross(sub(pt[i], pt[0]), sub(pt[i + 1], pt[0]))); if (dot(area, f.n) > 0) continue; // outer edge, not a hole
      const D = Math.max(...r) * 2000; if (D < 6 || D > 130) continue; if (Math.max(...r) - Math.min(...r) < R * .04) out.push({ c, d: snapD(D), n: f.n });
      else { const u = sub(pt.reduce((a, b) => len(sub(b, c)) > len(sub(a, c)) ? b : a), c), U = scale(u, 1 / len(u)), W = cross(f.n, U); const w = Math.max(...pt.map(p => Math.abs(dot(sub(p, c), W)))) * 2000, l = Math.max(...pt.map(p => Math.abs(dot(sub(p, c), U)))) * 2000; if (w > 6 && w < 60 && Math.abs(len(area) / 2 * 1e6 / (Math.PI * w * w / 4 + (l - w) * w) - 1) < .08) out.push({ c, d: snapD(w), slot: snapD(l), n: f.n }); } } }
  // same hole seen on both faces of the plate counts once
  const uniq = []; for (const h of out) { const t = uniq.find(q => Math.abs(q.d - h.d) < .6 && Math.abs(Math.abs(dot(q.n, h.n)) - 1) < .01 && (() => { const s = sub(h.c, q.c), a = dot(s, q.n); return Math.abs(a) < .09 && len(sub(s, scale(q.n, a))) < .0015; })()); if (t) t.t = Math.max(t.t || 0, Math.abs(dot(sub(h.c, t.c), t.n))); else uniq.push(h); }
  return uniq;
}
// two card sizes, told apart by their pattern: big 130 square (marker 110) for members, small 80 (marker 60) for short pieces. Marker starts 10 in from both working edges.
const CARDS = [{ size: 130, mark: 110, add: 0 }, { size: 80, mark: 60, add: 8 }], EDGE = 10;
function detail(job, G, i, SH) {
  const pc = job.pieces[i], ids = Array.from({ length: pc.s[1] }, (_, k) => pc.s[0] + k), ps = ids.map(id => { const g = G.part(id), a = job.parts[id]; return { id, nm: a[0], sec: a[1], mark: a[2], mat: a[3], kg: a[4], L: a[5], P: g.P, I: g.I, S: SH(g.P) }; });
  const fit = p => /^\s*(PL|PLT|FL|FLT|PLATE|FLAT)\s*-?\d/i.test(p.sec) || /^(plate|cleat|stiff|gusset|shim)/i.test(p.nm);
  const cand = ps.filter(p => !fit(p)), M = (cand.length ? cand : ps).reduce((a, b) => b.kg > a.kg * 1.001 ? b : a);
  let u = M.S.ax[0].slice(); // end A: the lower end, else the end with the smaller x then y
  if (Math.abs(u[2]) > .1 ? u[2] < 0 : Math.abs(u[0]) > .1 ? u[0] < 0 : u[1] < 0) u = scale(u, -1);
  // top face: whichever cross axis points most upward; a column uses the +y side
  let [v, w] = [M.S.ax[1], M.S.ax[2]], hv = M.S.h[1], hw = M.S.h[2]; const up = Math.abs(u[2]) > .9 ? [0, 1, 0] : [0, 0, 1]; if (Math.abs(dot(w, up)) > Math.abs(dot(v, up))) { [v, w] = [w, v];[hv, hw] = [hw, hv]; } if (dot(v, up) < 0) v = scale(v, -1); w = cross(u, v);
  const O = sub(M.S.mid, scale(u, M.S.h[0])), loc = p => { const d = sub(p, O); return [dot(d, u) * 1000, dot(d, v) * 1000, dot(d, w) * 1000]; }; // x along from end A, y up from the centre line, z to the right looking from end A
  const span = p => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let j = 0; j < p.P.length; j += 3) { const q = loc([p.P[j], p.P[j + 1], p.P[j + 2]]); for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; } } return [lo, hi]; };
  const H = [hv * 1000, hw * 1000], L = M.S.h[0] * 2000;
  for (const p of ps) { [p.lo, p.hi] = span(p); p.holes = p.P.length < 90000 ? holes(p.P, p.I).map(h => { const c = loc(h.c), n = [dot(h.n, u), dot(h.n, v), dot(h.n, w)]; return { x: c[0], y: c[1], z: c[2], d: h.d, slot: h.slot, n }; }) : []; p.main = p === M; p.fit = p !== M;
    if (p !== M) { const c = [0, 1, 2].map(k => (p.lo[k] + p.hi[k]) / 2); p.face = p.hi[0] < 1.5 ? 'end A' : p.lo[0] > L - 1.5 ? 'end B' : p.lo[1] > H[0] - 2 ? 'top' : p.hi[1] < -H[0] + 2 ? 'underside' : p.lo[2] > H[1] - 2 ? 'right side' : p.hi[2] < -H[1] + 2 ? 'left side' : Math.abs(c[1]) < H[0] && Math.abs(c[2]) < H[1] ? (Math.abs(c[2]) < 3 ? 'in the web line' : c[2] > 0 ? 'inside, right' : 'inside, left') : 'alongside'; } }
  // cards: number 1-4 at end A (top, right, underside, left), 5-8 at end B. Card corner sits on the corner of the face.
  const cards = [], F = [[0, 1, 0], [0, 0, 1], [0, -1, 0], [0, 0, -1]], names = ['top', 'right side', 'underside', 'left side'];
  const tri = []; { const { P, I } = M; for (let j = 0; j < I.length; j++) { tri.push(loc([P[I[j] * 3], P[I[j] * 3 + 1], P[I[j] * 3 + 2]])); } }
  const solid = (n, h, q) => { for (let j = 0; j < tri.length; j += 3) { const [a, b, c] = [tri[j], tri[j + 1], tri[j + 2]]; if (Math.abs(dot(a, n) - h) > 1 || Math.abs(dot(b, n) - h) > 1 || Math.abs(dot(c, n) - h) > 1) continue; const s = [[a, b], [b, c], [c, a]].map(([s, e]) => dot(cross(sub(e, s), sub(q, s)), n)); if (s.every(x => x >= -1e-6) || s.every(x => x <= 1e-6)) return true; } return false; };
  for (let e = 0; e < 2; e++) F.forEach((n, k) => { const h = k % 2 ? H[1] : H[0], half = k % 2 ? H[0] : H[1], X = e ? [-1, 0, 0] : [1, 0, 0], Y = cross(n, X), o = add(add([e ? L : 0, 0, 0], scale(n, h)), scale(Y, -half)); const q = (a, b) => add(add(o, scale(X, a)), scale(Y, b)); const b = Math.min(28, half * .8); if (!solid(n, h, q(15, b)) || !solid(n, h, q(65, b))) return; for (const s of CARDS) cards.push({ id: e * 4 + k + 1 + s.add, small: s.add > 0, m: s.mark, end: e ? 'B' : 'A', face: names[k], n, o, X, Y, c: [[EDGE, EDGE], [EDGE, EDGE + s.mark], [EDGE + s.mark, EDGE + s.mark], [EDGE + s.mark, EDGE]].map(([a, b]) => q(a, b)), sheet: [[0, 0], [0, s.size], [s.size, s.size], [s.size, 0]].map(([a, b]) => q(a, b)) }); });
  // a card is only offered where nothing else is in its way
  for (const c of cards) { const lo = [0, 1, 2].map(k => Math.min(...c.sheet.map(q => q[k]))), hi = [0, 1, 2].map(k => Math.max(...c.sheet.map(q => q[k]))), a = c.n.findIndex(x => x); if (c.n[a] > 0) hi[a] += 4; else lo[a] -= 4; c.clash = ps.some(p => p !== M && [0, 1, 2].every(k => p.lo[k] < hi[k] - 1 && p.hi[k] > lo[k] + 1)); }
  const W = [...u, ...v, ...w];
  return { i, pc, ps, M, u, v, w, O, L, H, cards, W, loc, lo: [0, 1, 2].map(k => Math.min(...ps.map(p => p.lo[k]))), hi: [0, 1, 2].map(k => Math.max(...ps.map(p => p.hi[k]))) };
}
function holeGroups(d) { // holes per part, grouped by size, in member order
  const out = []; for (const p of d.ps) { const g = new Map(); for (const h of p.holes) { const k = (h.slot ? h.slot + 'x' : '') + h.d + '|' + (Math.abs(h.n[0]) > .7 ? 0 : Math.abs(h.n[1]) > .7 ? 1 : 2) + '|' + (p.main ? Math.round(h.x / 400) + (h.y > d.H[0] * .8 ? 't' : h.y < -d.H[0] * .8 ? 'b' : 'w') : ''); if (!g.has(k)) g.set(k, []); g.get(k).push(h); } for (const hs of g.values()) out.push({ p, d: hs[0].d, slot: hs[0].slot, hs: hs.sort((a, b) => a.x - b.x || b.y - a.y || a.z - b.z) }); } return out;
}
const sign = (job, p) => p.mk + '|' + p.nm + '|' + p.sec + '|' + Math.round(p.L / 2) + '|' + Array.from({ length: p.s[1] }, (_, k) => { const a = job.parts[p.s[0] + k]; return a[1] + ':' + Math.round(a[5] / 2) + ':' + a[4].toFixed(1); }).sort().join();
root.KGeo = { open, holes, detail, holeGroups, sign, CARDS, EDGE, dot, cross, sub, add, scale, len };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = (typeof self !== 'undefined' ? self : globalThis).KGeo;
