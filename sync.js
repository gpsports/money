// Sign-in, syncing and merging. The figures live in one file in a private GitHub repository, reached through GitHub's own web API.
// Each save names the version it was based on, so two devices can never silently overwrite each other: the second one fetches,
// merges and tries again. Every save is a commit, so GitHub keeps the full history.
const SCHEMA = 1;                                    // raise when saved data changes shape in a way older app versions cannot read
const VIEW_KEYS = ['payView', 'horizon', 'slYear', 'month', 'detail', 'taxYear', 'tab', 'plan', 'calc', 'planned27'];   // what a screen is showing stays on that device

const same = (a, b) => a === b || (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)
  && Object.keys(a).filter(k => a[k] !== undefined).length === Object.keys(b).filter(k => b[k] !== undefined).length && Object.keys(a).every(k => same(a[k], b[k])));
const ROW_ID = { payslips: r => r.m, accounts: r => r.id, balances: r => r.d, withdrawals: r => r.d + '|' + r.a, scenarios: r => r.name, sources: r => r.id, records: r => r.m + '|' + r.v, expenses: r => r.name };
const WHOLE = new Set(['payslips', 'balances', 'withdrawals', 'scenarios', 'records', 'expenses']);      // these rows are never mixed half from one device, half from another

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

const noFigures = d => !d.payslips.length && d.accounts.every(a => !a.balances.length);
const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromB64 = t => Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0));

