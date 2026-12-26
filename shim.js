/* Keeps jobs, records and pictures on this device. Nothing is sent anywhere. */
(() => {
  const open = () => new Promise((r, j) => { const q = indexedDB.open('kings-ar', 1); q.onupgradeneeded = () => { q.result.createObjectStore('docs'); q.result.createObjectStore('files'); }; q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const dbp = open(), tx = async (s, m, f) => { const d = await dbp; return new Promise((r, j) => { const t = d.transaction(s, m), q = f(t.objectStore(s)); t.oncomplete = () => r(q && q.result); t.onerror = t.onabort = () => j(t.error); }); };
  const docs = {}, subs = [], bc = 'BroadcastChannel' in window ? new BroadcastChannel('kings-ar') : null;
  const load = async () => { const k = await tx('docs', 'readonly', s => s.getAllKeys()), v = await tx('docs', 'readonly', s => s.getAll()); for (const x in docs) delete docs[x]; k.forEach((x, i) => docs[x] = v[i]); };
  const ready = load().catch(() => { });
  const fire = () => subs.forEach(([c, f]) => f({ docs: Object.keys(docs).filter(p => p.startsWith(c + '/') && !p.slice(c.length + 1).includes('/')).map(p => ({ id: p.slice(c.length + 1), exists: true, data: () => docs[p] })), metadata: { fromCache: false } }));
  if (bc) bc.onmessage = async () => { await load(); fire(); };
  const put = async (p, v) => { await ready; if (v) v = JSON.parse(JSON.stringify(v)); await tx('docs', 'readwrite', s => v ? s.put(v, p) : s.delete(p)); if (v) docs[p] = v; else delete docs[p]; fire(); bc && bc.postMessage(1); };
  const db = { doc: p => ({ set: v => put(p, v), delete: () => put(p, null) }), collection: c => ({ onSnapshot: f => { subs.push([c, f]); ready.then(fire); return () => { const i = subs.findIndex(s => s[1] === f); if (i >= 0) subs.splice(i, 1); }; } }) };
  const name = () => { try { return localStorage.getItem('kname') || ''; } catch (e) { return ''; } };
  const user = { id: async () => 'me', can: async () => true, profiles: async i => Object.fromEntries(i.map(x => [x, { name: name() }])) };
  const assets = { upload: async b => { const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), B = b instanceof Blob ? b : new Blob([b]); await tx('files', 'readwrite', s => s.put({ t: B.type || 'application/octet-stream', b: B }, id)); return { id, url: './_blob/' + id }; } };
  const save = (n, b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b instanceof Blob ? b : new Blob([b])); a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
  window.kings = { use: async n => ({ db, user, assets, downloads: { save: async r => save(r.filename, r.data) } })[n] || null };
  const b64 = async b => { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  /* backup: one file holding every job, record and picture */
  window.kbackup = { save: async () => { await ready; const k = await tx('files', 'readonly', s => s.getAllKeys()), v = await tx('files', 'readonly', s => s.getAll()), parts = ['{"kind":"kings-ar-backup","v":1,"docs":', JSON.stringify(docs), ',"files":{']; for (let i = 0; i < k.length; i++) parts.push((i ? ',' : '') + JSON.stringify(k[i]) + ':' + JSON.stringify({ t: v[i].t, d: await b64(v[i].b) })); parts.push('}}'); save('Kings AR backup ' + new Date().toISOString().slice(0, 10) + '.json', new Blob(parts, { type: 'application/json' })); }, load: async f => { const j = JSON.parse(await f.text()); if (j.kind !== 'kings-ar-backup') throw Error('That is not a Kings AR backup.'); for (const [k, x] of Object.entries(j.files)) { const s = atob(x.d), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); await tx('files', 'readwrite', s2 => s2.put({ t: x.t, b: new Blob([u], { type: x.t }) }, k)); } for (const [k, v] of Object.entries(j.docs)) await put(k, v); } };
  /* hand a piece to the live view */
  window.klive = async (key, j) => { const d = await new Promise((r, x) => { const q = indexedDB.open('live', 1); q.onupgradeneeded = () => q.result.createObjectStore('f'); q.onsuccess = () => r(q.result); q.onerror = () => x(q.error); }); await new Promise((r, x) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(j, key); t.oncomplete = r; t.onerror = () => x(t.error); }); };
  navigator.storage?.persist?.().catch(() => { });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => { });
  addEventListener('DOMContentLoaded', () => {
    const $ = i => document.getElementById(i), n = $('kname'); if (!n) return; n.value = name(); n.onchange = () => { try { localStorage.setItem('kname', n.value.trim()); } catch (e) { } location.reload(); };
    $('bks').onclick = async () => { $('bkm').textContent = 'Making the backup'; try { await kbackup.save(); $('bkm').textContent = 'Backup saved to Downloads.'; } catch (e) { $('bkm').textContent = 'The backup could not be saved.'; } };
    $('bkl').onclick = () => $('bkf').click(); $('bkf').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; $('bkm').textContent = 'Loading'; try { await kbackup.load(f); $('bkm').textContent = 'Backup loaded.'; } catch (x) { $('bkm').textContent = x.message || 'That file could not be read.'; } };
    try { localStorage.removeItem('reader'); } catch (e) { }
    let ask = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('inst').hidden = false; }); $('insb').onclick = async () => { ask?.prompt(); }; addEventListener('appinstalled', () => { $('inst').hidden = true; });
    const h = new URLSearchParams(location.hash.slice(1)); if (h.get('j')) { history.replaceState(null, '', location.pathname); let k = 0; const w = setInterval(async () => { if (++k > 60) return clearInterval(w); if (![...document.querySelectorAll('[data-j]')].some(b => b.dataset.j === h.get('j')) || !window.__k) return; clearInterval(w); await __k.openJob(h.get('j')); const i = __k.J?.job.pieces.findIndex(p => p.mk === h.get('p')); if (i >= 0) __k.openPiece(i); }, 150); }
  });
})();
