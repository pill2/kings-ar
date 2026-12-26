/* Reads any IFC file into a plain job object: parts, pieces to lift, weights, contacts.
   Works in a browser worker and in Node (for testing). Coordinates out are metres, Z up. */
(function (root) {
const FIT = /^\s*(PL|PLT|FL|FLT|PLATE|FLAT|BPL|CPL)\s*-?\d/i;
const SEC = /\b(UKB|UKC|UKPFC|UKA|UB|UC|PFC|RSC|SHS|RHS|CHS|RSA|EA|UA|HEA|HEB|HEM|IPE|IPN|UPN|UPE|INP|TUB|ROD|RND|PL|PLT|FL|FLT|L)\s*-?\s*\d[\d.*xX\/\- ]*/i;
const SEC2 = /\d+\s*x\s*\d+(\s*x\s*[\d.]+)?\s*(UKB|UKC|UKPFC|UB|UC|PFC|RSC|SHS|RHS|CHS|RSA|EA|UA|PL|FL)\b/i;
const NOTSTEEL = /^IFC(SLAB|FOOTING|PILE|WALL|WALLSTANDARDCASE|COVERING|ROOF|DOOR|WINDOW|CURTAINWALL|SPACE|SITE|OPENINGELEMENT|FURNISHINGELEMENT|REINFORCINGBAR|REINFORCINGMESH|GEOGRAPHICELEMENT|VIRTUALELEMENT|GRID|ANNOTATION|FLOWSEGMENT|FLOWFITTING|FLOWTERMINAL)/;
const SOFT = /concrete|grout|timber|wood|glass|masonry|brick|block|insulat|foam|plaster|^C\d\d\/\d\d/i;
const val = x => x == null ? null : (typeof x === 'object' && 'value' in x ? x.value : x);
const txt = x => { const v = val(x); return v == null ? '' : String(v).trim(); };

function shape(P) { // principal axis, oriented box, ends
  const n = P.length / 3; let c = [0, 0, 0];
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  for (let k = 0; k < 3; k++) c[k] = (lo[k] + hi[k]) / 2;
  // farthest pair gives the long axis without being fooled by where vertices are dense
  const far = f => { let b = f, d = -1; for (let i = 0; i < n; i++) { const q = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], e = (q[0] - f[0]) ** 2 + (q[1] - f[1]) ** 2 + (q[2] - f[2]) ** 2; if (e > d) { d = e; b = q; } } return b; };
  let a = far(c); let b = far(a); a = far(b);
  let u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; let L = Math.hypot(...u) || 1; u = u.map(x => x / L);
  // the diagonal is slightly off the true axis: refine using the mean of vertices near each end
  for (let r = 0; r < 4; r++) {
    let mn = 1e9, mx = -1e9; const t = new Float64Array(n);
    for (let i = 0; i < n; i++) { t[i] = P[i * 3] * u[0] + P[i * 3 + 1] * u[1] + P[i * 3 + 2] * u[2]; if (t[i] < mn) mn = t[i]; if (t[i] > mx) mx = t[i]; }
    const w = (mx - mn) * 0.12, A = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]], B = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
    for (let i = 0; i < n; i++) { const S = t[i] < mn + w ? A : t[i] > mx - w ? B : null; if (S) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < S[0][k]) S[0][k] = v; if (v > S[1][k]) S[1][k] = v; } }
    const v = [0, 1, 2].map(k => (B[0][k] + B[1][k] - A[0][k] - A[1][k]) / 2), m = Math.hypot(...v); if (m < 1e-6) break; u = v.map(x => x / m);
  }
  for (let k = 0; k < 3; k++) if (Math.abs(u[k]) > 0.9995) { u = [0, 0, 0]; u[k] = 1; }
  // second axis: try angles about u, keep the smallest rectangle
  let e = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], nm = p => { const m = Math.hypot(...p) || 1; return p.map(x => x / m); };
  const v0 = nm(cr(u, e)), w0 = cr(u, v0); let best = null;
  const st = Math.max(1, Math.floor(n / 400));
  for (let g = 0; g < 90; g += 5) {
    const s = Math.sin(g * Math.PI / 180), q = Math.cos(g * Math.PI / 180), v = [0, 1, 2].map(k => v0[k] * q + w0[k] * s), w = cr(u, v);
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let i = 0; i < n; i += st) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], d = x * v[0] + y * v[1] + z * v[2], f = x * w[0] + y * w[1] + z * w[2]; if (d < a0) a0 = d; if (d > a1) a1 = d; if (f < b0) b0 = f; if (f > b1) b1 = f; }
    const ar = (a1 - a0 + .001) * (b1 - b0 + .001); if (!best || ar < best.ar - 1e-9) best = { ar, v, w };
  }
  const ax = [u, best.v, best.w], r = ax.map(() => [1e9, -1e9]);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const d = P[i * 3] * ax[k][0] + P[i * 3 + 1] * ax[k][1] + P[i * 3 + 2] * ax[k][2]; if (d < r[k][0]) r[k][0] = d; if (d > r[k][1]) r[k][1] = d; }
  // wide flat things (panels, gratings): turn the box in its own plane until it is tightest, so the long axis follows an edge
  { const o = [0, 1, 2].sort((p, q) => (r[q][1] - r[q][0]) - (r[p][1] - r[p][0])), e = o.map(k => r[k][1] - r[k][0]); if (e[1] > .3 * e[0]) { const t = ax[o[2]], p = ax[o[0]], q = ax[o[1]]; let b = null; const wa = (() => { const c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(g => { const d = g[0] * t[0] + g[1] * t[1] + g[2] * t[2]; return [g[0] - t[0] * d, g[1] - t[1] * d, g[2] - t[2] * d]; }).sort((x, y) => Math.hypot(...y) - Math.hypot(...x))[0]; const m = nm(c); return Math.atan2(m[0] * q[0] + m[1] * q[1] + m[2] * q[2], m[0] * p[0] + m[1] * p[1] + m[2] * p[2]); })();
    const test = g => { const s = Math.sin(g), c = Math.cos(g), P1 = [0, 1, 2].map(k => p[k] * c + q[k] * s), Q1 = [0, 1, 2].map(k => q[k] * c - p[k] * s); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], d = x * P1[0] + y * P1[1] + z * P1[2], f = x * Q1[0] + y * Q1[1] + z * Q1[2]; if (d < a0) a0 = d; if (d > a1) a1 = d; if (f < b0) b0 = f; if (f > b1) b1 = f; } const A = (a1 - a0) * (b1 - b0); if (!b || A < b.A * .998) b = { A, P1, Q1, l: a1 - a0, m: b1 - b0 }; };
    test(wa); for (let g = 0; g < 180; g++) test(g * Math.PI / 360); ax[0] = b.l >= b.m ? b.P1 : b.Q1; ax[1] = b.l >= b.m ? b.Q1 : b.P1; ax[2] = t; for (const a of ax) for (let k = 0; k < 3; k++) if (Math.abs(a[k]) > .99999) for (let j = 0; j < 3; j++) a[j] = j === k ? Math.sign(a[k]) : 0; ax.forEach((a, k) => { r[k] = [1e9, -1e9]; for (let i = 0; i < n; i++) { const d = P[i * 3] * a[0] + P[i * 3 + 1] * a[1] + P[i * 3 + 2] * a[2]; if (d < r[k][0]) r[k][0] = d; if (d > r[k][1]) r[k][1] = d; } }); } }
  const mid = [0, 1, 2].map(i => ax.reduce((s, q, k) => s + q[i] * (r[k][0] + r[k][1]) / 2, 0)), h = r.map(q => (q[1] - q[0]) / 2);
  return { lo, hi, ax, mid, h, L: 2 * h[0] };
}
function volume(P, I) { let v = 0; const o = [P[0], P[1], P[2]]; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = P[a] - o[0], ay = P[a + 1] - o[1], az = P[a + 2] - o[2], bx = P[b] - o[0], by = P[b + 1] - o[1], bz = P[b + 2] - o[2], cx = P[c] - o[0], cy = P[c + 1] - o[1], cz = P[c + 2] - o[2]; v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx); } return Math.abs(v / 6); }
const inBox = (P, S, t) => { const { ax, mid, h } = S; for (let i = 0; i < P.length; i += 3) { const x = P[i] - mid[0], y = P[i + 1] - mid[1], z = P[i + 2] - mid[2]; let ok = true; for (let k = 0; k < 3 && ok; k++) ok = Math.abs(x * ax[k][0] + y * ax[k][1] + z * ax[k][2]) <= h[k] + t; if (ok) return true; } return false; };
const bbHit = (a, b, t) => a.lo[0] - t <= b.hi[0] && b.lo[0] - t <= a.hi[0] && a.lo[1] - t <= b.hi[1] && b.lo[1] - t <= a.hi[1] && a.lo[2] - t <= b.hi[2] && b.lo[2] - t <= a.hi[2];

