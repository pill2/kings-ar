importScripts('./webifc.js', './wasm.js', './reader.js');
onmessage = async e => {
  try {
    const say = t => postMessage({ say: t }); say('Starting');
    const b = atob(WASM_B64), w = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) w[i] = b.charCodeAt(i);
    const real = self.fetch; self.fetch = (u, ...r) => String(u && u.url || u).endsWith('web-ifc.wasm') ? Promise.resolve(new Response(w, { headers: { 'Content-Type': 'application/wasm' } })) : real(u, ...r);
    const api = new WebIFC.IfcAPI(); await api.Init(p => 'https://local.invalid/' + p, true); api.SetLogLevel && api.SetLogLevel(6);
    const r = KReader.readIFC(WebIFC, api, new Uint8Array(e.data.buf), e.data.name, say), { B, V, X } = r.geo, out = new Uint8Array(B.byteLength + V.byteLength + X.byteLength);
    out.set(new Uint8Array(B.buffer), 0); out.set(new Uint8Array(V.buffer), B.byteLength); out.set(new Uint8Array(X.buffer), B.byteLength + V.byteLength);
    postMessage({ job: r.job, geo: out.buffer }, [out.buffer]);
  } catch (x) { postMessage({ err: x && x.message || String(x) }); }
};
