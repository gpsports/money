// State, saved data and shared helpers.
const C = window.Calc, KEY = 'money-planner-v1';
// Validated order (colour-blind safe side by side); a 9th account turns grey instead of reusing a hue.
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const colorOf = a => COLORS[a.color] || '#8a8f8c';

const slip = (m, basic, claims, ee, er, so, soEr, eis, sk, pcb, hrdf, est = false) =>
  ({ m, basic, claims, other: 0, otherDed: 0, eeEpf: ee, erEpf: er, eeSocso: so, erSocso: soEr, eeEis: eis, erEis: eis, skbbk: sk, pcb, hrdf, est });
function defaults() {
  return {
    taxYear: '2027', month: '', payView: '2027', horizon: '10', goal: { amount: '', date: '' }, slYear: '2026', calc: { gross: 5000, ym: '2027-01', from: 3000, to: 15000, step: 500 }, sel: 0, detail: 'yearly',
    payslips: [], withdrawals: [],
    sources: [], budget: { basis: 'latest', savePct: 30, bufferMonths: 6, saveAcc: 'savings', investAcc: 'invest', expenses: ['Food', 'Transport and fuel', 'Phone and internet', 'Car loan', 'Insurance', 'Family', 'Subscriptions', 'Fun'].map(name => ({ name, v: '' })) },
    settings: { name: '', jobTitle: '', dob: '', divRate: 5.5, workUntil: 60, endAge: 60,
      flexWd: 0, bonusMonths: 0, eeRate: 11, cmpA: 5500, cmpB: 6000, inflation: 2.5, optOut: false, b27: true },
    scenarios: [
      { name: '5,000, 5% raise a year', start: 5000, bump: '', bumpAfter: '', growth: 5, cap: 10000 },
      { name: '5,000, no raises', start: 5000, bump: '', bumpAfter: '', growth: 0, cap: 10000 },
    ],
    tax: {
      2026: { sideType: 'none', sideAmt: 0, bizExp: 0, sidePcb: 0, div: 0, reliefs: { lifestyle: 0 } },
      2027: { sideType: 'none', sideAmt: 0, bizExp: 0, sidePcb: 0, div: 0, reliefs: { lifestyle: 0 } },
    },
    inv: { pStart: 10000, pMonthly: 500, pRate: 6, sStart: 0, sMonthly: 500, sRate: 3, sDay: 1, years: 10 },
    car: { down: 10000, rateType: 'eir', flat: 2.5, eir: 4.5, pct: 20, basis: 'salary', margin: 90, running: 900, price: 80000 },
  };
}
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
// Last wage month already inside an EPF balance. The statement's own contribution list decides; without one, a month's
// money is due by the 15th of the next month, plus one more month if that makes a typed balance fit exactly.
const addMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number), k = y * 12 + m - 1 + n; return `${Math.floor(k / 12)}-${String(k % 12 + 1).padStart(2, '0')}`; };
function epfCredited(st, rec) {
  const wd = st.withdrawals.filter(w => w.d <= rec.d).reduce((t, w) => t + +w.a, 0), upTo = ym => st.payslips.filter(r => r.m <= ym), add = rows => rows.reduce((t, r) => t + +r.eeEpf + +r.erEpf, 0);
  let thru = rec.thru || addMonth(rec.d.slice(0, 7), +rec.d.slice(8) >= 15 ? -1 : -2);
  if (!rec.thru && addMonth(thru, 1) < rec.d.slice(0, 7) && upTo(addMonth(thru, 1)).length && Math.abs(add(upTo(addMonth(thru, 1))) - wd - rec.v) < 1) thru = addMonth(thru, 1);
  return { rows: upTo(thru), contrib: add(upTo(thru)), wd, thru };
}
// One payslip against the KWSP statements: did both shares arrive, and are they the same to the sen?
// ok | diff | missing (a statement that should show it does not) | due (no statement late enough yet) | none (no statement lists contributions)
function epfMatch(st, slip) {
  const recs = (st.accounts.find(a => a.type === 'epf')?.balances || []).filter(b => b.paid?.length).sort((a, b) => a.d.localeCompare(b.d)), due = addMonth(slip.m, 1) + '-15';
  if (!recs.length) return { state: 'none', due };
  const rec = recs.filter(b => b.paid.some(x => x.m === slip.m)).at(-1);
  if (rec) {
    const hit = rec.paid.filter(x => x.m === slip.m), add = k => r2(hit.reduce((t, x) => t + x[k], 0)), er = add('er'), ee = add('ee');
    return { state: Math.abs(er - slip.erEpf) < .005 && Math.abs(ee - slip.eeEpf) < .005 ? 'ok' : 'diff', er, ee, d: hit.at(-1).d, due };
  }
  if (slip.m < recs[0].paid.map(x => x.m).sort()[0]) return { state: 'none', due };                  // from before the first statement here
  return { state: recs.at(-1).d > addMonth(slip.m, 1) + '-22' ? 'missing' : 'due', due };              // a week's grace: the 15th can fall on a weekend
}
// EPF month by month, rebuilt from the newest statement of each year: every contribution split 75/15/10, every withdrawal,
// and the balance after each. Anything the list does not explain (dividend, adjustment) becomes its own line, so it always ends on the statement.
function epfLedger(st) {
  const recs = {}, acc = st.accounts.find(a => a.type === 'epf');
  for (const b of [...(acc?.balances || [])].sort((x, y) => x.d.localeCompare(y.d))) if (b.paid?.length && b.p != null) recs[b.year || b.paid.at(-1).d.slice(0, 4)] = b;
  return Object.entries(recs).map(([year, rec]) => {
    const items = [...rec.paid.map(x => ({ ...x, kind: 'in', p: r2((x.er + x.ee) * .75), s: r2((x.er + x.ee) * .15), f: r2((x.er + x.ee) * .10) })),
      ...st.withdrawals.filter(w => w.d.startsWith(year) && w.d <= rec.d).map(w => ({ d: w.d, kind: 'out', p: 0, s: 0, f: 0, [w.k || 'f']: -w.a }))].sort((a, b) => a.d.localeCompare(b.d));
    const add = k => items.reduce((t, x) => t + x[k], 0), gap = k => r2(rec[k] - add(k));
    const open = rec.open || { p: gap('p'), s: gap('s'), f: gap('f') }, bal = { ...open };
    const rest = { p: r2(gap('p') - open.p), s: r2(gap('s') - open.s), f: r2(gap('f') - open.f) };
    if (['p', 's', 'f'].some(k => Math.abs(rest[k]) > .005)) items.push({ d: rec.d, kind: 'other', ...rest });
    for (const x of items) { for (const k of ['p', 's', 'f']) bal[k] = r2(bal[k] + x[k]); x.net = r2(x.p + x.s + x.f); x.bal = r2(bal.p + bal.s + bal.f); }
    return { year, rec, open: r2(open.p + open.s + open.f), items };
  }).sort((a, b) => b.year.localeCompare(a.year));
}
// Adds new settings to older saved data, and builds the account list from the old single-balance fields.
function upgrade(saved) {
  const d = defaults(), st = Object.assign({}, d, saved);
  for (const k of ['settings', 'car', 'calc', 'inv', 'goal', 'budget']) st[k] = { ...d[k], ...st[k] };
  if (!st.planned27) Object.assign(st, { taxYear: '2027', payView: '2027', planned27: 1 });   // once per device: planning screens open on 2027
  if (!Array.isArray(st.accounts)) {
    const old = saved.epfBal != null && saved.epfBalDate, inv = saved.inv;      // figures from the first version of the planner
    const c = old && epfCredited(st, { d: saved.epfBalDate, v: saved.epfBal }), fits = c && Math.abs(c.contrib - c.wd - saved.epfBal) < 1;
    const split = fits ? { p: r2(c.contrib * .75), s: r2(c.contrib * .15), f: r2(c.contrib * .10 - c.wd), est: true } : {};
    st.accounts = [
      { id: 'epf', type: 'epf', name: 'EPF', balances: old ? [{ d: saved.epfBalDate, v: saved.epfBal, ...split, src: 'i-Akaun' }] : [] },
      { id: 'invest', type: 'invest', name: 'Investments', monthly: inv?.pMonthly || 0, start: inv ? '2027-01' : '', rate: inv?.pRate ?? 6, balances: inv ? [{ d: '2027-01-01', v: inv.pStart, src: 'Plan' }] : [] },
      { id: 'savings', type: 'savings', name: 'Savings', monthly: inv?.sMonthly || 0, start: inv ? '2027-01' : '', rate: inv?.sRate ?? 3, balances: +inv?.sStart ? [{ d: '2027-01-01', v: inv.sStart, src: 'Plan' }] : [] },
    ];
  }
  for (const x of st.accounts) if (x.color == null) { const used = st.accounts.map(y => y.color); x.color = [0, 1, 2, 3, 4, 5, 6, 7, 8].find(k => !used.includes(k)) ?? 8; }   // a colour stays with its account
  return st;
}
// ---------- safe saving ----------
// Earlier versions kept on this device: one a day, plus one before anything that replaces figures.
const HISTORY = 'money-history';
const kept = { list() { try { const l = JSON.parse(localStorage.getItem(HISTORY)); return Array.isArray(l) ? l : []; } catch { return []; } } };
function keepVersion(why, data) {
  if (!data) return; let list = kept.list(); if (list[0]?.data === data) return;
  list = [{ at: new Date().toISOString(), why, data }, ...list].slice(0, 15);
  while (list.length) { try { localStorage.setItem(HISTORY, JSON.stringify(list)); return; } catch { list.pop(); } }   // short of space: drop the oldest
}
// A salary plan's name always describes its own numbers; it is never typed.
const planName = s => { const n = v => (+v).toLocaleString('en-MY'); return `${n(s.start)}${+s.bump > 0 && s.bumpAfter !== '' && s.bumpAfter != null ? ` then ${n(s.bump)} after ${s.bumpAfter} month${+s.bumpAfter === 1 ? '' : 's'}${+s.bump2 > 0 && s.bump2After !== '' && s.bump2After != null ? `, ${n(s.bump2)} after ${s.bump2After} more` : ''}` : ''}, ${+s.growth ? `+${+s.growth}% a year${+s.cap ? ' to ' + n(s.cap) : ''}` : 'no raises'}`; };
// A plan with no starting salary is an emptied one: it goes, and the chosen plan stays chosen.
function dropEmptyPlans(st) { const pick = st.scenarios[st.sel], keep = st.scenarios.filter(x => x && +x.start > 0); if (!keep.length) return; st.scenarios = keep; const i = keep.indexOf(pick); if (String(st.sel) !== String(i)) st.sel = Math.max(0, i); }
const nameScenarios = st => { for (const x of st.scenarios) x.name = planName(x); };
// Drops rows that could crash a page (no date, not a number) and puts back anything every page relies on.
function repair(st) {
  const day = /^\d{4}-\d{2}-\d{2}$/, num = v => v !== '' && v != null && Number.isFinite(+v), d = defaults(), was = JSON.stringify(st);
  st.payslips = (Array.isArray(st.payslips) ? st.payslips : []).filter(r => r && /^\d{4}-(0[1-9]|1[0-2])$/.test(r.m));
  for (const r of st.payslips) if (!r.src) r.est = true;      // confirmed means a payslip file was read for it; nothing else counts
  st.withdrawals = (Array.isArray(st.withdrawals) ? st.withdrawals : []).filter(w => w && day.test(w.d));
  st.accounts = st.accounts.filter(a => a && a.id && a.type); for (const a of st.accounts) { a.name = String(a.name || 'Account'); a.balances = (Array.isArray(a.balances) ? a.balances : []).filter(b => b && day.test(b.d) && num(b.v)); }
  if (!st.accounts.some(a => a.type === 'epf')) st.accounts.unshift({ id: 'epf', type: 'epf', name: 'EPF', balances: [], color: 0 });
  const ym = /^\d{4}-(0[1-9]|1[0-2])$/;
  st.sources = (Array.isArray(st.sources) ? st.sources : []).filter(x => x && x.id && ['side', 'trading'].includes(x.kind)); for (const x of st.sources) { x.name = String(x.name || 'Income'); x.records = (Array.isArray(x.records) ? x.records : []).filter(r => r && ym.test(r.m) && Number.isFinite(+r.v)); }
  st.budget.expenses = (Array.isArray(st.budget.expenses) ? st.budget.expenses : []).filter(e => e && typeof e === 'object');
  if (!Array.isArray(st.scenarios) || !st.scenarios.length) st.scenarios = d.scenarios;
  dropEmptyPlans(st); nameScenarios(st);
  if (!st.scenarios[st.sel]) st.sel = 0;
  for (const y of ['2026', '2027']) st.tax[y] = { ...d.tax[y], ...st.tax?.[y], reliefs: { ...st.tax?.[y]?.reliefs } };
  return JSON.stringify(st) !== was;
}
const read = text => { const d = JSON.parse(text); if (!d || typeof d !== 'object' || Array.isArray(d)) throw 0; const st = upgrade(d); if (repair(st)) keepVersion('Before a repair', text); return st; };
let S, notice = '';
// If this device lost or rolled back its figures, forget what it last agreed with the account. Otherwise the gap would look
// like the user deleting things, and syncing would delete them everywhere. Without it, the account's copy wins.
function forgetBase() { try { const m = JSON.parse(localStorage.getItem('money-sync')); if (m?.base) { delete m.base; delete m.sha; delete m.rev; localStorage.setItem('money-sync', JSON.stringify(m)); } } catch { localStorage.removeItem('money-sync'); } }
{ const text = localStorage.getItem(KEY);
  if (text === null) forgetBase();
  try { S = read(text || '{}'); }
  catch {   // unreadable: set it aside and go back to the newest version that still opens
    forgetBase(); localStorage.setItem(KEY + '-unreadable', text);
    for (const v of kept.list()) { try { S = read(v.data); notice = `Your last save could not be read, so this is the version from ${new Date(v.at).toLocaleString('en-MY')}.`; break; } catch { } }
    if (!S) { S = upgrade({}); notice = 'Your saved figures could not be read and no earlier version was found here. Sign in or restore a backup.'; }
  } }
