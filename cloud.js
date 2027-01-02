/* Shared records. When someone is signed in and approved, everything saved on this device
   is also kept in the Kings database and reaches the other signed-in devices.
   Signed out, or not approved yet, the app works as before and keeps records on the device only. */
(() => {
  const C = window.KCLOUD || {}, S = window.kstore;
  if (!C.url || !C.key || !window.supabase || !S) { window.kcloud = null; return; }
  const sb = window.supabase.createClient(C.url, C.key);
  const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const canon = v => v && typeof v === 'object' ? Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v ?? null);
  let ses = null, mem = LS.get('kc-mem', null), names = LS.get('kc-names', {}), dirty = LS.get('kc-dirty', {}), dfile = LS.get('kc-dfile', {});
  let n = Math.max(0, ...Object.values(dirty)), busy = false, live = false, state = 'off', soon = 0, later = 0, fbusy = false; const subs = [];
  const info = () => ({ state, email: ses?.user?.email || '', me: mem, waiting: Object.keys(dirty).length + Object.keys(dfile).length });
  const say = () => subs.forEach(f => { try { f(info()); } catch (e) { } });
  const on = () => !!(ses && mem?.approved);
  const COMMERCIAL = /^jobs\/[^/]+\/tender\/|^planner\/costs$/; /* kept from workshop sign-ins; the database enforces the same */
  const keep = () => { LS.set('kc-dirty', dirty); LS.set('kc-dfile', dfile); };

  async function whoami() { try { const { data, error } = await sb.from('members').select('*').eq('user_id', ses.user.id).maybeSingle(); if (!error) { mem = data || null; LS.set('kc-mem', mem); } } catch (e) { } if (mem && mem.user_id !== ses.user.id) mem = null; }
  const init = (async () => {
    try { const { data } = await sb.auth.getSession(); ses = data?.session || null; } catch (e) { }
    if (ses) await whoami(); else if (navigator.onLine) { mem = null; LS.set('kc-mem', null); }
    state = !ses ? 'out' : mem?.approved ? 'in' : 'wait'; say();
    if (on()) start();
  })();

  function apply(r) { if (dirty[r.path]) return; const have = S.docs[r.path]; if (r.deleted) { if (have !== undefined) S.put(r.path, null, true); } else if (r.data != null && canon(have) !== canon(r.data)) S.put(r.path, r.data, true); }
  async function pull() {
    const seen = new Set(); let from = 0;
    for (; ;) { const { data, error } = await sb.from('docs').select('path,data,deleted').order('path').range(from, from + 199); if (error || !data) return false; for (const r of data) { seen.add(r.path); apply(r); } if (data.length < 200) break; from += 200; }
    for (const p of Object.keys(S.docs)) if (!seen.has(p) && !dirty[p]) dirty[p] = ++n; /* made before signing in: send it up */
    keep(); say(); return true;
  }
  async function flush() {
    if (busy || !on() || !mem.can_write || !navigator.onLine) return; busy = true;
    try {
      for (const p of Object.keys(dirty)) { if (!(mem.is_owner || mem.commercial) && COMMERCIAL.test(p)) { delete dirty[p]; keep(); continue; } const k = dirty[p], v = S.docs[p], { error } = await sb.from('docs').upsert({ path: p, data: v === undefined ? null : v, deleted: v === undefined }); if (error) break; if (dirty[p] === k) delete dirty[p]; keep(); }
      for (const id of Object.keys(dfile)) { const f = await S.tx('files', 'readonly', s => s.get(id)); if (f) { const { error } = await sb.storage.from('files').upload(id, f.b, { contentType: f.t, upsert: true }); if (error) break; } delete dfile[id]; keep(); }
    } catch (e) { }
    busy = false; say();
  }
  const flushSoon = () => { clearTimeout(soon); soon = setTimeout(flush, 400); };
  function listen() { if (live) return; live = true; sb.channel('docs').on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, async e => { const p = e.new?.path; if (!p) return; try { const { data } = await sb.from('docs').select('path,data,deleted').eq('path', p).maybeSingle(); if (data) { apply(data); clearTimeout(later); later = setTimeout(files, 4000); } } catch (x) { } }).subscribe(); }
  /* pictures, drawings and job models: fetch the ones this device lacks, send up the ones the database lacks */
  async function files() {
    if (fbusy || !on()) return; fbusy = true;
    try {
      const have = new Set(await S.tx('files', 'readonly', s => s.getAllKeys())), there = new Set(); let off = 0;
      for (; ;) { const { data, error } = await sb.storage.from('files').list('', { limit: 100, offset: off }); if (error || !data) throw 0; for (const o of data) { if (o.name.startsWith('.')) continue; there.add(o.name); if (S.docs['gone/' + o.name]) { if (mem.can_write) sb.storage.from('files').remove([o.name]).then(() => { }, () => { }); continue; } if (have.has(o.name)) continue; const { data: b } = await sb.storage.from('files').download(o.name); if (b) await S.tx('files', 'readwrite', s => s.put({ t: b.type || 'application/octet-stream', b }, o.name)); } if (data.length < 100) break; off += 100; }
      for (const id of have) { if (S.docs['gone/' + id] || String(id).startsWith('.')) { delete dfile[id]; await S.tx('files', 'readwrite', s => s.delete(id)); } else if (!there.has(id)) dfile[id] = 1; } keep(); flushSoon();
    } catch (e) { }
    fbusy = false;
  }
  async function people() { try { const { data } = await sb.from('members').select('user_id,name,email'); if (data) { names = Object.fromEntries(data.map(m => [m.user_id, m.name || (m.email || '').split('@')[0]])); LS.set('kc-names', names); } const mine = (() => { try { return localStorage.getItem('kname') || ''; } catch (e) { return ''; } })(); if (mine && mem && mem.name !== mine) sb.rpc('set_my_name', { n: mine }).then(() => { }, () => { }); } catch (e) { } }
  async function start() { await S.ready; people(); if (await pull()) await flush(); listen(); files(); addEventListener('online', () => pull().then(ok => ok && flush())); setInterval(flush, 30000); }

  window.kcloud = {
    uid: async () => { await init; return ses?.user?.id || null; },
    canWrite: async () => { await init; return !mem?.approved || !!mem.can_write; },
    nameOf: x => names[x],
    local: p => { if (mem?.approved) { dirty[p] = ++n; keep(); flushSoon(); } },
    file: id => { if (mem?.approved) { dfile[id] = 1; keep(); flushSoon(); } },
    watch: f => { subs.push(f); f(info()); },
    send: email => sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split(/[?#]/)[0] } }),
    code: (email, token) => sb.auth.verifyOtp({ email, token, type: 'email' }),
    pass: (email, password) => sb.auth.signInWithPassword({ email, password }), setPass: password => sb.auth.updateUser({ password }),
    out: async () => { try { await sb.auth.signOut(); } catch (e) { } LS.set('kc-mem', null); location.reload(); },
    owner: () => !!mem?.is_owner, shared: () => !!mem?.approved,
    commercial: () => !mem?.approved || !!mem.is_owner || !!mem.commercial,
    removeFiles: async ids => { for (const i of ids) delete dfile[i]; keep(); if (on() && mem.can_write && ids.length && navigator.onLine) try { await sb.storage.from('files').remove(ids); } catch (e) { } },
    members: () => sb.from('members').select('*').order('created_at'),
    setMember: (id, patch) => sb.from('members').update(patch).eq('user_id', id),
  };

  /* the panel on the home screen */
  addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('cloud'); if (!box) return; box.hidden = false;
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let sent = '', msg = '', list = null;
    const pwBind = () => { const b = document.getElementById('kps'), f = document.getElementById('kpw'), m = document.getElementById('kpm'); if (!b) return; b.onclick = async () => { const p = f.value; if (p.length < 8) { m.textContent = 'Use 8 characters or more.'; return; } b.disabled = true; m.textContent = 'Saving'; const { error } = await window.kcloud.setPass(p); b.disabled = false; if (error) m.textContent = 'The password could not be set. ' + (error.message || ''); else { f.value = ''; m.textContent = 'Password set. Sign in with your email and this password on your other devices.'; } }; };
    const draw = async i => {
      if (i.state !== 'out' && document.getElementById('kpw')?.value) return;
      box.classList.remove('low'); if (i.state === 'off') { box.innerHTML = '<p class="s">Checking the sign-in</p>'; return; }
      if (i.state === 'out') {
        box.innerHTML = `<h3 style="margin-top:0">Share records between devices</h3><p>Sign in and this device shares its jobs, records and pictures with the other signed-in devices. Signed out, everything stays on this device.</p>` +
          (sent ? `<p>An email is on its way to <b>${esc(sent)}</b>. Open it on this device and press the link in it. If the email shows a code, type it here instead.</p><div class="row"><input class="g" id="kcc" inputmode="numeric" autocomplete="one-time-code" placeholder="Code from the email" aria-label="Code from the email"><button class="go" id="kcv">Sign in</button><button id="kcb">Use a different email</button></div>`
            : `<div class="row"><input class="g" id="kce" type="email" autocomplete="username" placeholder="Your email address" aria-label="Your email address"><input class="g" id="kcp" type="password" autocomplete="current-password" placeholder="Password" aria-label="Password"><button class="go" id="kcl">Sign in</button></div><p class="s">No password yet? <button id="kcs">Email me a sign-in link</button> Use the link once, then set a password on that screen. After that you sign in here with the password, on any device.</p>`) + `<p class="s" role="status">${esc(msg)}</p>`;
        const q = k => document.getElementById(k);
        if (q('kcs')) q('kcs').onclick = async () => { const e = q('kce').value.trim(); if (!/^\S+@\S+\.\S+$/.test(e)) { msg = 'Type your email address first.'; return draw(i); } msg = 'Sending'; draw(i); const { error } = await window.kcloud.send(e); if (error) { msg = 'The email could not be sent. ' + (error.message || ''); } else { sent = e; msg = ''; } draw(i); };
        if (q('kcl')) { const go = async () => { const e = q('kce').value.trim(), p = q('kcp').value; if (!/^\S+@\S+\.\S+$/.test(e) || !p) { msg = 'Type your email address and your password.'; return draw(i); } q('kcl').disabled = true; const { error } = await window.kcloud.pass(e, p); if (error) { msg = /confirm/i.test(error.message || '') ? 'This email has not been confirmed yet. Use the sign-in link once first.' : 'That email and password were not accepted. If you have not set a password yet, use the sign-in link.'; draw(i); } else location.reload(); }; q('kcl').onclick = go; q('kcp').onkeydown = ev => { if (ev.key === 'Enter') go(); }; }
        if (q('kcv')) q('kcv').onclick = async () => { const t = q('kcc').value.replace(/\s/g, ''); if (!t) return; msg = 'Checking the code'; const { error } = await window.kcloud.code(sent, t); if (error) { msg = 'That code was not accepted. Check it, or ask for a new one.'; draw(i); } else location.reload(); };
        if (q('kcb')) q('kcb').onclick = () => { sent = ''; msg = ''; draw(i); };
        return;
      }
      if (i.state === 'wait') { box.innerHTML = `<h3 style="margin-top:0">Waiting for approval</h3><p>Signed in as <b>${esc(i.email)}</b>. Records stay on this device until the owner approves this sign-in.</p><div class="row"><button id="kcr">Check again</button><button id="kco">Sign out</button></div><h3>Password for signing in</h3><p class="s">Set one here, then sign in with your email and this password on your phone, tablet or the installed app. No email needed after that.</p><div class="row"><input class="g" id="kpw" type="password" autocomplete="new-password" placeholder="New password, 8 characters or more" aria-label="New password"><button id="kps">Set password</button></div><p class="s" id="kpm" role="status"></p>`; document.getElementById('kcr').onclick = () => location.reload(); document.getElementById('kco').onclick = window.kcloud.out; pwBind(); return; }
      const own = i.me?.is_owner; if (own && !list) { const { data } = await window.kcloud.members(); list = data || []; } box.classList.toggle('low', !(own && list.some(m => !m.approved && !m.is_owner))); /* out of the way once signed in, unless somebody is waiting for approval */
      box.innerHTML = `<h3 style="margin-top:0">Records are shared</h3><p>Signed in as <b>${esc(i.email)}</b>${i.me?.can_write ? '' : ', view only'}. ${i.waiting ? i.waiting + ' change' + (i.waiting > 1 ? 's' : '') + ' waiting to upload.' : 'Everything on this device is in the database.'}</p>` +
        (own ? `<h3>People</h3><div class="sc"><table><tr><th>Email</th><th>Access</th><th></th></tr>${list.map(m => `<tr><td>${esc(m.email)}${m.is_owner ? ' (owner)' : ''}</td><td>${m.is_owner ? 'Everything' : !m.approved ? 'Waiting' : !m.can_write ? 'Office, view only' : m.commercial ? 'Office: everything' : 'Workshop: everything but tender figures'}</td><td>${m.is_owner ? '' : [['shop', 'Workshop', m.approved && m.can_write && !m.commercial], ['edit', 'Office', m.approved && m.can_write && m.commercial], ['view', 'Office, view only', m.approved && !m.can_write]].filter(x => !x[2]).map(([a, n]) => `<button data-m="${m.user_id}" data-a="${a}">${m.approved ? 'Change to ' + n.toLowerCase() : 'Approve: ' + n.toLowerCase()}</button>`).join(' ') + (m.approved ? ` <button data-m="${m.user_id}" data-a="off">Remove access</button>` : '')}</td></tr>`).join('')}</table></div><p class="s">Workshop sign-ins get everything except the tender figures: the pieces, the AR, checks and sign-off, hours and job cards to fill in, progress, the erection planner and loading models. Removing or narrowing access stops a device being sent those records. It does not wipe what that device already holds.</p>` : '') +
        `<h3>Password for signing in</h3><p class="s">Set one here, then sign in with your email and this password on your phone, tablet or the installed app. No email needed after that.</p><div class="row"><input class="g" id="kpw" type="password" autocomplete="new-password" placeholder="New password, 8 characters or more" aria-label="New password"><button id="kps">Set password</button></div><p class="s" id="kpm" role="status"></p><div class="row" style="margin-top:10px"><button id="kco">Sign out</button></div>`;
      document.getElementById('kco').onclick = window.kcloud.out; pwBind();
      box.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { const a = b.dataset.a; b.disabled = true; await window.kcloud.setMember(b.dataset.m, a === 'off' ? { approved: false, can_write: false, commercial: false } : a === 'shop' ? { approved: true, can_write: true, commercial: false } : { approved: true, can_write: a === 'edit', commercial: true }); list = null; draw(info()); });
    };
    window.kcloud.watch(draw);
  });
})();
