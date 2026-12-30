// Hole finding on members whose stored shape has been rounded to a 16-bit grid, at any angle in plan.
// A 22 mm hole near each end of a web, member 1 m to 12 m long, turned and shifted at random.
// One hole has a zero-area triangle running from its edge, which real model meshes contain.
const path = require('path'), G = require(path.join(__dirname, '..', process.argv[2] || 'geo.js'));
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
function member(L, D, t, holes) { // web plate L x D x t (m) with round holes [[x, y, dia]]
  const P = [], I = [], N = 24, v = (x, y, z) => P.push(x, y, z) / 3 - 1, cols = [0, ...holes.map(h => h[0]), L].sort((a, b) => a - b), cut = [0];
  for (let i = 0; i < holes.length; i++) cut.push(i + 1 < holes.length ? (holes[i][0] + holes[i + 1][0]) / 2 : L);
  for (const z of [t / 2, -t / 2]) holes.forEach(([hx, hy, d], k) => { const x0 = cut[k], x1 = cut[k + 1], ring = [], box = [];
    for (let j = 0; j < N; j++) { const a = j / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); ring.push(v(hx + d / 2 * c, hy + d / 2 * s, z)); const kx = c > 1e-9 ? (x1 - hx) / c : c < -1e-9 ? (x0 - hx) / c : 1e9, ky = s > 1e-9 ? (D - hy) / s : s < -1e-9 ? -hy / s : 1e9, m = Math.min(kx, ky); box.push(v(hx + m * c, hy + m * s, z)); }
    for (let j = 0; j < N; j++) { const a = ring[j], b = ring[(j + 1) % N], c = box[j], e = box[(j + 1) % N]; if (j === 5 && k === 0) { const m = v((P[a * 3] + P[e * 3]) / 2, (P[a * 3 + 1] + P[e * 3 + 1]) / 2, z); if (z > 0) I.push(a, c, m, m, c, e, e, a, m, a, e, b); else I.push(a, m, c, m, e, c, a, e, m, a, b, e); } /* a zero-area triangle from the hole edge, as real meshes have */ else if (z > 0) I.push(a, c, e, a, e, b); else I.push(a, e, c, a, b, e); } });
  return { P, I };
}
let ok = 0, n = 0, worst = '';
for (const L of [1, 3, 6.75, 9.3, 12]) for (let k = 0; k < 60; k++) {
  const { P, I } = member(L, .28, .006, [[.04, .1, .022], [L - .04, .19, .022]]), az = rnd() * Math.PI, c = Math.cos(az), s = Math.sin(az), ox = rnd() * 40, oy = rnd() * 40, oz = rnd() * 9;
  const W = new Float32Array(P.length); for (let i = 0; i < P.length; i += 3) { W[i] = ox + P[i] * c - P[i + 2] * s; W[i + 1] = oy + P[i] * s + P[i + 2] * c; W[i + 2] = oz + P[i + 1]; }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < W.length; i++) { lo[i % 3] = Math.min(lo[i % 3], W[i]); hi[i % 3] = Math.max(hi[i % 3], W[i]); }
  for (let i = 0; i < W.length; i++) { const e = hi[i % 3] - lo[i % 3] || 1; W[i] = Math.fround(lo[i % 3] + Math.round((W[i] - lo[i % 3]) / e * 65535) / 65535 * e); }
  const h = G.holes(W, Uint32Array.from(I)); n++; if (h.length === 2 && h.every(x => Math.abs(x.d - 22) < .6)) ok++; else if (!worst) worst = `${L} m at ${(az * 180 / Math.PI).toFixed(1)} degrees: found ${h.length} (${h.map(x => x.d).join(', ')})`;
}
console.log(`${ok} of ${n} members had both holes found at 22 mm${worst ? '. First miss: ' + worst : ''}`); process.exit(ok === n ? 0 : 1);