function readIFC(W, api, bytes, fileName, say) {
  say = say || (() => { });
  say('Opening the file');
  const id = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true });
  if (id < 0) throw Error('This is not an IFC file that can be read.');
  const T = {}; const code = n => W['IFC' + n];
  const lines = n => { const c = code(n); if (c == null) return []; const v = api.GetLineIDsWithType(id, c), o = []; for (let i = 0; i < v.size(); i++) o.push(v.get(i)); return o; };
  const get = i => { try { return api.GetLine(id, i); } catch (e) { return null; } };
  const project = (() => { const p = lines('PROJECT')[0]; return p ? txt(get(p).Name) || txt(get(p).LongName) : ''; })();
  const app = (() => { const p = lines('APPLICATION')[0]; return p ? txt(get(p).ApplicationFullName) : ''; })();
  // --- geometry
  say('Building the 3D shapes');
  const mesh = new Map(), bolts = [];
  api.StreamAllMeshes(id, m => {
    const ty = api.GetNameFromTypeCode(api.GetLineType(id, m.expressID)).toUpperCase();
    if (/OPENING|SPACE|GRID|ANNOTATION|VIRTUAL|^IFCSITE/.test(ty)) return;
    let n = 0, ni = 0; const gs = [];
    for (let i = 0; i < m.geometries.size(); i++) { const g = m.geometries.get(i), G = api.GetGeometry(id, g.geometryExpressID), V = api.GetVertexArray(G.GetVertexData(), G.GetVertexDataSize()), I = api.GetIndexArray(G.GetIndexData(), G.GetIndexDataSize()); gs.push([V, I, g.flatTransformation]); n += V.length / 6; ni += I.length; G.delete && G.delete(); }
    if (!ni) return;
    const P = new Float32Array(n * 3), X = new Uint32Array(ni); let o = 0, q = 0;
    for (const [V, I, M] of gs) { for (let i = 0; i < I.length; i++) X[q++] = I[i] + o; for (let i = 0; i < V.length; i += 6) { const x = V[i], y = V[i + 1], z = V[i + 2]; P[o * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; P[o * 3 + 1] = -(M[2] * x + M[6] * y + M[10] * z + M[14]); P[o * 3 + 2] = M[1] * x + M[5] * y + M[9] * z + M[13]; o++; } }
    // weld equal vertices (millimetre grid) so files stay small
    const map = new Map(), R = new Uint32Array(n), Q = []; for (let i = 0; i < n; i++) { const k = Math.round(P[i * 3] * 2000) + ',' + Math.round(P[i * 3 + 1] * 2000) + ',' + Math.round(P[i * 3 + 2] * 2000); let j = map.get(k); if (j === undefined) { j = Q.length / 3; map.set(k, j); Q.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } R[i] = j; }
    const F = []; for (let i = 0; i < ni; i += 3) { const a = R[X[i]], b = R[X[i + 1]], c = R[X[i + 2]]; if (a !== b && b !== c && a !== c) F.push(a, b, c); }
    if (F.length) mesh.set(m.expressID, { ty, P: Float32Array.from(Q), I: Uint32Array.from(F) });
  });
  if (!mesh.size) throw Error('The file opened but there are no 3D shapes in it.');
  // --- properties
  say('Reading marks, sections and weights');
  const props = new Map(); const add = (o, set, k, v) => { let m = props.get(o); if (!m) props.set(o, m = []); m.push([set, k, v]); };
  for (const r of lines('RELDEFINESBYPROPERTIES')) {
    const R = get(r); if (!R) continue; const objs = (R.RelatedObjects || []).map(val).filter(o => mesh.has(o) || api.GetLineType(id, o) === code('ELEMENTASSEMBLY')); if (!objs.length) continue;
    const S = get(val(R.RelatingPropertyDefinition)); if (!S) continue; const set = txt(S.Name);
    for (const h of (S.HasProperties || S.Quantities || [])) { const p = get(val(h)); if (!p) continue; const k = txt(p.Name), v = val(p.NominalValue ?? p.WeightValue ?? p.LengthValue ?? p.CountValue ?? p.VolumeValue ?? p.AreaValue); if (v != null && v !== '') for (const o of objs) add(o, set, k, v); }
  }
  const mat = new Map(); for (const r of lines('RELASSOCIATESMATERIAL')) { const R = get(r); if (!R) continue; const m = get(val(R.RelatingMaterial)); let n = ''; if (m) { n = txt(m.Name); const sub = m.ForProfileSet || m.ForLayerSet || (m.MaterialProfiles && m); if (!n && sub) { const s = sub.MaterialProfiles ? sub : get(val(sub)), q = s && (s.MaterialProfiles || s.MaterialLayers || [])[0]; const z = q && get(val(q)); const mm = z && get(val(z.Material)); n = mm ? txt(mm.Name) : ''; } if (!n && m.Materials) { const z = get(val(m.Materials[0])); n = z ? txt(z.Name) : ''; } } for (const o of R.RelatedObjects || []) mat.set(val(o), n); }
  const up = new Map(); for (const r of lines('RELAGGREGATES')) { const R = get(r); if (!R) continue; const p = val(R.RelatingObject); for (const o of R.RelatedObjects || []) up.set(val(o), p); }
  const asmType = code('ELEMENTASSEMBLY'); const topAsm = e => { let a = null, q = e, n = 0; while (up.has(q) && n++ < 20) { q = up.get(q); if (api.GetLineType(id, q) === asmType) a = q; } return a; };
  // --- parts
  const parts = [], notes = { propWeight: 0, volWeight: 0, weightOdd: [], noSection: 0 };
  for (const [e, m] of mesh) {
    const l = get(e) || {}, pr = props.get(e) || [], S = shape(m.P), nm = txt(l.Name), de = txt(l.Description), ot = txt(l.ObjectType), mt = mat.get(e) || '';
    const pick = re => { for (const [s, k, v] of pr) if (re.test(k)) { const t = String(v).trim(); if (t) return t; } return ''; };
    let sec = pick(/^(profile|section|profile[ _]?name|section[ _]?(size|name)|cross[ _-]?section)$/i) || [de, ot, nm].map(t => (t.match(SEC2) || t.match(SEC) || [''])[0].trim()).find(Boolean) || '';
    if (/FASTENER/.test(m.ty) || /^IFCMECHANICALFASTENER/.test(m.ty)) { const c = +pick(/^bolt count$/i); bolts.push({ S, P: m.P, n: c > 0 ? c : 1, a: topAsm(e), name: nm }); continue; }
    const vol = volume(m.P, m.I); let kg = null, src = '';
    const W1 = [/^weight(_kg| \(kg\))?$/i, /^mass(_kg| \(kg\))?$/i, /^net[ _]?(weight|mass)(_kg)?$/i, /^gross[ _]?(weight|mass)(_kg)?$/i];
    for (const re of W1) { const w = pr.find(([s, k, v]) => re.test(k) && !/assembly/i.test(s) && isFinite(+v)); if (w) { kg = +w[2]; src = 'p'; break; } }
    const vk = vol * 7850; if (kg != null && kg > 0 && vk > 0) { const r = kg / vk; if (r > 700 && r < 1400) kg /= 1000; else if (r > .0007 && r < .0014) kg *= 1000; }
    const steelMat = /^S\d{3}|steel|S275|S355|galv/i.test(mt);
    const soft = !steelMat && (NOTSTEEL.test(m.ty) || SOFT.test(mt) || SOFT.test(nm) || (kg > 0 && vol > .02 && kg / vol < 3200 && !/grat|deck|plank|mesh/i.test(nm + sec)));
    if (kg == null || (kg === 0 && !soft && vol > 0)) { if (!soft) { kg = vk; src = 'v'; } else kg = kg || 0; }
    let mark = pick(/^(mark|part[ _]?mark|preliminary mark|position|part[ _]?pos)$/i) || (/^ID[0-9a-f]{8}-/i.test(txt(l.Tag)) || /^\d+$/.test(txt(l.Tag)) ? '' : txt(l.Tag));
    parts.push({ e, g: txt(l.GlobalId), ty: m.ty, nm, de, sec: sec.replace(/\s+/g, ' '), mark, mt, kg, src, vk, S, P: m.P, I: m.I, soft, asm: topAsm(e) });
  }
  for (const p of parts) if (!p.soft) { if (p.src === 'p') { notes.propWeight++; if (p.vk > 5 && Math.abs(p.kg / p.vk - 1) > .15 && !/grat|deck|mesh|plank/i.test(p.nm + p.sec)) notes.weightOdd.push(p); } else notes.volWeight++; if (!p.sec) notes.noSection++; }
  // --- pieces: one lift each
  say('Working out what is one lift');
  const steel = parts.filter(p => !p.soft), soft = parts.filter(p => p.soft), pieces = [], byA = new Map();
  const mk = (ps, src, a) => { const x = { ps, src, a }; pieces.push(x); return x; };
  for (const p of steel) if (p.asm) { let x = byA.get(p.asm); if (!x) byA.set(p.asm, x = mk([], 'a', p.asm)); x.ps.push(p); }
  const loose = steel.filter(p => !p.asm), isFit = p => p.ty === 'IFCPLATE' && !/grat|deck|floor|chequer|durbar/i.test(p.nm + ' ' + p.sec) || FIT.test(p.sec) || /^(plate|cleat|stiff|gusset|shim|lug)/i.test(p.nm) || p.S.L < .4;
  const mains = loose.filter(p => !isFit(p)), fits = loose.filter(isFit); for (const p of mains) p.pc = mk([p], 'l');
  let left = fits, stray = 0;
  for (let r = 0; r < 6 && left.length; r++) {
    const next = [], put = []; const homes = [...mains, ...fits.filter(f => f.pc)];
    for (const f of left) { let best = null, bd = 1e9; for (const h of homes) { if (!bbHit(f.S, h.S, .004) || !(inBox(f.P, h.S, .004) || inBox(h.P, f.S, .004))) continue; const s = h.S, d = Math.min(...[-1, 1].map(q => Math.hypot(...[0, 1, 2].map(k => s.mid[k] + q * s.ax[0][k] * s.h[0] - f.S.mid[k])))) + (h.pc && isFit(h) ? 5 : 0); if (d < bd) { bd = d; best = h; } } if (best) put.push([f, best.pc]); else next.push(f); }
    for (const [f, x] of put) { f.pc = x; x.ps.push(f); } if (!put.length) break; left = next;
  }
  for (const f of left) if (!f.pc) { mk([f], 's'); stray++; }
  // --- describe each piece
  const KIND = (m, x) => {
    const t = (m.nm + ' ' + m.de + ' ' + x.nm).toLowerCase(), z = Math.abs(m.S.ax[0][2]), kgm = m.kg / Math.max(m.S.L, .1);
    if (/purlin|side ?rail|sheeting ?rail|eaves beam|cold ?roll|sleeve|sag ?(rod|bar)/.test(t) || /^(M?\d{6,}|[ZC]\d{3})/i.test(m.sec)) return 'cold';
    if (/stair|tread|stringer|hand ?rail|knee ?rail|landing|ladder|balust|guard ?rail|kick|toe ?board/.test(t)) return 'access';
    if (/grat|deck|chequer|durbar|floor ?plate|flooring/.test(t + m.sec.toLowerCase())) return 'floor';
    if (/brac/.test(t)) return 'brace'; if (/rafter/.test(t)) return 'rafter';
    if (m.S.L < .5) return 'other'; if (z > .94) return 'column';
    if (z < .12) return /IFCMEMBER/.test(m.ty) && kgm < 14 ? 'light' : 'beam';
    return kgm > 45 ? 'rafter' : 'brace';
  };
  for (const x of pieces) {
    x.kg = x.ps.reduce((s, p) => s + p.kg, 0); const mn = x.ps.filter(p => !isFit(p)); x.m = (mn.length ? mn : x.ps).reduce((a, b) => b.kg > a.kg ? b : a);
    x.lo = [0, 1, 2].map(k => Math.min(...x.ps.map(p => p.S.lo[k]))); x.hi = [0, 1, 2].map(k => Math.max(...x.ps.map(p => p.S.hi[k])));
    x.cg = [0, 1, 2].map(k => x.ps.reduce((s, p) => s + p.S.mid[k] * p.kg, 0) / (x.kg || 1)); if (!x.kg) x.cg = x.m.S.mid;
    const A = x.a && get(x.a), ap = x.a && props.get(x.a) || []; const am = ap.find(([s, k]) => /^(assembly[ _]?mark|assembly.*pos.*|mark|cast unit.*mark)$/i.test(k)); x.nm = A ? txt(A.Name) : ''; x.mark = (am && String(am[2])) || x.nm || x.m.mark; x.g = A ? txt(A.GlobalId) : x.m.g;
    x.kind = KIND(x.m, x); x.bolts = 0; if (x.src === 's') x.kind = 'other';
  }
  // --- contacts between pieces
  say('Finding what each piece is fixed to');
  const items = []; pieces.forEach((x, i) => x.ps.forEach(p => items.push({ i, S: p.S, P: p.P }))); const softI = soft.map(p => ({ i: -1, S: p.S, P: p.P }));
  const C = pieces.map(() => new Map()), cell = 3, grid = new Map(), key = (a, b, c) => a + ',' + b + ',' + c, T0 = .015;
  const each = (S, t, f) => { for (let a = Math.floor((S.lo[0] - t) / cell); a <= Math.floor((S.hi[0] + t) / cell); a++) for (let b = Math.floor((S.lo[1] - t) / cell); b <= Math.floor((S.hi[1] + t) / cell); b++) for (let c = Math.floor((S.lo[2] - t) / cell); c <= Math.floor((S.hi[2] + t) / cell); c++) f(key(a, b, c)); };
  const all = [...items, ...softI]; all.forEach((q, n) => each(q.S, T0, k => { let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(n); }));
  const near = (S, t) => { const s = new Set(); each(S, t, k => (grid.get(k) || []).forEach(n => s.add(n))); return s; };
  const at = (a, b) => [0, 1, 2].map(k => (Math.max(a.lo[k], b.lo[k]) + Math.min(a.hi[k], b.hi[k])) / 2), link = (i, j, p) => { if (i < 0 || i === j) return; if (!C[i].has(j)) C[i].set(j, p); }; const ground = new Set();
  items.forEach((q, n) => { for (const m of near(q.S, T0)) { if (m <= n) continue; const r = all[m]; if (r.i === q.i) continue; if (!bbHit(q.S, r.S, T0)) continue; const t = r.i < 0 ? .06 : T0; if (inBox(q.P, r.S, t) || inBox(r.P, q.S, t)) { const p = at(q.S, r.S); if (r.i < 0) { if (r.S.lo[2] < q.S.lo[2] + .1) ground.add(q.i); } else { link(q.i, r.i, p); link(r.i, q.i, p); } } } });
  let nb = 0; for (const b of bolts) { nb += b.n; const t = [...near(b.S, .002)].map(n => all[n]).filter(r => r.i >= 0 && bbHit(b.S, r.S, .002) && inBox(b.P, r.S, .002)), u = [...new Set(t.map(r => r.i))]; for (const i of u) for (const j of u) link(i, j, b.S.mid); if (u.length) pieces[u.reduce((a, c) => pieces[c].kg < pieces[a].kg ? c : a)].bolts += b.n; }
  // --- pack
  say('Packing');
  const r3 = a => a.map(v => Math.round(v * 1000) / 1000), out = { v: 1, name: project && !/^(project|undefined|none|default|untitled|new project|project number|.*proj(ect)? name.*)$/i.test(project) ? project : fileName.replace(/\.ifc$/i, ''), file: fileName, app, bolts: nb, pieces: [], parts: [], soft: [] }; let gl = 0, il = 0; const list = [];
  const pack = p => { list.push(p); gl += p.P.length; il += p.I.length; return [p.P.length / 3, p.I.length]; };
  pieces.forEach((x, i) => { const s = out.parts.length; for (const p of x.ps) out.parts.push([p.nm, p.sec, p.mark, p.mt, Math.round(p.kg * 100) / 100, Math.round(p.S.L * 1000), p.src === 'v' ? 1 : 0, ...pack(p)]); const S = x.m.S, e = q => r3([0, 1, 2].map(k => S.mid[k] + q * S.ax[0][k] * S.h[0])); out.pieces.push({ g: x.g || 'p' + i, mk: x.mark, nm: x.m.nm, sec: x.m.sec, k: x.kind, kg: Math.round(x.kg * 10) / 10, L: Math.round(S.L * 1000), lo: r3(x.lo), hi: r3(x.hi), cg: r3(x.cg), e: [e(-1), e(1)], s: [s, x.ps.length], b: x.bolts, c: [...C[i]].map(([j, p]) => [j, ...r3(p)]), gr: ground.has(i) ? 1 : 0, src: x.src }); });
  for (const p of soft) out.soft.push([p.nm, ...pack(p)]);
  const seen = new Map(); for (const p of out.pieces) { const n = seen.get(p.g) || 0; seen.set(p.g, n + 1); if (n) p.g += '~' + n; }
  const lo = [0, 1, 2].map(k => Math.min(...parts.map(p => p.S.lo[k]))), hi = [0, 1, 2].map(k => Math.max(...parts.map(p => p.S.hi[k]))); out.lo = r3(lo); out.hi = r3(hi);
  const V = new Uint16Array(gl), big = 65535, sp = hi.map((h, k) => Math.max(h - lo[k], .001)); let max = 0; for (const p of list) max = Math.max(max, p.P.length / 3);
  // each part is stored against its own box: sub-millimetre on any member
  const X = max > 65535 ? new Uint32Array(il) : new Uint16Array(il), B = new Float32Array(list.length * 6); let a = 0, c = 0; list.forEach((p, n) => { const s = p.S; for (let k = 0; k < 3; k++) { B[n * 6 + k] = s.lo[k]; B[n * 6 + 3 + k] = Math.max(s.hi[k] - s.lo[k], 1e-6); } for (let i = 0; i < p.P.length; i++) { const k = i % 3; V[a++] = Math.round((p.P[i] - s.lo[k]) / B[n * 6 + 3 + k] * big); } X.set(p.I, c); c += p.I.length; });
  out.wide = X instanceof Uint32Array; out.check = { byProp: notes.propWeight, byVol: notes.volWeight, noSec: notes.noSection, odd: notes.weightOdd.sort((p, q) => Math.abs(q.kg - q.vk) - Math.abs(p.kg - p.vk)).slice(0, 40).map(p => [p.nm, p.sec, Math.round(p.kg * 10) / 10, Math.round(p.vk * 10) / 10]), oddN: notes.weightOdd.length, stray, asm: byA.size, loose: mains.length, fit: fits.length };
  api.CloseModel(id); return { job: out, geo: { V, X, B } };
}
root.KReader = { readIFC, shape, volume };
})(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = (typeof self !== 'undefined' ? self : globalThis).KReader;