// env: { config, fetch, store: { get, set }, read() -> state, apply(state), busy() -> bool, files: { ids(), get(id), put(id, file) }, lock(fn), onStatus(), device }
function makeSync(env) {
  const META = 'money-sync', { owner, repo, path } = env.config, configured = !!(owner && repo), home = `${owner}/${repo}`;
  const dir = path?.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  let running = false, again = false, timer = null, wait = 0, behind = 0, status = 'idle', note = '';
  const meta = () => { try { return JSON.parse(env.store.get(META)) || {}; } catch { return {}; } }, setMeta = m => env.store.set(META, JSON.stringify(m));
  const say = (s, n = '') => { status = s; note = n; env.onStatus?.(); };
  class Fail extends Error { constructor(kind, msg) { super(msg || kind); this.kind = kind; } }

  async function api(url, opt = {}, key = meta().key) {
    if (!key) throw new Fail('signin');
    let r, body, t; const late = new Promise((_, no) => { t = setTimeout(no, env.patience || 20000); });      // a request that never answers must not block saving for good
    const go = env.fetch(`https://api.github.com/repos/${home}${url}`, { ...opt, cache: 'no-store', headers: { Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: 'Bearer ' + key } });
    try { [r, body] = await Promise.race([go.then(async x => [x, opt.raw && x.ok ? await x.arrayBuffer() : await x.json().catch(() => ({}))]), late]); } catch { throw new Fail('offline'); } finally { clearTimeout(t); }
    if (r.ok) return body;
    const msg = String(body?.message || ''), get = !opt.method;
    if (r.status === 404 && get) return null;
    if (r.status === 401) throw new Fail('signin', msg);
    if (r.status === 409 || (r.status === 422 && /sha/i.test(msg))) throw new Fail('clash');                  // someone saved first
    if (r.status === 429 || r.status >= 500 || /rate limit/i.test(msg)) throw new Fail('offline', msg);
    if (r.status === 403 || r.status === 404) throw new Fail('denied', msg);
    throw new Fail('error', msg);
  }
  const at = p => '/contents/' + p.split('/').map(encodeURIComponent).join('/');
  const put = (p, bytes, message, sha) => api(at(p), { method: 'PUT', body: JSON.stringify({ message, content: toB64(bytes), ...(sha ? { sha } : {}) }) });
  function unpack(f) {
    if (!f) return null; let d; try { d = JSON.parse(new TextDecoder().decode(fromB64(f.content))); } catch { }
    return { sha: f.sha, schema: +d?.schema || 0, rev: +d?.rev || 0, at: d?.at || '', data: d?.data };
  }
  async function push(data, sha, rev) {
    const when = new Date().toISOString(), r = await put(path, new TextEncoder().encode(JSON.stringify({ schema: SCHEMA, rev, at: when, data }, null, 1)), `Save from ${env.device || 'app'}`, sha);
    setMeta({ ...meta(), base: JSON.stringify(data), sha: r.content.sha, rev, at: when });
  }
  async function cycle() {
    for (let i = 0; i < 6; i++) {
      const far = unpack(await api(at(path))), m = meta(), mine = forCloud(env.read());
      try {
        if (!far) { await push(mine, '', (m.rev || 0) + 1); return; }
        if (far.schema > SCHEMA) throw new Fail('oldapp');
        if (!looksRight(far.data)) throw new Fail('badcloud');
        const next = Math.max(far.rev, m.rev || 0) + 1;
        if (m.base && far.rev < m.rev) {        // GitHub can answer with a slightly old copy just after a save: wait for it, never roll back to it
          if (++behind < 6) throw new Fail('behind');
          behind = 0; await push(mine, far.sha, next); return;
        }
        behind = 0;
        if (far.sha === m.sha && m.base) { if (!same(mine, JSON.parse(m.base))) await push(mine, far.sha, next); return; }
        const theirs = far.data, base = m.base ? JSON.parse(m.base) : noFigures(theirs) ? theirs : undefined;      // an account with no figures yet never wins over a device that has some
        const merged = !m.base && noFigures(mine) ? theirs : merge3(base, mine, theirs);
        if (!same(merged, mine)) env.apply(merged);
        if (same(merged, theirs)) { setMeta({ ...meta(), base: JSON.stringify(theirs), sha: far.sha, rev: far.rev, at: far.at }); return; }
        await push(merged, far.sha, next); return;
      } catch (e) { if (e.kind !== 'clash') throw e; }
    }
    throw new Fail('offline');
  }
  // `sent` replaced an earlier list, so files a past version damaged are checked and sent again.
  async function sendFiles() {
    const todo = env.files.ids().filter(id => !(meta().sent || []).includes(id)); if (!todo.length) return;
    const there = new Set((await api(at(dir + 'files')) || []).map(f => f.name.split('__')[0]));
    for (const id of todo) {
      if (!there.has(id)) {
        const f = await env.files.get(id); if (!f) continue;                              // on another device: that one sends it
        if (f.size <= 20e6) await put(`${dir}files/${id}__${(f.name || 'file').replace(/[^\w.-]+/g, '_').slice(-80)}`, new Uint8Array(await f.arrayBuffer()), 'Attach a statement');
      }
      setMeta({ ...meta(), sent: [...(meta().sent || []), id] });
    }
  }
  async function run() {
    clearTimeout(timer);
    if (!configured || !meta().key) return;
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
      const text = { offline: 'No connection. Saved on this device; it will sync by itself.', signin: 'Your GitHub key has expired or was removed. Sign in with a new one. Your figures are safe on this device.', denied: `This key cannot save to ${home}. Make a new key with Contents set to Read and write.`, oldapp: 'A newer version of the app saved your data. Reload this page.', badcloud: 'The cloud copy looks damaged, so it was not used. Restore an earlier version in Settings.' }[e.kind] || 'Could not sync: ' + e.message;
      if (e.kind === 'behind') { running = false; say('saving'); timer = setTimeout(run, env.patience ? 1 : 5000); return; }
      say(e.kind === 'offline' ? 'offline' : e.kind === 'signin' ? 'signin' : 'error', text);
      if (e.kind === 'signin') { const { key, ...m } = meta(); setMeta(m); }
      if (e.kind === 'offline') { wait = Math.min(300000, (wait || 5000) * 2); timer = setTimeout(run, wait); }
    }
    running = false; if (again && status === 'saved') { again = false; timer = setTimeout(run, 300); }
  }
  return {
    configured, run, home,
    get state() { const m = meta(); return { configured, home, in: !!m.key, before: !!m.base, at: m.at, status, note, pending: !!(m.base && !same(forCloud(env.read()), JSON.parse(m.base))) }; },
    touch() { if (!configured || !meta().key) return; clearTimeout(timer); timer = setTimeout(run, 1500); },
    async signIn(key) {
      let r; try { r = await api('', {}, key); }
      catch (e) { throw new Error(e.kind === 'offline' ? 'No connection. Try again when you are online.' : e.kind === 'signin' ? 'GitHub does not accept this key. Check that you copied all of it.' : 'Could not sign in: ' + e.message); }
      if (!r) throw new Error(`This key cannot open ${home}. Choose that repository when you make the key.`);
      if (r.private !== true) throw new Error(`${home} is public, so nothing was saved. Make it private on GitHub first.`);
      setMeta({ ...meta(), key }); await run();
    },
    signOut() { clearTimeout(timer); setMeta({}); say('idle'); },
    // One entry per day: the last save of that day.
    async versions() { const days = new Map(); for (const c of await api(`/commits?path=${encodeURIComponent(path)}&per_page=100`) || []) { const t = c.commit.committer.date, d = new Date(t), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (!days.has(day)) days.set(day, { id: c.sha, day, at: t }); } return [...days.values()]; },
    async version(id) { const d = unpack(await api(`${at(path)}?ref=${encodeURIComponent(id)}`)); if (!looksRight(d?.data)) throw new Error('That version cannot be read.'); return d.data; },
    async file(id) {
      if (!configured || !meta().key) return; const f = (await api(at(dir + 'files')) || []).find(x => x.name.startsWith(id + '__')); if (!f) return;
      const name = f.name.slice(id.length + 2), got = new File([await api(at(f.path), { raw: true })], name, { type: { pdf: 'application/pdf', csv: 'text/csv', txt: 'text/plain', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }[name.split('.').pop().toLowerCase()] || '' });
      if (got.size === 34) return; await env.files.put(id, got); return got;      // 34 bytes: a copy damaged by an early version
    },
  };
}
if (typeof module !== 'undefined') module.exports = { merge3, makeSync, forCloud, looksRight, same };
