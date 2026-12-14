// Sign-in, syncing and merging. Talks to Firebase's plain web API, so there is no library to load or go stale.
// One document per person holds all figures; each save names the version it was based on, so two devices can never
// silently overwrite each other: the second one fetches, merges and tries again.
const SCHEMA = 1;                                    // raise when saved data changes shape in a way older app versions cannot read
const VIEW_KEYS = ['horizon', 'slYear', 'month', 'detail', 'taxYear', 'tab', 'plan', 'calc'];   // what a screen is showing stays on that device

const same = (a, b) => a === b || (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)
  && Object.keys(a).filter(k => a[k] !== undefined).length === Object.keys(b).filter(k => b[k] !== undefined).length && Object.keys(a).every(k => same(a[k], b[k])));
const ROW_ID = { payslips: r => r.m, accounts: r => r.id, balances: r => r.d, withdrawals: r => r.d + '|' + r.a, scenarios: r => r.name };
const WHOLE = new Set(['payslips', 'balances', 'withdrawals', 'scenarios']);      // these rows are never mixed half from one device, half from another

// Three-way merge. base = what both sides last agreed on (undefined on a device's first sync, when the cloud wins a clash).
function merge3(base, mine, theirs, key) {
  if (same(mine, theirs)) return mine;
  if (base !== undefined) { if (same(mine, base)) return theirs; if (same(theirs, base)) return mine; }
  if (ROW_ID[key] && Array.isArray(mine) && Array.isArray(theirs)) {
    const index = list => { const m = new Map(), n = {}; for (const r of list || []) { const id = ROW_ID[key](r), c = n[id] = (n[id] || 0) + 1; m.set(id + '#' + c, r); } return m; };
    const A = index(mine), B = index(theirs), O = index(base), out = [];
    for (const id of new Set([...B.keys(), ...A.keys()])) {
      const a = A.get(id), b = B.get(id), o = O.get(id);
      if (a === undefined) { if (o === undefined || !same(b, o)) out.push(b); }        // deleted here: stays deleted unless changed there
      else if (b === undefined) { if (o === undefined || !same(a, o)) out.push(a); }
      else out.push(same(a, b) ? a : o !== undefined && same(a, o) ? b : o !== undefined && same(b, o) ? a : WHOLE.has(key) ? (base === undefined ? b : a) : merge3(o, a, b));
    }
    return out;
  }
  if (mine && theirs && typeof mine === 'object' && typeof theirs === 'object' && !Array.isArray(mine) && !Array.isArray(theirs)) {
    const out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const o = base?.[k], a = mine[k], b = theirs[k];
      const v = a === undefined ? (o !== undefined && same(b, o) ? undefined : b) : b === undefined ? (o !== undefined && same(a, o) ? undefined : a) : merge3(o, a, b, k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  return base === undefined ? theirs : mine;
}
const forCloud = s => { const c = { ...s }; for (const k of VIEW_KEYS) delete c[k]; return JSON.parse(JSON.stringify(c)); };
const looksRight = d => !!d && typeof d === 'object' && Array.isArray(d.payslips) && Array.isArray(d.accounts) && d.accounts.every(a => a && a.id && Array.isArray(a.balances));

// env: { config, fetch, store: { get, set }, read() -> state, apply(state, why), busy() -> bool, files: { ids(), get(id), put(id, file) }, onStatus(), day() }
function makeSync(env) {
  const META = 'money-sync', { projectId, apiKey } = env.config, configured = !!(projectId && apiKey);
  let token = null, until = 0, running = false, again = false, timer = null, wait = 0, status = 'idle', note = '';
  const meta = () => { try { return JSON.parse(env.store.get(META)) || {}; } catch { return {}; } }, setMeta = m => env.store.set(META, JSON.stringify(m));
  const say = (s, n = '') => { status = s; note = n; env.onStatus?.(); };
  const root = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
  class Fail extends Error { constructor(kind, msg) { super(msg || kind); this.kind = kind; } }

  async function call(url, opt = {}) {
    let r, body, t; const late = new Promise((_, no) => { t = setTimeout(no, env.patience || 20000); });      // a request that never answers must not block saving for good
    try { [r, body] = await Promise.race([env.fetch(url, opt).then(async x => [x, await x.json().catch(() => ({}))]), late]); } catch { throw new Fail('offline'); } finally { clearTimeout(t); }
    if (r.ok) return body;
    const code = body.error?.status || '', msg = String(body.error?.message || body.error || '');
    if (r.status === 404) return null;
    if (code === 'FAILED_PRECONDITION' || code === 'ALREADY_EXISTS' || code === 'ABORTED' || r.status === 409) throw new Fail('clash');
    if (/TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN|INVALID_GRANT/.test(msg) || r.status === 401) throw new Fail('signin', msg);
    if (r.status === 403) throw new Fail('denied', msg);
    throw new Fail(r.status >= 500 || r.status === 429 ? 'offline' : 'error', msg);
  }
  const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  async function auth() {
    if (token && Date.now() < until) return token;
    const m = meta(); if (!m.refresh) throw new Fail('signin');
    const r = await call(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(m.refresh) });
    if (!r) throw new Fail('error');
    token = r.id_token; until = Date.now() + (r.expires_in - 120) * 1000; setMeta({ ...meta(), refresh: r.refresh_token });
    return token;
  }
  async function db(path, opt = {}) {
    const go = async () => call(root + path, { ...opt, headers: { ...(opt.body ? { 'Content-Type': 'application/json' } : {}), Authorization: 'Bearer ' + await auth() } });
    try { return await go(); } catch (e) { if (e.kind !== 'signin' || !token) throw e; token = null; return go(); }   // one retry with a fresh pass
  }
  const write = (path, fields, q = '') => db(path + q, { method: 'PATCH', body: JSON.stringify({ fields }) });
  const str = s => ({ stringValue: s });
  const unpack = doc => doc && { time: doc.updateTime, schema: +doc.fields?.schema?.integerValue || 0, at: doc.fields?.at?.stringValue || '', data: doc.fields?.data?.stringValue };
  const me = () => '/users/' + meta().uid;

  async function push(data, q) {
    const text = JSON.stringify(data), at = new Date().toISOString(), doc = await write(me(), { data: str(text), schema: { integerValue: String(SCHEMA) }, at: str(at) }, '?' + q);
    setMeta({ ...meta(), base: text, time: doc.updateTime, at });
    await write(`${me()}/versions/${env.day()}`, { data: str(text), schema: { integerValue: String(SCHEMA) }, at: str(at) });   // the last state of each day is kept for good
  }
  async function cycle() {
    for (let i = 0; i < 6; i++) {
      const remote = unpack(await db(me())), m = meta(), mine = forCloud(env.read());
      try {
        if (!remote) { await push(mine, 'currentDocument.exists=false'); return; }
        if (remote.schema > SCHEMA) throw new Fail('oldapp');
        if (remote.time === m.time && m.base) { if (!same(mine, JSON.parse(m.base))) await push(mine, 'currentDocument.updateTime=' + encodeURIComponent(remote.time)); return; }
        let theirs; try { theirs = JSON.parse(remote.data); } catch { }
        if (!looksRight(theirs)) throw new Fail('badcloud');
        const blank = !m.base && env.isBlank(), merged = blank ? theirs : merge3(m.base ? JSON.parse(m.base) : undefined, mine, theirs);
        if (!same(merged, mine)) env.apply(merged);
        if (same(merged, theirs)) { setMeta({ ...meta(), base: remote.data, time: remote.time, at: remote.at }); return; }
        await push(merged, 'currentDocument.updateTime=' + encodeURIComponent(remote.time)); return;
      } catch (e) { if (e.kind !== 'clash') throw e; }
    }
    throw new Fail('offline');
  }
  async function sendFiles() {
    const done = new Set(meta().files || []);
    for (const id of env.files.ids()) {
      if (done.has(id)) continue;
      const f = await env.files.get(id); if (!f) continue;                              // on another device: that one sends it
      if (f.size <= 700000) { const b = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); await write(`${me()}/files/${id}`, { name: str(f.name || 'file'), type: str(f.type || ''), bytes: { bytesValue: btoa(s) } }); }
      done.add(id); setMeta({ ...meta(), files: [...done] });
    }
  }
  async function run() {
    clearTimeout(timer);
    if (!configured || !meta().uid || !meta().refresh) return;
    if (running) { again = true; return; }
    if (env.busy()) { timer = setTimeout(run, 1500); return; }                            // never swap figures under a box being typed in
    running = true; again = false; say('saving');
    try {
      if (env.lock && await env.lock(cycle) === false) { running = false; say('saving'); timer = setTimeout(run, 4000); return; }      // another tab is syncing right now
      if (!env.lock) await cycle();
      await sendFiles(); wait = 0;
      const m = meta(); if (!same(forCloud(env.read()), JSON.parse(m.base))) again = true;
      say('saved');
    } catch (e) {
      const text = { offline: 'No connection. Saved on this device; it will sync by itself.', signin: 'Please sign in again. Your figures are safe on this device.', denied: 'The database refused access. Check the Firestore rules.', oldapp: 'A newer version of the app saved your data. Reload this page.', badcloud: 'The cloud copy looks damaged, so it was not used. Restore an earlier version in Settings.' }[e.kind] || 'Could not sync: ' + e.message;
      say(e.kind === 'offline' ? 'offline' : e.kind === 'signin' ? 'signin' : 'error', text);
      if (e.kind === 'signin') { const { refresh, ...m } = meta(); setMeta(m); token = null; }
      if (e.kind === 'offline') { wait = Math.min(300000, (wait || 5000) * 2); timer = setTimeout(run, wait); }
    }
    running = false; if (again && status === 'saved') { again = false; timer = setTimeout(run, 300); }
  }
  return {
    configured, run, merge3,
    get state() { const m = meta(); return { configured, email: m.email, in: !!(m.uid && m.refresh), at: m.at, status, note, pending: !!(m.base && !same(forCloud(env.read()), JSON.parse(m.base))) }; },
    touch() { if (!configured || !meta().refresh) return; clearTimeout(timer); timer = setTimeout(run, 1200); },
    async signIn(email, password) {
      let r; try { r = await call(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, json('POST', { email, password, returnSecureToken: true })); }
      catch (e) { throw new Error(e.kind === 'offline' ? 'No connection. Try again when you are online.' : /TOO_MANY/.test(e.message) ? 'Too many tries. Wait a few minutes, or reset your password.' : /DISABLED/.test(e.message) ? 'This account is switched off.' : /INVALID|NOT_FOUND|MISSING/.test(e.message) ? 'That email and password do not match.' : 'Could not sign in: ' + e.message); }
      const old = meta(); if (old.uid && old.uid !== r.localId) throw new Error(`This device holds figures for ${old.email}. Sign in as ${old.email} and sign out first.`);
      token = r.idToken; until = Date.now() + (r.expiresIn - 120) * 1000; setMeta({ ...old, uid: r.localId, email: r.email, refresh: r.refreshToken }); await run();
    },
    async forgot(email) { try { await call(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${apiKey}`, json('POST', { requestType: 'PASSWORD_RESET', email })); } catch (e) { if (e.kind === 'offline') throw new Error('No connection. Try again when you are online.'); } },
    signOut() { token = null; clearTimeout(timer); setMeta({}); say('idle'); },
    async versions() { const r = await db(`${me()}/versions?pageSize=100&mask.fieldPaths=at&orderBy=${encodeURIComponent('at desc')}`); return (r?.documents || []).map(d => ({ day: d.name.split('/').pop(), at: d.fields?.at?.stringValue })); },
    async version(day) { const d = unpack(await db(`${me()}/versions/${day}`)), data = JSON.parse(d.data); if (!looksRight(data)) throw new Error('That version cannot be read.'); return data; },
    async file(id) { if (!configured || !meta().refresh) return; const d = await db(`${me()}/files/${id}`); if (!d) return; const b = Uint8Array.from(atob(d.fields.bytes.bytesValue), c => c.charCodeAt(0)), f = new File([b], d.fields.name.stringValue, { type: d.fields.type.stringValue }); await env.files.put(id, f); return f; },
  };
}
if (typeof module !== 'undefined') module.exports = { merge3, makeSync, forCloud, looksRight, same };