const dobOf = () => S.settings.dob || `${new Date().getFullYear() - 30}-01-01`;
const isEmpty = () => !S.payslips.length && S.accounts.every(a => !a.balances.length);
function store() {
  const text = JSON.stringify(S), old = localStorage.getItem(KEY); if (text === old) return;
  if (old && kept.list()[0]?.at.slice(0, 10) !== new Date().toISOString().slice(0, 10)) keepVersion('Daily copy', old);
  try { localStorage.setItem(KEY, text); if (notice.startsWith('Not saved')) notice = ''; } catch { notice = 'Not saved: this browser is out of space. Use Back up now.'; }
}
const save = () => { store(); cloud.touch(); };
// Replaces everything with another version, keeping the current one first.
function replaceAll(data, why) { keepVersion(why, JSON.stringify(S)); const view = Object.fromEntries(VIEW_KEYS.map(k => [k, S[k]])); const st = upgrade({ ...view, ...data }); repair(st); S = st; save(); }

// ---------- helpers ----------
const fmt = (x, d = 2) => (x < 0 ? '-' : '') + 'RM ' + Math.abs(+x || 0).toLocaleString('en-MY', { minimumFractionDigits: d, maximumFractionDigits: d });
const f0 = x => fmt(x, 0);
const n2 = x => (+x || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
function set(o, p, v) { const ks = p.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k] ??= {}, o)[last] = v; }
const inp = (p, o = {}) => `<input data-p="${p}" ${o.text ? '' : 'type="number" step="any"'} value="${esc(get(S, p))}" class="${o.cls || ''}" ${o.attr || ''}>`;
const field = (label, p, o) => `<label>${label}${inp(p, o)}</label>`;
const sel = (p, opts) => `<select data-p="${p}">${opts.map(([v, t]) => `<option value="${v}" ${String(get(S, p)) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
const kpi = (label, val, cls = '') => `<div class="kpi"><span>${label}</span><b class="${cls}">${val}</b></div>`;
const sum = (a, k) => a.reduce((t, r) => t + (+(typeof k === 'function' ? k(r) : r[k]) || 0), 0);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mLabel = m => { const [y, mm] = m.split('-'); return MON[+mm - 1] + ' ' + y; };
const slipNet = r => r2(+r.basic + +r.claims + +(r.other || 0) - +(r.otherDed || 0) - r.eeEpf - r.eeSocso - r.eeEis - r.skbbk - r.pcb);

function ageAt(y, mo) { const [by, bm] = dobOf().split('-').map(Number); return ((y - by) * 12 + (mo + 1 - bm)) / 12; }
function payFor(gross, ym) {
  const [y, m] = ym.split('-').map(Number);
  return C.payslip(gross, { ym, age: ageAt(y, m - 1), eeRate: +S.settings.eeRate, optOut: !!S.settings.optOut, b27: !!S.settings.b27 });
}
function year2027(sc) {
  const months = [];
  for (let m = 0; m < 12; m++) {
    const g = C.wageAt(sc, m), row = { ...payFor(g, `2027-${String(m + 1).padStart(2, '0')}`), bonus: 0 };
    const bonus = m === 11 ? g * (+S.settings.bonusMonths || 0) : 0;
    if (bonus) {   // EPF also applies to bonus; PCB on bonus is settled in the final tax bill below
      const e = C.epf(g + bonus, ageAt(2027, 11), +S.settings.eeRate);
      const dEe = e.ee - row.eeEpf;
      Object.assign(row, { bonus, gross: g + bonus, eeEpf: e.ee, erEpf: e.er, net: r2(row.net + bonus - dEe) });
    }
    months.push(row);
  }
  return { months, gross: sum(months, 'gross'), ee: sum(months, 'eeEpf'), er: sum(months, 'erEpf'), so: sum(months, 'socsoEe'),
    ei: sum(months, 'eisEe'), pcb: sum(months, 'pcb'), sk: sum(months, 'skbbk'), net: sum(months, 'net') };
}
function taxFor(y, b) {
  const t = S.tax[y], side = +t.sideAmt || 0, isBiz = t.sideType === 'business', isEmp = t.sideType === 'employment', sf = typeof sideFor === 'function' ? sideFor(y) : null;   // income sources, when there are any, replace the Tax page's own boxes
  const o = { ya: +y, b27: !!S.settings.b27, lindung: b.sk, employment: b.gross, epfEe: b.ee, socsoEis: b.so + b.ei, pcbPaid: b.pcb, otherPcb: sf ? 0 : +t.sidePcb || 0,
    dividends: sf ? sf.div : +t.div || 0, reliefs: t.reliefs, sideEmployment: sf ? sf.emp : isEmp ? side : 0,
    bizRevenue: sf ? sf.biz : isBiz ? side : 0, bizExpenses: sf ? 0 : isBiz ? (+t.bizExp || 0) : 0 };
  const full = C.taxYear(o);
  const salOnly = C.taxYear({ ...o, sideEmployment: 0, bizRevenue: 0, bizExpenses: 0, dividends: 0, otherPcb: 0 });
  const sideCash = sf ? sf.emp + sf.biz : t.sideType === 'none' ? 0 : isBiz ? side - (+t.bizExp || 0) : side;
  const due = full.tax + full.divTax;
  const cash = b.gross + sideCash + o.dividends - b.ee - b.so - b.ei - b.sk - due;
  return { full, salOnly, sideCash, cash, due, extraTax: r2(due - salOnly.tax) };
}
const epfAcc = () => S.accounts.find(a => a.type === 'epf');
const OUT_AGE = 55;      // everything is withdrawn at the end of the year you turn 55, after that year's dividend
const outYear = () => +dobOf().slice(0, 4) + OUT_AGE;
function epfSettings(endAge = OUT_AGE) {
  const s = S.settings, sc = S.scenarios[S.sel] || S.scenarios[0], b = C.latestBalance(epfAcc(), today()) || { d: today(), v: 0 };
  const [y, m] = addMonth(epfCredited(S, b).thru, 1).split('-').map(Number), k = y * 12 + m - 1;   // first wage month not yet in that balance
  const open = b.p != null ? { p: +b.p, s: +b.s, f: +b.f } : { p: b.v * .75, s: b.v * .15, f: b.v * .10 };
  return { dob: dobOf(), startYear: Math.floor(k / 12), startMonth: k % 12, open, divRate: +s.divRate, workUntil: +s.workUntil,
    endAge, flexWd: +s.flexWd, bonusMonths: +s.bonusMonths, eeRate: +s.eeRate };
}
// Wage for a month: the saved payslip if there is one, else the salary scenario (which starts Jan 2027).
const wageOf = sc => (y, mo) => { const r = S.payslips.find(x => x.m === `${y}-${String(mo + 1).padStart(2, '0')}`);
  return r ? +r.basic + +(r.other || 0) : C.wageAt(sc, Math.max(0, (y - 2027) * 12 + mo)); };
const runEPF = (sc, endAge) => C.projectEPF(sc, { ...epfSettings(endAge), wage: wageOf(sc) });

const RELIEF_NAMES = { individual: 'Individual', epf: 'EPF', socsoEis: 'SOCSO + EIS', lindung: 'LINDUNG 24 (Budget 2027)', ...Object.fromEntries(C.RELIEFS.map(([k, l]) => [k, l.split(' (')[0]])) };
