/* test double of the database client: same calls the app uses, talking to the test server */
var supabase = (() => {
  const ses = () => { try { return JSON.parse(localStorage.getItem('fake-ses')); } catch (e) { return null; } };
  const call = async (path, body, raw) => { const r = await fetch('/fake/' + path, { method: 'POST', headers: { 'x-user': ses()?.user?.id || '' }, body: raw ? body : JSON.stringify(body || {}) }); if (raw === 'blob') return r.ok ? { data: await r.blob(), error: null } : { data: null, error: { message: 'denied' } }; const j = await r.json(); return r.ok ? { data: j.data ?? null, error: null } : { data: null, error: { message: j.error || 'denied' } }; };
  const q = table => { const o = { table, op: 'select', eq: {}, range: null }; const b = { select: () => b, order: () => b, range: (a, z) => { o.range = [a, z]; return b; }, eq: (k, v) => { o.eq[k] = v; return b; }, maybeSingle: () => { o.single = 1; return b; }, upsert: row => { o.op = 'upsert'; o.row = row; return b; }, update: p => { o.op = 'update'; o.row = p; return b; }, then: (ok, no) => call('q', o).then(ok, no) }; return b; };
  return { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: ses() } }), signInWithOtp: ({ email }) => call('otp', { email }), verifyOtp: async ({ email, token }) => { const r = await call('verify', { email, token }); if (!r.error) localStorage.setItem('fake-ses', JSON.stringify({ user: r.data })); return r; }, signOut: async () => { localStorage.removeItem('fake-ses'); return {}; } },
    from: q, rpc: (fn, args) => call('rpc', { fn, args }),
    channel: () => { let cb; const c = { on: (t, f, g) => { cb = g; return c; }, subscribe: () => { let since = -1; setInterval(async () => { const r = await call('events', { since }).catch(() => null); if (!r || r.error) return; if (since < 0) { since = r.data.n; return; } since = r.data.n; r.data.ev.forEach(p => cb({ new: { path: p } })); }, 500); return c; } }; return c; },
    storage: { from: () => ({ list: (p, o) => call('flist', o), upload: async (id, blob, o) => call('fup?id=' + encodeURIComponent(id) + '&t=' + encodeURIComponent(o.contentType || ''), blob, true), download: id => call('fdown', JSON.stringify({ id }), 'blob'), remove: ids => call('frm', { ids }) }) }
  }) };
})();
