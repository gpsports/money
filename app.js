// Pages, charts, the attach sheet and events.

// ---------- charts ----------
let PLOTS = [];
// o: { xs, label(i), axis: 'year' | 'age', series: [{ name, c, vals, w, dash, dots }], marks, stacked, h, aria }. Null values leave gaps.
function plot(o) {
  PLOTS.push(o);
  const keys = o.series.filter(s => !s.quiet);
  return `<div class="plot" data-plot="${PLOTS.length - 1}" style="height:${o.h || 280}px" tabindex="0" role="img" aria-label="${esc(o.aria)}"></div>
    ${keys.length > 1 ? `<div class="legend">${keys.map(s => `<span><i class="${o.stacked ? 'sq' : ''}" style="background:${s.dash ? `repeating-linear-gradient(90deg,${s.c} 0 4px,transparent 4px 7px)` : s.c}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}`;
}
// Adapter for the calculator pages, which pass [x, y] points against age.
const chart = (series, marks) => plot({ xs: series[0].pts.map(p => p[0]), label: i => 'Age ' + Math.floor(series[0].pts[i][0]), axis: 'age', marks, aria: 'Balance by age: ' + series.map(s => `${s.name} ends at ${f0(s.pts.at(-1)[1])}`).join('; '),
  series: series.map(s => ({ name: s.name, c: s.c, w: s.w, vals: s.pts.map(p => p[1]) })) });
const short = v => Math.abs(v) >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : Math.abs(v) >= 1000 ? +(v / 1000).toFixed(1) + 'k' : Math.round(v);
function drawPlots() {
  document.querySelectorAll('.plot').forEach(el => {
    const o = PLOTS[+el.dataset.plot], W = el.clientWidth, H = el.clientHeight, L = 44, B = 24, T = 10, R = 12; if (!W || !o) return;
    const n = o.xs.length, x0 = o.xs[0], x1 = o.xs[n - 1], tops = o.stacked ? o.xs.map((_, i) => sum(o.series, s => s.vals[i])) : o.series.flatMap(s => s.vals.filter(v => v != null));
    const mx = Math.max(...tops, 1), mn = Math.min(0, ...tops), pw = 10 ** Math.floor(Math.log10(mx)), y1 = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find(k => k * pw >= mx) * pw;
    const X = x => L + (x - x0) / (x1 - x0 || 1) * (W - L - R), Y = y => H - B - (y - mn) / (y1 - mn) * (H - B - T);
    let g = ''; for (let i = 0; i <= 4; i++) { const v = y1 * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="gl"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${short(v)}</text>`; }
    const span = x1 - x0, step = o.axis === 'year' && span <= 2.1 ? .25 : Math.max(1, Math.ceil(span / (W < 560 ? 5 : 10)));
    for (let a = Math.ceil(x0 / step - 1e-6) * step; a <= x1 + 1e-6; a += step) { const x = X(a); g += `<text x="${Math.min(W - 16, Math.max(L, x))}" y="${H - 5}" text-anchor="middle">${o.axis === 'age' ? Math.round(a) : step < 1 ? MON[Math.round((a % 1) * 12) % 12] + " '" + String(Math.floor(a + 1e-6)).slice(2) : a}</text>`; }
    for (const a of o.marks || []) if (a > x0 && a <= x1) g += `<line x1="${X(a)}" x2="${X(a)}" y1="${T}" y2="${H - B}" class="mk"/>`;
    const path = (vals, f) => { let d = '', pen = false; vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(o.xs[i]).toFixed(1) + ' ' + f(v, i).toFixed(1); pen = true; }); return d; };
    if (o.stacked) {
      const base = o.xs.map(() => 0);
      for (const s of o.series) { const lo = [...base]; s.vals.forEach((v, i) => base[i] += v); g += `<path d="${path(base, v => Y(v))}${o.xs.map((_, k) => { const i = n - 1 - k; return 'L' + X(o.xs[i]).toFixed(1) + ' ' + Y(lo[i]).toFixed(1); }).join('')}Z" fill="${s.c}" stroke="#fff" stroke-width="2"/>`; }
    } else for (const s of o.series) {
      g += `<path d="${path(s.vals, v => Y(v))}" fill="none" stroke="${s.c}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 5"' : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
      if (s.dots) s.vals.forEach((v, i) => { const nx = s.vals.findIndex((q, k) => k > i && q != null); if (v != null && (nx < 0 || X(o.xs[nx]) - X(o.xs[i]) > 11)) g += `<circle cx="${X(o.xs[i])}" cy="${Y(v)}" r="4.5" fill="${s.c}" stroke="#fff" stroke-width="2"/>`; });
    }
    el.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">${g}<line class="xh" y1="${T}" y2="${H - B}" hidden/></svg><div class="tip" hidden></div>`;
    const xh = el.querySelector('.xh'), tip = el.querySelector('.tip'); let at = n - 1;
    const show = i => {
      at = Math.max(0, Math.min(n - 1, i)); const px = X(o.xs[at]); xh.removeAttribute('hidden'); xh.setAttribute('x1', px); xh.setAttribute('x2', px);
      const rows = o.series.filter(s => s.vals[at] != null).map(s => [s.c, s.vals[at], s.name]); if (o.stacked) rows.reverse().unshift(['', tops[at], 'Total']);
      tip.replaceChildren(Object.assign(document.createElement('div'), { className: 'when', textContent: o.label(at) }), ...rows.map(([c, v, name]) => { const r = document.createElement('div'), k = document.createElement('i'), b = document.createElement('b'), t = document.createElement('span'); k.style.background = c || 'transparent'; b.textContent = f0(v); t.textContent = name; r.append(k, b, t); return r; }));
      tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, px > W / 2 ? px - tip.offsetWidth - 12 : px + 12)) + 'px';
    };
    const hide = () => { xh.setAttribute('hidden', ''); tip.hidden = true; };
    el.onpointermove = e => { const v = x0 + (e.clientX - el.getBoundingClientRect().left - L) / (W - L - R) * (x1 - x0); let b = 0; o.xs.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(o.xs[b] - v)) b = i; }); show(b); };
    el.onpointerleave = hide; el.onblur = hide; el.onfocus = () => { if (el.matches(':focus-visible')) show(at); };
    el.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); show(at + d * (e.shiftKey ? 12 : 1)); } if (e.key === 'Escape') hide(); };
  });
}

// ---------- accounts over time ----------
const monthsTo = age => { const [y, m] = dobOf().split('-').map(Number), [ty, tm] = today().split('-').map(Number); return (y + age - ty) * 12 + 12 - tm; };      // to December of that year
const HORIZONS = [['1', '1 year'], ['5', '5 years'], ['10', '10 years'], ['20', '20 years'], ['age55', 'Age 55']];
const horizonMonths = () => (HORIZONS.some(h => h[0] === S.horizon) || (S.horizon = '10'), S.horizon.startsWith('age') ? Math.max(1, monthsTo(+S.horizon.slice(3))) : +S.horizon * 12);
const horizonPick = () => `<div class="seg" role="group" aria-label="How far ahead">${HORIZONS.map(([k, t]) => `<button data-set="horizon" data-v="${k}" aria-pressed="${S.horizon === k}">${t}</button>`).join('')}</div>`;
const scenario = () => S.scenarios[S.sel] || S.scenarios[0];
function seriesOf(acc, months) {
  const from = today(), [fy, fm] = from.split('-').map(Number);
  if (acc.type !== 'epf') return C.projectAccount(acc, from, months);
  const by = Object.fromEntries(runEPF(scenario(), 75).rows.map(r => [r.y * 12 + r.mo, r.bal]));
  let last = C.latestBalance(acc, from)?.v || 0; const vals = [last];
  for (let i = 1; i <= months; i++) vals.push(last = by[fy * 12 + fm - 1 + i] ?? last);
  return vals;
}
const atMonth = i => { const [y, m] = today().split('-').map(Number), k = m - 1 + i; return `${MON[k % 12]} ${y + Math.floor(k / 12)}`; };
const dec = d => { const [y, m, dd] = d.split('-').map(Number); return y + (m - 1) / 12 + (dd - 1) / 372; };
const monthX = i => { const [y, m] = today().split('-').map(Number); return i ? y + (m + i) / 12 : dec(today()); };   // end of the i-th month ahead
const niceDate = d => { const [y, m, dd] = d.split('-').map(Number); return `${dd} ${MON[m - 1]} ${y}`; };
const thin = N => [...Array(N + 1).keys()].filter(i => i % (N > 72 ? 3 : 1) === 0 || i === N);
const realNow = (v, months) => v / Math.pow(1 + (+S.settings.inflation || 0) / 100, months / 12);

// ---------- overview ----------
function todo() {
  const t = today(), list = [], [y, m] = t.split('-').map(Number), have = S.payslips.filter(r => !r.est).map(r => r.m).sort(), prev = iso(new Date(y, m - 2, 1)).slice(0, 7);
  if (S.payslips.length) for (let [yy, mm] = (have[0] || prev).split('-').map(Number); `${yy}-${String(mm).padStart(2, '0')}` <= prev; mm === 12 ? (yy++, mm = 1) : mm++) {
    const ym = `${yy}-${String(mm).padStart(2, '0')}`, r = S.payslips.find(x => x.m === ym); if (!r || r.est) list.push([`${mLabel(ym)} payslip is missing`, 'Attach it to keep your income and EPF right.', '']);
  }
  for (const r of S.payslips.filter(x => !x.est)) { const e = epfMatch(S, r); if (e.state === 'diff') list.push([`${mLabel(r.m)} EPF does not match`, `Payslip ${n2(+r.erEpf + +r.eeEpf)}, KWSP received ${n2(e.er + e.ee)}. Ask HR.`, 'epf', 'See']); if (e.state === 'missing') list.push([`${mLabel(r.m)} EPF was not received`, `${n2(+r.erEpf + +r.eeEpf)} was due by ${niceDate(e.due)} and is not on your statement. Ask HR.`, 'epf', 'See']); }
  for (const a of S.accounts) {
    const b = C.latestBalance(a, t), plan = a.balances.find(x => x.d > t);
    if (!b) list.push([`${a.name} has no balance yet`, plan ? `It counts as RM0 today. Your plan of ${f0(plan.v)} starts ${niceDate(plan.d)}.` : 'It counts as RM0 until you add one.', a.id]);
    else if ((new Date(t) - new Date(b.d)) / 864e5 > 35) list.push([`${a.name} is out of date`, `Last balance: ${niceDate(b.d)}.`, a.id]);
  }
  return list;
}
function goalPanel() {
  const g = S.goal, sav = S.accounts.filter(x => x.type === 'savings'), now = sum(sav, x => C.latestBalance(x, today())?.v || 0), T = +g.amount || 0;
  let msg = '<p class="muted">Set an amount and a month to see if your deposits get you there.</p>';
  if (T > 0 && !sav.length) msg = '<p class="muted">Add a savings account first.</p>';
  if (T > 0 && sav.length) {
    const long = sav.map(x => C.projectAccount(x, today(), 480)), hit = long[0].findIndex((_, i) => long.reduce((t, v) => t + v[i], 0) >= T), pct = Math.min(100, 100 * now / T);
    msg = `<div class="bar" role="img" aria-label="${pct.toFixed(0)}% saved"><i style="width:${pct}%"></i></div><p>${fmt(now)} of ${f0(T)} saved. ${hit === 0 ? '<b class="good">Target reached.</b>' : hit > 0 ? `You get there in <b>${atMonth(hit)}</b> at this pace.` : 'This pace does not reach it within 40 years.'}</p>`;
    if (g.date && hit !== 0) {
      const [ty, tm] = g.date.split('-').map(Number), [y, m] = today().split('-').map(Number), n = (ty - y) * 12 + tm - m, others = n > 0 ? sum(sav.slice(1), x => C.projectAccount(x, today(), n).at(-1)) : 0;
      const raw = n > 0 ? C.neededMonthly(sav[0], today(), n, T - others) : null, need = raw == null ? null : Math.ceil(raw * 100) / 100, have = +sav[0].monthly || 0;
      msg += need == null ? '<p class="bad">That month leaves no time to save.</p>' : `<p>For ${mLabel(g.date)} you need <b>${fmt(need)} a month</b> in ${esc(sav[0].name)}. You plan ${fmt(have)}: <b class="${have >= need ? 'good' : 'bad'}">${have >= need ? 'enough' : fmt(need - have) + ' short'}</b>.</p>`;
    }
  }
  return `<section><h2>Savings target</h2><div class="two">${field('Target (RM)', 'goal.amount', { attr: 'min="0" placeholder="50000"' })}<label>By<input type="month" data-p="goal.date" value="${esc(g.date)}"></label></div>${msg}</section>`;
}
const welcome = () => `<h1>See all your money in one place</h1><p>EPF, investments, savings and pay: what you have now, and what it could grow to.</p>
  <ul class="list start">${cloud.configured && !cloud.state.in ? '<li><button data-act="signin"><span>Sign in<small>Bring back everything saved on your other devices.</small></span></button></li>' : ''}<li><button data-act="attach"><span>Attach a statement or payslip<small>PDF, CSV or picture. The app finds the figures and you check them.</small></span></button></li>
    <li><button data-act="import"><span>Restore a backup<small>Bring your figures over from another device.</small></span></button></li>
    <li><a href="#/accounts"><span>Type your balances<small>Open an account and enter what it holds today.</small></span></a></li></ul>
  <section><h2>About you</h2><div class="two" style="max-width:520px">${field('Your name', 'settings.name', { text: true, attr: 'autocomplete="given-name"' })}<label>Date of birth, for the age 55 forecast<input type="date" data-p="settings.dob" value="${esc(S.settings.dob)}"></label></div></section>
  <p class="muted">${cloud.configured ? 'What you add stays in this browser until you sign in. Then it is also saved to your private GitHub repository.' : 'Everything you add stays in this browser. Nothing is uploaded.'}</p>`;
function pageOverview() {
  if (isEmpty()) return welcome();
  const N = horizonMonths(), ser = S.accounts.map(a => ({ a, v: seriesOf(a, N), y1: seriesOf(a, 12)[12] })), tot = i => sum(ser, x => x.v[i]), ix = thin(N), list = todo(), blank = S.accounts.filter(a => !C.latestBalance(a, today())).length;
  return `
  <header class="top"><div><p class="lbl">${S.settings.name ? esc(S.settings.name) + ', your' : 'Your'} net worth today</p><p class="fig">${fmt(tot(0))}</p>${blank ? `<p class="muted">${blank} of ${S.accounts.length} accounts have no balance yet, so this is not the full picture.</p>` : ''}</div>
    <div class="then"><p class="lbl">${atMonth(N)}, if your plan holds</p><p class="fig2">${f0(tot(N))}</p><p class="muted">${f0(realNow(tot(N), N))} in today's money</p></div></header>
  ${horizonPick()}
  ${plot({ xs: ix.map(monthX), label: i => ix[i] ? 'End of ' + atMonth(ix[i]) : 'Today', axis: 'year', stacked: true, h: 300, aria: `Forecast by account, from ${f0(tot(0))} today to ${f0(tot(N))} in ${atMonth(N)}`, series: ser.map(x => ({ name: x.a.name, c: colorOf(x.a), vals: ix.map(i => x.v[i]) })) })}
  <div class="cols"><div>
    <section><h2>Where it sits</h2><div class="scrollx"><table class="rows"><tr><th>Account</th><th>Today</th><th>In a year</th><th>${atMonth(N)}</th></tr>
      ${ser.map(x => { const b = C.latestBalance(x.a, today()); return `<tr><td><a href="#/acc/${esc(x.a.id)}"><i class="dot" style="background:${colorOf(x.a)}"></i>${esc(x.a.name)}</a><small>${b ? niceDate(b.d) : 'No balance yet'}</small></td><td><b>${fmt(x.v[0])}</b></td><td>${f0(x.y1)}</td><td>${f0(x.v[N])}</td></tr>`; }).join('')}
      <tr class="tot"><td>Total</td><td>${fmt(tot(0))}</td><td>${f0(sum(ser, 'y1'))}</td><td>${f0(tot(N))}</td></tr></table></div>
      <p class="muted">Forecasts are estimates from the growth rates and deposits you set on each account. EPF follows the "${esc(scenario().name)}" salary plan and is mostly locked until 55.</p></section>
  </div><div>
    ${list.length ? `<section><h2>Needs you</h2><ul class="todo">${list.map(([t, d, id, see]) => `<li><div><b>${esc(t)}</b><small>${esc(d)}</small></div>${see ? `<a class="btn" href="#/acc/${esc(id)}">${see}</a>` : `<button class="btn" data-act="attach" data-acc="${esc(id)}">Attach</button>`}</li>`).join('')}</ul></section>` : '<section><h2>Up to date</h2><p class="muted">Every payslip and balance is current.</p></section>'}
    ${goalPanel()}
  </div></div>`;
}

// ---------- one account ----------
const TYPES = [['invest', 'Investment'], ['savings', 'Savings (daily interest)'], ['cash', 'Cash or bank account']];
function pageAccount(id) {
  const i = S.accounts.findIndex(a => a.id === id), a = S.accounts[i]; if (!a) return pageAccounts();
  const e = a.type === 'epf', b = C.latestBalance(a, today()), N = horizonMonths(), v = seriesOf(a, N), ix = thin(N), p = `accounts.${i}`;
  const recs = a.balances.filter(x => x.d <= today()).sort((x, y) => x.d.localeCompare(y.d)), prev = recs.at(-2), led = e ? epfLedger(S) : [];
  const day = {}; for (const y of led) for (const x of y.items) day[x.d] = { d: x.d, v: x.bal }; for (const x of recs) day[x.d] = x;   // a recorded balance wins over a rebuilt one
  const past = Object.values(day).sort((x, y) => x.d.localeCompare(y.d)), c = colorOf(a);
  const xs = [...past.map(x => dec(x.d)), ...ix.slice(1).map(monthX)], pn = past.length;
  const hist = a.balances.map((x, j) => [x, j]).sort(([x], [y]) => y.d.localeCompare(x.d)).map(([x, j]) => `<tr><td class="nw">${niceDate(x.d)}${x.d > today() ? ` <span class="tag">${b && x.src === 'Plan' ? 'Plan, not used' : 'Plan'}</span>` : ''}</td><td><b>${n2(x.v)}</b>${x.orig ? `<small>${esc(x.orig.cur)} ${n2(x.orig.amt)} at ${x.orig.fx}</small>` : ''}</td>
    ${e ? `<td>${x.p != null ? n2(x.p) : ''}</td><td>${x.s != null ? n2(x.s) : ''}</td><td>${x.f != null ? n2(x.f) : ''}</td>` : ''}<td class="l">${x.fileId ? `<button class="link" data-act="openfile" data-id="${esc(x.fileId)}">${esc(x.src)}</button>` : esc(x.src || 'Typed')}${x.est ? '<small>split estimated</small>' : ''}</td>
    <td><button class="x" data-act="delbal" data-i="${i}" data-j="${j}" aria-label="Delete the ${niceDate(x.d)} balance">✕</button></td></tr>`).join('');
  return `
  <header class="top"><div><p class="lbl"><i class="dot" style="background:${c}"></i>${esc(a.name)}</p><p class="fig">${b ? fmt(b.v) : 'No balance yet'}</p>
      <p class="muted">${b ? niceDate(b.d) : 'Attach a statement or type today\'s balance.'}${prev ? `. ${b.v >= prev.v ? 'Up' : 'Down'} ${fmt(Math.abs(b.v - prev.v))} since ${niceDate(prev.d)}` : ''}${b?.p != null ? `. Persaraan ${f0(b.p)}, Sejahtera ${f0(b.s)}, Fleksibel ${f0(b.f)}` : ''}</p></div>
    <div class="then"><p class="lbl">${atMonth(N)}, if your plan holds</p><p class="fig2">${f0(v[N])}</p><p class="muted">${f0(realNow(v[N], N))} in today's money</p></div></header>
  <p class="acts"><button class="btn main" data-act="attach" data-acc="${esc(a.id)}">Attach statement</button> <button class="btn" data-act="typebal">Type a balance</button></p>
  <form data-bal="${i}" class="typebal" hidden><label>Date<input type="date" name="d" value="${today()}" required></label>
    ${e ? '<label>Total (RM)<input type="number" step="0.01" min="0" name="v"></label><span class="or">or</span><label>Persaraan<input type="number" step="0.01" min="0" name="p"></label><label>Sejahtera<input type="number" step="0.01" min="0" name="s"></label><label>Fleksibel<input type="number" step="0.01" min="0" name="f"></label>' : '<label>Balance (RM)<input type="number" step="0.01" name="v" required></label>'}
    <button class="btn main">Save</button>${e ? '' : '<p class="muted">A future date is kept as a plan and joins the forecast from that month.</p>'}</form>
  ${horizonPick()}
  ${plot({ xs: xs.length > 1 ? xs : [monthX(0), ...xs], axis: 'year', h: 260, aria: `${a.name}: ${past.length} past balances, then a forecast to ${f0(v[N])} in ${atMonth(N)}`, label: k => { const q = xs.length > 1 ? k : k - 1; return q < pn ? (past[q] ? 'Recorded ' + niceDate(past[q].d) : 'Today') : 'Forecast, end of ' + atMonth(ix[q - pn + 1]); },
    series: [{ name: 'Recorded', c, dots: true, vals: [...past.map(x => x.v), ...ix.slice(1).map(() => null)] }, { name: 'Forecast', c, dash: true, vals: [...past.map((x, k) => k === pn - 1 ? x.v : null), ...ix.slice(1).map(k => v[k])] }] })}
  ${e ? epfMonths(led) : ''}
  <div class="cols"><div>
    <section><h2>Statements and balances</h2>${hist ? `<div class="scrollx"><table><tr><th>Date</th><th>Balance (RM)</th>${e ? '<th>Persaraan</th><th>Sejahtera</th><th>Fleksibel</th>' : ''}<th class="l">From</th><th></th></tr>${hist}</table></div>` : '<p class="muted">Nothing here yet.</p>'}</section>
    ${e ? epfCheck() : ''}
  </div><div>
    <section><h2>Plan</h2>${e ? `${pickPlan()}${salaryWords()}<form data-save="epfplan" novalidate>${planFields()}<div class="two" style="margin-top:14px">${field('Dividend % a year', 'settings.divRate')}${field('Fleksibel withdrawal a month', 'settings.flexWd')}</div>${saveBar('epfplan')}</form><p><button class="btn" data-act="addsc">Add a salary plan</button></p><p class="muted">EPF added 6.30% for 2024 and 6.15% for 2025. <a href="#/epf">See the full projection to 55</a>.</p>`
      : `<form data-save="acc" novalidate><div class="two">${field('Add each month (RM)', p + '.monthly')}<label>Starting<input type="month" data-p="${p}.start" value="${esc(a.start || '')}"></label>${field('Growth % a year', p + '.rate')}<label>Type${sel(p + '.type', TYPES)}</label></div>${field('Name', p + '.name', { text: true })}${saveBar('acc')}</form><p><button class="link bad" data-act="delacc" data-i="${i}">Remove this account</button></p>`}</section>
  </div></div>`;
}
// The chosen salary plan in words and year by year, with its numbers open to change.
function salaryWords() {
  const sc = scenario(), bump = sc.bumpAfter !== '' && sc.bumpAfter != null && +sc.bump, years = [];
  for (let y = 0; y < 40; y++) { const w = C.wageAt(sc, y * 12 + 11); if (y && w === years.at(-1)[1]) break; years.push([2027 + y, w]); }
  const top = years.at(-1), grows = years.length > 1;
  return `<p>Starts at ${f0(sc.start)} in January 2027${bump ? `, then ${f0(sc.bump)} after ${sc.bumpAfter} month${+sc.bumpAfter === 1 ? '' : 's'}${+sc.bump2 > 0 && sc.bump2After !== '' && sc.bump2After != null ? `, then ${f0(sc.bump2)} after ${sc.bump2After} more` : ''}` : ''}. ${grows ? `Goes up ${+sc.growth}% every January and stays at ${f0(top[1])} from ${top[0]}.` : 'No yearly raise.'}</p>
    ${grows ? `<details><summary>Salary each year</summary><table>${years.map(([y, w]) => `<tr><td>${y}</td><td>${f0(w)}</td></tr>`).join('')}</table></details>` : ''}
`;
}
const planFields = () => { const p = `scenarios.${S.scenarios.indexOf(scenario())}`; return `<details data-keep="plan"><summary>Change this salary plan</summary><div class="two" style="margin-top:10px">${field('Salary from January 2027 (RM)', p + '.start')}${field('Raise % a year', p + '.growth')}${field('Stop raises at (RM)', p + '.cap')}${field('Raised to (RM, optional)', p + '.bump')}${field('After how many months', p + '.bumpAfter')}${field('Raised again to (RM, optional)', p + '.bump2')}${field('After how many more months', p + '.bump2After')}</div>${nameLine(S.scenarios.indexOf(scenario()))}</details>`; };
const nameLine = i => `<p class="muted">Plan name: <b data-planname="${i}">${esc(S.scenarios[i].name)}</b></p>`;
const pickPlan = () => `<label>Salary plan${sel('sel', S.scenarios.map((s, k) => [k, esc(s.name)]))}</label>`;

// ---------- Save buttons ----------
// Figures inside <form data-save> change nothing until Save is pressed. A draft survives a redraw, and leaving it asks first.
let lastSaved = {};
const saveBar = id => `<div class="savebar"><button class="btn main" disabled>Save changes</button><span role="status">${lastSaved.id === id ? `<b class="good">Saved ${esc(when(lastSaved.at))}</b>` : ''}</span></div>`;
const draft = () => document.querySelector('#app form.dirty');
function markDraft(f) { f.classList.add('dirty'); f.querySelector('.savebar button').disabled = false; f.querySelector('.savebar span').textContent = 'Not saved yet'; preview(f); liveExpenses(f);
  f.querySelectorAll('[data-planname]').forEach(el => { const i = el.dataset.planname, x = { ...S.scenarios[i] }; for (const e of f.elements) { const m = /^scenarios\.(\d+)\.(\w+)$/.exec(e.dataset.p || ''); if (m && m[1] === i) x[m[2]] = e.value; } el.textContent = planName(x); }); }
function saveForm(f) {
  const vals = [...f.elements].filter(e => e.dataset.p).map(e => [e.dataset.p, e.type === 'number' ? (e.value === '' ? '' : +e.value) : e.value]);
  const emptied = p => f.dataset.save === 'plans' && vals.some(([q, v]) => /\.start$/.test(q) && v > 0) && vals.find(([q]) => q === p.replace(/\.\w+$/, '.start'))?.[1] === '';      // clearing a starting salary in the table removes that plan
  const bad = vals.find(([p, v]) => !emptied(p) && (/\.(start|cmpA|cmpB)$/.test(p) && !/^accounts/.test(p) && !(v > 0 && v < 1e6)) || (/\.(growth|rate|divRate)$/.test(p) && !(v >= -50 && v <= 100)) || (/\.(investPct|savePct)$/.test(p) && !(v >= 0 && v <= 100)) || (/(\.plan|\.target|\.bufferMonths|^budget\.expenses\.\d+\.v)$/.test(p) && v !== '' && !(v >= 0 && v < 1e9)) || (/\.(monthly|bump|cap|flexWd|bonusMonths|bumpAfter|bump2|bump2After)$/.test(p) && v !== '' && !(v >= 0 && v < 1e9)));
  const now = Object.fromEntries(vals), half = vals.find(([p, v]) => { const m = /^(scenarios\.\d+)\.(bump2?)(After)?$/.exec(p); return m && v === '' && now[`${m[1]}.${m[2]}${m[3] ? '' : 'After'}`] !== ''; });
  if (bad || half) { const el = [...f.elements].find(e => e.dataset.p === (bad || half)[0]); el.closest('details')?.setAttribute('open', ''); f.querySelector('.savebar span').innerHTML = `<b class="bad">${bad ? 'Check' : 'Also fill in'} "${esc(el.getAttribute('aria-label') || el.closest('label').firstChild.textContent.trim())}"</b>`; el.focus(); return false; }
  for (const [p, v] of vals) set(S, p, v);
  dropEmptyPlans(S); nameScenarios(S); if (f.dataset.save === 'budget') applyBudget();
  f.classList.remove('dirty'); lastSaved = { id: f.dataset.save, at: new Date().toISOString() }; save(); cloud.run(); return true;
}
// Before anything that would drop a draft. false = stay here.
function settle() { const f = draft(); if (!f) return true; if (!confirm('You have changes that are not saved. Save them now? Cancel discards them.')) { f.classList.remove('dirty'); return true; } return saveForm(f); }

// ---------- 2027 salary forecast ----------
const flat = g => ({ start: +g, growth: 0, bump: '', bumpAfter: '', bump2: '', bump2After: '', cap: '' });
function payForecast() {
  const sc = scenario(), p = `scenarios.${S.scenarios.indexOf(sc)}`, y = year2027(sc), A = +S.settings.cmpA, B = +S.settings.cmpB, a = year2027(flat(A)), b = year2027(flat(B));
  const row = (l, f, cls = '') => `<tr class="${cls}"><td>${l}</td><td>${n2(f(a))}</td><td>${n2(f(b))}</td><td>${n2(f(b) - f(a))}</td></tr>`, m0 = k => x => x.months[0][k];
  return `<header class="top"><div><p class="lbl">Forecast take-home a month, 2027</p><p class="fig">${fmt(y.net / 12)}</p><p class="muted">from ${fmt(y.gross / 12)} a month before deductions${sc.bump && sc.bumpAfter !== '' || +S.settings.bonusMonths ? ', averaged over the year' : ''}</p></div>
    <div class="then"><p class="lbl">Take-home for 2027</p><p class="fig2">${fmt(y.net)}</p><p class="muted">${fmt(y.gross)} earned, ${fmt(y.pcb)} tax, ${fmt(y.ee + y.er)} into EPF</p></div></header>
  <div class="cols pay"><div><section><h2>Your 2027 salary</h2>${pickPlan()}
      <form data-save="salary" novalidate><p class="acts">${[[A, '', ''], [B, '', ''], [A, B, 3]].map(([s, u, n]) => `<button type="button" class="btn" data-fill="${s}|${u}|${n}">${f0(s)}${u ? `, then ${f0(u)} after ${n} months` : ' all year'}</button>`).join(' ')}</p>
        <div class="two">${field('Salary from January (RM)', p + '.start')}${field('Bonus in December (months)', 'settings.bonusMonths')}${field('Raised to (RM, optional)', p + '.bump')}${field('After how many months', p + '.bumpAfter')}${field('Raised again to (RM, optional)', p + '.bump2')}${field('After how many more months', p + '.bump2After')}</div>
        <p class="cmp" data-preview></p>${saveBar('salary')}</form><p><button class="btn" data-act="addsc">Add a salary plan</button> <span class="muted">Starts as a copy of the plan above. Change it, then Save.</span></p>
      <p class="muted">Saving updates this salary plan everywhere: EPF, tax and car. Raises after 2027 are on the <a href="#/acc/epf">EPF page</a>.${+S.settings.bonusMonths ? ' Extra tax on the bonus is not deducted here; it shows in your Tax page bill.' : ''}</p></section></div>
    <div><section><h2>${f0(A)} or ${f0(B)}?</h2><table><tr><th>A month</th><th>${f0(A)}</th><th>${f0(B)}</th><th>Change</th></tr>${row('Your EPF', m0('eeEpf'))}${row('SOCSO', m0('socsoEe'))}${row('SKBBK', m0('skbbk'))}${row('EIS', m0('eisEe'))}${row('Income tax (PCB)', m0('pcb'))}${row('Take-home', m0('net'), 'tot')}
        <tr><th colspan="4" class="l">For the year</th></tr>${row('Take-home', x => x.net)}${row('Income tax', x => x.pcb)}${row('Into EPF, you and employer', x => x.ee + x.er)}</table>
      <form data-save="cmp" novalidate><div class="two" style="margin-top:14px">${field('Compare (RM)', 'settings.cmpA')}${field('With (RM)', 'settings.cmpB')}</div>${saveBar('cmp')}</form>
      <p class="muted">${S.settings.b27 ? 'Tax uses the announced Budget 2027 changes, which are not law yet, so HR may deduct a little more at first.' : 'Tax uses the 2026 rules.'} <a href="#/tax">Change this on the Tax page</a>.</p></section></div></div>
  <section><h2>Month by month</h2><div class="scrollx"><table><tr><th>Month</th><th>Salary</th><th>Your EPF</th><th>SOCSO, SKBBK, EIS</th><th>Tax</th><th>Take-home</th><th>Employer EPF</th></tr>${y.months.map((m, i) => `<tr><td class="nw">${MON[i]} 2027</td><td>${n2(m.gross)}</td><td>${n2(m.eeEpf)}</td><td>${n2(m.socsoEe + m.skbbk + m.eisEe)}</td><td>${n2(m.pcb)}</td><td><b>${n2(m.net)}</b></td><td>${n2(m.erEpf)}</td></tr>`).join('')}
    <tr class="tot"><td>2027</td><td>${n2(y.gross)}</td><td>${n2(y.ee)}</td><td>${n2(y.so + y.sk + y.ei)}</td><td>${n2(y.pcb)}</td><td>${n2(y.net)}</td><td>${n2(y.er)}</td></tr></table></div></section>`;
}
// What the typed salary would mean, before it is saved.
function preview(f) {
  const out = f.querySelector('[data-preview]'); if (!out) return; const v = k => [...f.elements].find(e => e.dataset.p?.endsWith('.' + k))?.value ?? '';
  if (!(+v('start') > 0)) { out.textContent = ''; return; }
  const keep = S.settings.bonusMonths; S.settings.bonusMonths = +v('bonusMonths') || 0; const y = year2027({ ...scenario(), start: +v('start'), bump: v('bump') === '' ? '' : +v('bump'), bumpAfter: v('bumpAfter') === '' || v('bump') === '' ? '' : +v('bumpAfter'), bump2: v('bump2') === '' ? '' : +v('bump2'), bump2After: v('bump2After') === '' || v('bump2') === '' ? '' : +v('bump2After') }); S.settings.bonusMonths = keep;
  out.textContent = `Take-home would be ${fmt(y.net / 12)} a month, ${fmt(y.net)} for 2027.`;
}
function epfMonths(led) {
  if (!led.length) return '<section><h2>Month by month</h2><p class="muted">Attach your KWSP member statement (Penyata Ahli) and every contribution and withdrawal is listed here.</p></section>';
  const next = S.payslips.find(r => r.m === addMonth(led[0].rec.thru, 1));
  const table = y => { const ins = y.items.filter(x => x.kind === 'in'), tot = k => sum(y.items, k), cell = v => v ? n2(v) : '';
    return `<div class="scrollx"><table class="led"><tr><th>Paid in</th><th class="l">For</th><th class="wide-only">Employer</th><th class="wide-only">You</th><th>Change</th><th class="wide-only">Persaraan 75%</th><th class="wide-only">Sejahtera 15%</th><th class="wide-only">Fleksibel 10%</th><th>Balance</th></tr>
      ${[...y.items].reverse().map(x => { const r = x.kind === 'in' && S.payslips.find(q => q.m === x.m), ok = r && epfMatch(S, r).state === 'ok';
        return `<tr><td class="nw">${niceDate(x.d).slice(0, -5)}<span class="wide-only"> ${x.d.slice(0, 4)}</span></td><td class="l">${x.kind === 'in' ? `${mLabel(x.m)} wage<small class="${ok ? 'good' : r ? 'bad' : ''}">${ok ? 'Matches payslip' : r ? `Payslip says ${n2(+r.erEpf + +r.eeEpf)}` : 'No payslip attached'}</small><small class="phone-only">You ${n2(x.ee)}, employer ${n2(x.er)}</small>` : x.kind === 'out' ? 'Withdrawal' : 'Dividend or adjustment'}</td>
          <td class="wide-only">${cell(x.er)}</td><td class="wide-only">${cell(x.ee)}</td><td><b class="${x.net < 0 ? 'bad' : ''}">${x.net > 0 ? '+' : ''}${n2(x.net)}</b></td><td class="wide-only">${cell(x.p)}</td><td class="wide-only">${cell(x.s)}</td><td class="wide-only">${cell(x.f)}</td><td><b>${n2(x.bal)}</b></td></tr>`; }).join('')}
      ${y.open ? `<tr><td class="nw">1 Jan ${y.year}</td><td class="l">Opening balance</td>${'<td class="wide-only"></td>'.repeat(5)}<td></td><td><b>${n2(y.open)}</b></td></tr>` : ''}
      <tr class="tot"><td>${y.year}</td><td class="l">${ins.length} contributions</td><td class="wide-only">${n2(sum(ins, 'er'))}</td><td class="wide-only">${n2(sum(ins, 'ee'))}</td><td>${n2(tot('net'))}</td><td class="wide-only">${n2(tot('p'))}</td><td class="wide-only">${n2(tot('s'))}</td><td class="wide-only">${n2(tot('f'))}</td><td>${n2(y.rec.v)}</td></tr></table></div>`; };
  return `<section><h2>Month by month</h2>${next ? `<p class="muted">Next: ${fmt(+next.erEpf + +next.eeEpf)} for ${mLabel(next.m)}${next.est ? ' (estimate)' : ''}, due by ${niceDate(addMonth(next.m, 1) + '-15')}.</p>` : ''}${table(led[0])}
    ${led.slice(1).map(y => `<details><summary>${y.year}: ${n2(y.rec.v)} at year end</summary>${table(y)}</details>`).join('')}</section>`;
}
function epfCheck() {
  const rec = C.latestBalance(epfAcc(), today()); if (!rec) return '';
  const { rows, contrib, wd } = epfCredited(S, rec), want = r2(contrib - wd), diff = r2(rec.v - want), ok = Math.abs(diff) < 1;
  const wrong = (rec.paid || []).map(x => [x, S.payslips.find(r => r.m === x.m)]).filter(([, r]) => !r || epfMatch(S, r).state !== 'ok'), both = (rec.paid || []).map(x => [x, S.payslips.find(r => r.m === x.m)]), tick = (a, b) => Math.abs(a - b) < .005 ? '<b class="good">Same</b>' : `<b class="bad">${n2(b - a)}</b>`;
  const side = [['Employer', sum(both, ([, r]) => r?.erEpf), sum(both, ([x]) => x.er)], ['You', sum(both, ([, r]) => r?.eeEpf), sum(both, ([x]) => x.ee)]]; side.push(['Total', r2(side[0][1] + side[1][1]), r2(side[0][2] + side[1][2])]);
  return `<section><h2>Does it match your payslips?</h2><p>${ok ? '<b class="good">Yes, ' + (Math.abs(diff) < .005 ? 'to the sen' : 'to the ringgit') + '.</b>' : `<b class="bad">${fmt(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than your payslips explain.</b> ${diff > 0 ? 'A yearly dividend, or savings from before your first payslip here, would do this.' : 'Check for a withdrawal not listed below, or a month your employer has not paid in.'}`}</p>${rec.paid ? `<p>${wrong.length ? `<b class="bad">${wrong.length} of ${rec.paid.length} contributions differ from your payslips:</b> ${wrong.map(([x, r]) => `${mLabel(x.m)} wage, EPF has ${n2(x.er + x.ee)}, payslip ${r ? n2(+r.erEpf + +r.eeEpf) : 'missing'}`).join('; ')}.` : `All ${rec.paid.length} contributions on the statement match your payslips, yours and your employer's.`}</p>` : ''}
    ${rec.paid ? `<table><tr><th>${rec.paid.length} contributions</th><th>Payslips</th><th>KWSP</th><th></th></tr>${side.map(([l, a, b]) => `<tr class="${l === 'Total' ? 'tot' : ''}"><td>${l}</td><td>${n2(a)}</td><td>${n2(b)}</td><td>${tick(a, b)}</td></tr>`).join('')}</table><h3>Does it lead to the balance?</h3>` : ''}
    <table><tr><td>Contributions from ${rows.length} payslips, paid in by ${niceDate(rec.d)}</td><td>${fmt(contrib)}</td></tr><tr><td>Withdrawals</td><td>${fmt(-wd)}</td></tr><tr class="tot"><td>Expected</td><td>${fmt(want)}</td></tr><tr><td>Statement balance</td><td>${fmt(rec.v)}</td></tr></table>
    <details><summary>Withdrawals (${S.withdrawals.length})</summary><table>${S.withdrawals.map((w, i) => `<tr><td><input type="date" data-p="withdrawals.${i}.d" value="${esc(w.d)}" aria-label="Withdrawal date"></td><td>${inp(`withdrawals.${i}.a`, { attr: 'aria-label="Withdrawal amount"' })}</td><td><button class="x" data-act="delwd" data-i="${i}" aria-label="Delete withdrawal">✕</button></td></tr>`).join('')}</table><p><button class="btn" data-act="addwd">Add a withdrawal</button></p></details></section>`;
}
const pageAccounts = () => `<h1>Accounts</h1><ul class="list">${S.accounts.map(a => { const b = C.latestBalance(a, today()); return `<li><a href="#/acc/${esc(a.id)}"><i class="dot" style="background:${colorOf(a)}"></i><span>${esc(a.name)}<small>${b ? niceDate(b.d) : 'No balance yet'}</small></span><b>${fmt(b?.v || 0)}</b></a></li>`; }).join('')}</ul><p><button class="btn" data-act="addacc">Add an account</button></p>`;

// ---------- pay ----------
const SLIP_KEYS = { basic: 'Basic', claims: 'Claims', other: 'Bonus or allowance', eeEpf: 'EPF', eeSocso: 'SOCSO', eeEis: 'EIS', skbbk: 'SKBBK (LINDUNG 24)', pcb: 'Income tax (PCB)', otherDed: 'Other deduction', erEpf: 'EPF', erSocso: 'SOCSO', erEis: 'EIS', hrdf: 'HRDF' };
function slipEpf(r) {
  const e = epfMatch(S, r), tot = fmt(+r.erEpf + +r.eeEpf);
  return `<p class="note ${['diff', 'missing'].includes(e.state) ? 'warn' : ''}"><b>EPF check.</b> ${{ ok: `${tot} reached KWSP on ${e.d ? niceDate(e.d) : ''}. Employer ${n2(e.er)} and you ${n2(e.ee)}, the same as this payslip.`,
    diff: `This payslip says employer ${n2(r.erEpf)} and you ${n2(r.eeEpf)}, but KWSP received ${n2(e.er)} and ${n2(e.ee)} on ${e.d ? niceDate(e.d) : ''}. Ask HR.`, missing: `${tot} was due by ${niceDate(e.due)} but is not on your latest KWSP statement. Ask HR.`,
    due: `${tot} is due by ${niceDate(e.due)}. Attach your next KWSP statement to confirm it.`, none: 'Attach your KWSP statement to check that this contribution arrived.' }[e.state]}</p>`;
}
const pagePay = () => `<p><a href="#/income">← Income</a></p><h1>${esc(S.settings.jobTitle || 'Full-time job')}</h1><div class="seg" role="group" aria-label="Pay">${[['2027', '2027 forecast'], ['slips', 'Payslips']].map(([k, t]) => `<button data-set="payView" data-v="${k}" aria-pressed="${S.payView === k}">${t}</button>`).join('')}</div>` + (S.payView === '2027' ? payForecast() : pagePayslips());
const grossOf = r => +r.basic + +(r.other || 0) + +r.claims;
// The year from gross to take-home. Estimated months stay in their own column until a payslip confirms them.
function yearSummary(rows) {
  const ok = rows.filter(r => !r.est), est = rows.filter(r => r.est), both = ok.length && est.length;
  const line = (l, f, cls = '', sign = 1) => sum(rows, f) || cls ? `<tr class="${cls}"><td>${l}</td>${both ? `<td>${n2(sign * sum(ok, f))}</td><td>${n2(sign * sum(est, f))}</td>` : ''}<td>${n2(sign * sum(rows, f))}</td></tr>` : '';
  return `<section><h2>${S.slYear}, from gross to take-home</h2><div class="scrollx"><table class="yr"><tr><th>${rows.length} months</th>${both ? `<th>Confirmed (${ok.length})</th><th>Estimate (${est.length})</th>` : ''}<th>${both ? 'Total' : est.length ? 'Estimate' : 'Confirmed'}</th></tr>
    ${line('Salary', 'basic')}${line('Bonus or allowance', 'other')}${line('Claims paid back to you', 'claims')}${line('Gross income', grossOf, 'tot')}
    ${line('Your EPF', 'eeEpf', '', -1)}${line('Income tax (PCB)', 'pcb', '', -1)}${line('SOCSO, EIS, SKBBK', r => +r.eeSocso + +r.eeEis + +r.skbbk, '', -1)}${line('Other deductions', r => +(r.otherDed || 0), '', -1)}${line('Take-home', slipNet, 'tot')}</table></div>
    ${sum(rows, 'claims') ? `<p class="muted">Claims are your own spending paid back, so your taxable income is ${fmt(sum(rows, r => +r.basic + +(r.other || 0)))}.</p>` : ''}</section>`;
}
function pagePayslips() {
  const years = [...new Set(S.payslips.map(r => r.m.slice(0, 4)))].sort(), all = [...S.payslips].sort((a, b) => b.m.localeCompare(a.m));
  if (!years.includes(S.slYear)) S.slYear = years.at(-1) || today().slice(0, 4);
  const rows = all.filter(r => r.m.startsWith(S.slYear)), r = rows.find(x => x.m === S.month) || rows.find(x => !x.est) || rows[0];
  if (!r) return `<h1>Pay</h1><p class="muted">Attach your first payslip to start.</p><p><button class="btn main" data-act="attach">Attach payslips</button></p>`;
  const i = S.payslips.indexOf(r), earn = +r.basic + +r.claims + +(r.other || 0), net = slipNet(r), line = k => `<tr><td>${SLIP_KEYS[k]}</td><td>${r.est ? inp(`payslips.${i}.${k}`, { attr: `aria-label="${SLIP_KEYS[k]}"` }) : n2(r[k])}</td></tr>`;
  const parts = [['Take-home', net, '#0b5d46'], ['Your EPF', +r.eeEpf, '#257de0'], ['Income tax', +r.pcb, '#f47230'], ['SOCSO, EIS, SKBBK' + (+r.otherDed ? ', other' : ''), +r.eeSocso + +r.eeEis + +r.skbbk + +(r.otherDed || 0), '#8a8f8c']].filter(p => p[1] > 0);
  const last = [...rows].reverse().filter(x => x.ytd).at(-1), got = last ? sum(rows.filter(x => x.m <= last.m), x => +x.basic + +x.claims + +(x.other || 0)) : 0, gap = last ? r2(got - last.ytd.gross) : 0;
  return `
  <header class="top"><div><p class="lbl">Take-home, ${mLabel(r.m)}${r.est ? ' <span class="tag">Estimate</span>' : ''}</p><p class="fig">${fmt(net)}</p><p class="muted">from ${fmt(earn)} earned</p></div>
    <div class="then"><div class="pair"><div><p class="lbl">Gross income in ${S.slYear}</p><p class="fig2">${fmt(sum(rows, grossOf))}</p></div><div><p class="lbl">Take-home in ${S.slYear}</p><p class="fig2">${fmt(sum(rows, slipNet))}</p></div></div><p class="muted">${rows.length} months${rows.some(x => x.est) ? ` (${rows.filter(x => x.est).length} estimated)` : ''}, ${fmt(sum(rows, 'pcb'))} tax, ${fmt(sum(rows, x => +x.eeEpf + +x.erEpf))} into EPF</p></div></header>
  <div class="split" role="img" aria-label="${parts.map(p => `${p[0]} ${fmt(p[1])}`).join(', ')}">${parts.map(p => `<i style="flex:${p[1]};background:${p[2]}"></i>`).join('')}</div>
  <div class="legend">${parts.map(p => `<span><i class="sq" style="background:${p[2]}"></i>${p[0]} <b>${fmt(p[1])}</b> ${(100 * p[1] / earn).toFixed(0)}%</span>`).join('')}</div>
  ${yearSummary(rows)}
  <div class="cols pay"><div><section><h2>Months ${years.length > 1 ? sel('slYear', years.map(y => [y, y])) : S.slYear}</h2>
      <ul class="list months">${rows.map(x => `<li><button data-set="month" data-v="${x.m}" aria-pressed="${x === r}"><span>${mLabel(x.m)}<small>${x.est ? '<span class="warn">Estimate, no payslip yet</span>' : 'Confirmed by payslip'}${x.est ? '' : { ok: ' · <span class="good">EPF matches</span>', diff: ' · <span class="bad">EPF differs</span>', missing: ' · <span class="bad">EPF not received</span>', due: ' · EPF due', none: '' }[epfMatch(S, x).state]}</small></span><b>${n2(slipNet(x))}</b></button></li>`).join('')}</ul>
      <p><button class="btn main" data-act="attach">Attach payslips</button> <button class="btn" data-act="addslip">Add an estimated month</button></p>
      ${last ? `<p class="${Math.abs(gap) < .01 ? 'good' : 'bad'}">${Math.abs(gap) < .01 ? `Complete: matches the ${fmt(last.ytd.gross)} year-to-date on your ${mLabel(last.m)} payslip.` : `${fmt(Math.abs(gap))} ${gap < 0 ? 'missing' : 'too much'} against the year-to-date on your ${mLabel(last.m)} payslip. Check for a missing month.`}</p>` : '<p class="muted">Attach a payslip to check these months against its year-to-date total.</p>'}
      ${(m => m.length ? `<p class="${m.every(s => s === 'ok' || s === 'due') ? 'good' : 'bad'}">EPF: ${m.filter(s => s === 'ok').length} of ${m.length} months match your KWSP statement${m.includes('due') ? `, ${m.filter(s => s === 'due').length} not due yet` : ''}. <a href="#/acc/epf">See the check</a></p>` : '')(rows.filter(x => !x.est).map(x => epfMatch(S, x).state).filter(s => s !== 'none'))}</section></div>
    <div><section><h2>${mLabel(r.m)} ${r.est ? '<span class="tag">Estimate</span>' : '<span class="tag ok">Confirmed</span>'}</h2>
      ${r.est ? `<div class="note warn"><b>Not confirmed yet.</b> Attach the ${mLabel(r.m)} payslip and the app reads the real figures, checks that they add up, and confirms the month.<p><button class="btn main" data-act="attach">Attach ${mLabel(r.m)} payslip</button></p></div><form data-save="est" novalidate>` : ''}<table class="slip ${r.est ? '' : 'fixed'}"><tr><th colspan="2">Earned</th></tr>${['basic', 'claims', 'other'].map(line).join('')}<tr><th colspan="2">Taken off</th></tr>${['eeEpf', 'eeSocso', 'eeEis', 'skbbk', 'pcb', 'otherDed'].map(line).join('')}
      <tr class="tot"><td>Take-home</td><td>${n2(net)}</td></tr><tr><th colspan="2">Paid by your employer on top</th></tr>${['erEpf', 'erSocso', 'erEis', 'hrdf'].map(line).join('')}</table>${r.est ? saveBar('est') + '</form>' : ''}
      ${r.est ? '' : slipEpf(r)}
      <p>${r.fileId ? `<button class="link" data-act="openfile" data-id="${esc(r.fileId)}">Open ${esc(r.src)}</button> · ` : ''}${r.est ? '' : 'Figures are locked to this payslip. To correct them, attach the right one. · '}<button class="link bad" data-act="delslip" data-i="${i}">Delete month</button></p></section></div></div>`;
}

// ---------- tax and tools ----------
function pageTax() {
  const y = S.taxYear, pick = `<h1>Tax</h1><div class="seg" role="group" aria-label="Tax year">${['2027', '2026'].map(k => `<button data-set="taxYear" data-v="${k}" aria-pressed="${y === k}">${k}${k === '2027' ? ' plan' : ''}</button>`).join('')}</div>`;
  if (y === '2027') return pick + tab2027();
  const r = S.payslips.filter(x => x.m.startsWith('2026')), base = { gross: sum(r, 'basic') + sum(r, 'other'), ee: sum(r, 'eeEpf'), so: sum(r, 'eeSocso'), ei: sum(r, 'eeEis'), pcb: sum(r, 'pcb'), sk: sum(r, 'skbbk') }, est = r.filter(x => x.est).length;
  return pick + `<div class="card"><h2>Your 2026 tax</h2><p class="muted">From your ${r.length} payslips${est ? `, ${est} of them an estimate` : ''}. Fill in the reliefs you can prove and the bill updates. An estimate: LHDN or your tax agent has the final word.</p>${taxPanel('2026', base)}</div>`;
}
const TOOLS = [['epf', 'EPF to 55', 'Every salary plan side by side, year by year'], ['calc', 'Salary calculator', 'Any gross pay to take-home, with tax'], ['whatif', 'Invest and save what-if', 'Try amounts without touching your accounts'], ['car', 'Car I can afford', 'Loan length, down payment and instalment']];
const pageTools = () => `<h1>Tools</h1><ul class="list">${TOOLS.map(([k, t, d]) => `<li><a href="#/${k}"><span>${t}<small>${d}</small></span></a></li>`).join('')}<li><a href="#/settings"><span>Settings and backup<small>Your details, back up, restore</small></span></a></li></ul>`;
const when = t => t ? new Date(t).toLocaleString('en-MY', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
let cloudVersions = null;
function pageSettings() {
  const c = cloud.state, h = kept.list();
  return `<h1>Settings and backup</h1><section><h2>About you</h2><div class="grid">${field('Your name', 'settings.name', { text: true, attr: 'autocomplete="given-name"' })}${field('Job title', 'settings.jobTitle', { text: true })}<label>Date of birth<input type="date" data-p="settings.dob" value="${esc(S.settings.dob)}"></label>${field('Inflation % (for today\'s money)', 'settings.inflation')}</div></section>
  <section><h2>Saving</h2>${!c.configured ? '<p>Saved in this browser only. Sign-in is not set up yet.</p>' : c.in ? `<p>Signed in. Your figures and statements are saved to your private GitHub repository <b>${esc(c.home)}</b>. ${esc(syncText())}.</p>${c.note ? `<p class="bad">${esc(c.note)}</p>` : ''}<p><button class="btn main" data-act="sync">Sync now</button> <button class="btn" data-act="signout">Sign out</button></p>` : `<p>Sign in to save your figures and statements to your private GitHub repository, and see the same data on your other devices.</p>${c.note ? `<p class="bad">${esc(c.note)}</p>` : ''}<p><button class="btn main" data-act="signin">Sign in</button></p>`}</section>
  <section><h2>Earlier versions</h2><p class="muted">Go back if something went wrong. Your current figures are kept as a version first.</p>
    ${h.length ? `<ul class="list">${h.map((v, i) => `<li><button data-act="goback" data-i="${i}"><span>${esc(when(v.at))}<small>${esc(v.why)}, on this device</small></span>Restore</button></li>`).join('')}</ul>` : '<p class="muted">None on this device yet. One is kept each day you make a change.</p>'}
    ${c.in ? cloudVersions ? `<h3>On GitHub, one per day</h3><ul class="list">${cloudVersions.map(v => `<li><button data-act="gobackcloud" data-id="${esc(v.id)}" data-day="${esc(v.day)}"><span>${niceDate(v.day)}<small>Last saved ${esc(when(v.at))}</small></span>Restore</button></li>`).join('')}</ul>` : '<p><button class="btn" data-act="cloudversions">Show versions on GitHub</button></p>' : ''}</section>
  <section><h2>Backup file</h2><p class="muted">A copy of all your figures that you keep yourself. Attached statements are not inside it.</p><p><button class="btn main" data-act="export">Back up</button> <button class="btn" data-act="import">Restore a backup</button></p></section>
  <section><h2>Start over</h2><p><button class="link bad" data-act="reset">Reset all figures</button></p></section>`;
}
function syncText() {
  const c = cloud.state; if (!c.configured) return 'Saved on this device'; if (!c.in) return c.status === 'signin' ? 'Sign in again to sync' : 'Not signed in';
  return c.status === 'saving' ? 'Saving…' : c.status === 'offline' ? 'Offline, will sync later' : c.status === 'error' ? 'Not synced' : c.pending ? 'Saving soon' : `Saved ${when(c.at)}`;
}
function showStatusText() { document.querySelectorAll('.sync').forEach(b => { const c = cloud.state; b.textContent = syncText(); b.classList.toggle('warn', c.configured && (!c.in || ['error', 'signin', 'offline'].includes(c.status))); }); }
const showStatus = () => { if (view() === 'settings' && !typing()) render(); else showStatusText(); };
const KEY_PAGE = `https://github.com/settings/personal-access-tokens/new?name=Money+app&description=${encodeURIComponent('Lets the Money app save to ' + CLOUD.repo)}&target_name=${CLOUD.owner}&expires_in=366&contents=write`;
function signInSheet(msg = '') {
  const d = document.getElementById('login');
  d.innerHTML = `<form data-login><div class="sh"><h2 id="login-t">Sign in</h2><button type="button" class="x" data-act="closelogin" aria-label="Close">✕</button></div>
    <label>GitHub username<input name="user" autocomplete="username" readonly value="${esc(CLOUD.owner)}"></label><label>Access key<input type="password" name="password" autocomplete="current-password" required placeholder="github_pat_…"></label>
    <p class="cmp" role="alert">${esc(msg)}</p><div class="sf"><button class="btn main">Sign in</button></div>
    <p class="muted">No key yet? <a href="${esc(KEY_PAGE)}" target="_blank" rel="noopener">Make one on GitHub</a>. Under Repository access choose <b>Only select repositories</b>, then <b>${esc(CLOUD.repo)}</b>. Save the key in your phone or browser's password manager, so your other devices can fill it in.</p></form>`;
  if (!d.open) d.showModal();
}

// ---------- statement files (kept in this browser) ----------
const filesDb = () => new Promise((ok, no) => { const r = indexedDB.open('money-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
// Kept as plain bytes: Safari refuses to store File objects in some modes.
async function putFile(id, file) { const row = { name: file.name, type: file.type, bytes: await file.arrayBuffer() }, db = await filesDb(); await new Promise((ok, no) => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').put(row, id); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); }); }
const getFile = id => filesDb().then(db => new Promise(ok => { const r = db.transaction('files').objectStore('files').get(id); r.onsuccess = () => ok(storedFile(r.result)); r.onerror = () => ok(); })).catch(() => {});
async function keepFile(file) { const id = 'f' + Date.now() + Math.random().toString(36).slice(2, 7); try { await putFile(id, file); return id; } catch { return undefined; } }   // the figures still save without the file
async function openFile(id) {
  const w = open('', '_blank'), f = await getFile(id) || await cloud.file(id).catch(() => {});
  if (f && w) w.location = URL.createObjectURL(f); else { w?.close(); alert('That file is not on this device or on GitHub. The figures are still saved.'); }
}

// ---------- attach ----------
let Q = null;   // { items, i, saved }
const dlg = () => document.getElementById('sheet');
function pickFiles(acc) { const f = Object.assign(document.createElement('input'), { type: 'file', accept: '.pdf,application/pdf,.csv,text/csv,.txt,image/*', multiple: true, hidden: true }); f.onchange = () => { take([...f.files], acc); f.remove(); }; document.body.append(f); f.click(); }   // in the page, or iPhones lose the chosen file
async function readAny(f) {
  if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') return readPdf(f);
  if (f.type.startsWith('image/')) return { kind: 'image', cells: [], text: '' };
  if (/\.(csv|txt)$/i.test(f.name) || f.type.startsWith('text/')) return readTable(await f.text());
  throw new Error('This type of file cannot be read. Use a PDF, CSV or picture. For Excel, save it as CSV first.');
}
async function take(files, acc) {
  if (!files.length) return;
  Q = { items: [], i: 0, saved: [] }; dlg().innerHTML = '<p class="wait" role="status">Reading…</p>'; if (!dlg().open) dlg().showModal();
  const slips = [], docs = [];
  for (const f of files) {
    try {
      const d = await readAny(f);
      if (/Earnings\/Reimbursements|pay\s?slip|slip gaji/i.test(d.text)) slips.push({ file: f, ...parsePayslip(d.text) });
      else docs.push(prepare({ ...d, file: f }, acc));
    } catch (e) { docs.push({ kind: 'bad', file: f, error: /password/i.test(e.name + e.message) || /destroyed/i.test(e.message) ? 'This PDF is locked and was not opened.' : /Invalid PDF/i.test(e.message) ? 'This file is damaged or not really a PDF.' : e.message }); }
  }
  if (!Q) return;   // closed while reading
  if (slips.length) Q.items.push({ kind: 'slips', list: slips });
  Q.items.push(...docs); showItem();
}
function prepare(d, acc) {
  const t = d.text; d.found = findAmounts(d.cells); d.kwsp = parseKwsp(d.cells); d.date = d.kwsp?.d || findDate(t, today()) || (d.kind === 'image' ? today() : ''); d.cur = findCurrency(t); d.val = {}; d.pick = {};
  d.epfDoc = looksEpf(t, d.kwsp); d.acc = chooseAccount(t + ' ' + d.file.name, S.accounts, acc, d.epfDoc);
  return fillFrom(d);
}
// Uses the figures picked last time for this account; otherwise only a clearly named total.
function fillFrom(d) {
  const a = S.accounts.find(x => x.id === d.acc), set = (k, hit) => { if (hit) { d.val[k] = hit.v; d.pick[k] = hit.key; } }, L = a?.learn || {};
  d.val = {}; d.pick = {}; d.again = false; d.fx = a?.fx || '';
  if (a?.type === 'epf' && d.kwsp) { for (const [k, re] of [['p', /persaraan/i], ['s', /sejahtera/i], ['f', /fleksibel/i]]) { d.val[k] = d.kwsp[k]; d.pick[k] = d.found.find(x => re.test(x.label) && x.v === d.kwsp[k])?.key; } }
  else if (a?.type === 'epf') { const by = re => d.found.find(x => re.test(x.label) && x.v > 0); set('p', d.found.find(x => x.key === L.p) || by(/persaraan|retirement/i)); set('s', d.found.find(x => x.key === L.s) || by(/sejahtera|well-?being/i)); set('f', d.found.find(x => x.key === L.f) || by(/fleksibel|flexible/i));
    if (['p', 's', 'f'].some(k => d.val[k] == null)) { for (const k of ['p', 's', 'f']) { delete d.val[k]; delete d.pick[k]; } } }
  const same = d.found.find(x => x.key === L.v), best = d.found[0]?.score >= 3 ? d.found[0] : null;
  if (same) d.again = true;
  if (d.val.p == null) set('v', same || best); else d.val.v = r2(d.val.p + d.val.s + d.val.f);
  return d;
}
const isEpf = d => S.accounts.find(a => a.id === d.acc)?.type === 'epf';
function showItem() {
  const it = Q.items[Q.i], n = Q.items.length; if (!it) return finish();
  const head = t => `<div class="sh"><h2 id="sheet-t">${t}</h2><span class="muted">${n > 1 ? `${Q.i + 1} of ${n}` : ''}</span><button class="x" data-act="closesheet" aria-label="Close">✕</button></div>`;
  if (it.kind === 'slips') {
    const ok = it.list.filter(x => !x.issues.length).length;
    dlg().innerHTML = head('Payslips') + `<div class="scrollx"><table><tr><th>Month</th><th>Earned</th><th>Take-home</th><th class="l">Check</th></tr>${it.list.map(x => {
      const old = S.payslips.find(r => r.m === x.row.m), diff = old ? Object.entries(SLIP_KEYS).filter(([k]) => Math.abs((+old[k] || 0) - x.row[k]) > .005).map(([k, l]) => `${l} ${n2(old[k])} → ${n2(x.row[k])}`) : [];
      return `<tr><td>${x.row.m ? mLabel(x.row.m) : 'Unknown'}<small>${esc(x.file.name)}</small></td><td>${n2(x.row.basic + x.row.claims + x.row.other)}</td><td><b>${n2(slipNet(x.row))}</b></td><td class="l wrap">${x.issues.length ? `<span class="bad">Will not be saved. ${esc(x.issues.join('; '))}</span>` : `<span class="good">Adds up.</span> ${!old ? 'New month.' : diff.length ? `${old.est ? 'Replaces your estimate' : 'Changes what you saved'}: ${esc(diff.join('; '))}` : old.est ? 'Confirms your estimate.' : 'Same as saved.'}${old?.est ? ' Saving marks this month confirmed.' : ''}${x.extra.length ? ` Also found: ${esc(x.extra.join(', '))}.` : ''}`}</td></tr>`; }).join('')}</table></div>
      <div class="sf">${ok ? `<button class="btn main" data-act="saveslips">Save ${ok} payslip${ok > 1 ? 's' : ''}</button>` : ''}<button class="btn" data-act="skip">${ok ? 'Skip' : 'Close'}</button></div>`;
    return;
  }
  if (it.kind === 'bad') { dlg().innerHTML = head('Could not read this file') + `<p><b>${esc(it.file.name)}</b></p><p>${esc(it.error)}</p><div class="sf"><button class="btn" data-act="skip">Continue</button></div>`; return; }
  const e = isEpf(it), fields = e ? [['v', 'Total'], ['p', 'Persaraan'], ['s', 'Sejahtera'], ['f', 'Fleksibel']] : [['v', 'Balance']]; it.focus ??= 'v';
  dlg().innerHTML = head(esc(it.file.name)) + `<div class="doc"><div class="paper" id="paper"></div>
    <form class="read" data-read><label>Account<select name="acc" required>${it.acc ? '' : '<option value="" selected>Choose an account</option>'}${S.accounts.map(a => `<option value="${esc(a.id)}" ${a.id === it.acc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="new" ${it.acc === 'new' ? 'selected' : ''}>New account…</option></select></label>
      ${it.acc === 'new' ? `<div class="two"><label>Name<input name="newname" value="${esc(it.newname || '')}" required></label><label>Type<select name="newtype">${TYPES.map(([k, t]) => `<option value="${k}" ${it.newtype === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>` : ''}
      <div class="two"><label>Balance date<input type="date" name="date" value="${esc(it.date)}" required></label><label>Currency<select name="cur">${['MYR', 'USD', 'SGD'].map(c => `<option ${c === it.cur ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
      ${it.cur !== 'MYR' ? `<label>1 ${it.cur} in RM${it.fx ? ' (last rate used, please check)' : ''}<input type="number" step="any" min="0" name="fx" value="${esc(it.fx)}" required placeholder="Today's rate"></label>` : ''}
      ${fields.map(([k, t]) => `<label>${t}<input type="number" step="0.01" name="${k}" value="${it.val[k] ?? ''}"></label>`).join('')}
      <p class="hint">${it.kwsp && e ? `KWSP member statement. Saving adds its ${it.kwsp.paid.length} contributions and ${it.kwsp.withdrawals.length} withdrawals to your EPF page, month by month.` : it.kind === 'image' ? 'Type the figures you see. Or on iPhone, open the picture in Photos, hold your finger on the text, Copy All, and paste it below.' : it.again ? 'Read the same way as last time.' : it.found.length ? (e ? 'Click a box, then the matching figure on the statement.' : 'Wrong figure? Click the right one on the statement. It is remembered for next time.') : 'No figures could be read. Type them in, or paste the text below.'}</p>
      ${it.kind !== 'table' && (it.kind === 'image' || !it.found.length) ? '<label>Pasted text<textarea name="paste" rows="3"></textarea></label>' : ''}
      <p class="cmp" role="status"></p><div class="sf"><button class="btn main">Save</button><button type="button" class="btn" data-act="skip">Skip</button></div></form></div>`;
  drawPaper(it); syncDoc(it);
}
// The statement itself, with every figure on it clickable.
function drawPaper(d) {
  const box = document.getElementById('paper'), btn = a => `<button type="button" class="amt" data-key="${esc(a.key)}" title="${esc(a.label)}">`;
  if (d.kind === 'image') { box.innerHTML = '<img alt="Your statement">'; box.firstChild.src = d.url ??= URL.createObjectURL(d.file); return; }
  if (d.kind === 'table') {
    const rows = {}; for (const c of d.cells) (rows[c.y] ??= []).push(c);
    box.innerHTML = `<table>${Object.values(rows).slice(0, 500).map(r => `<tr>${r.map(c => { const a = d.found.find(x => x.cell === c); return `<td class="l">${a ? btn(a) + esc(c.s) + '</button>' : esc(c.s)}</td>`; }).join('')}</tr>`).join('')}</table>`; return;
  }
  box.innerHTML = d.pages.map((p, i) => `<div class="pg" data-pg="${i}" style="aspect-ratio:${p.w}/${p.h}"><canvas></canvas>${d.found.filter(a => a.cell.page === i).map(a => `${btn(a).replace('<button', `<button aria-label="${esc((a.label || 'Figure') + ' ' + n2(a.v))}" style="left:${100 * (a.cell.x - 3) / p.w}%;top:${100 * (a.cell.y - 2) / p.h}%;width:${100 * (a.cell.w + 6) / p.w}%;height:${100 * (a.cell.h + 6) / p.h}%"`)}</button>`).join('')}</div>`).join('');
  const io = new IntersectionObserver(es => es.forEach(async x => {
    if (!x.isIntersecting) return; io.unobserve(x.target);
    const p = d.pages[+x.target.dataset.pg], c = x.target.querySelector('canvas'), vp = p.page.getViewport({ scale: x.target.clientWidth / p.w * Math.min(2, devicePixelRatio || 1) });
    c.width = vp.width; c.height = vp.height; await p.page.render({ canvas: c, viewport: vp, intent: 'print' }).promise.catch(e => { console.error(e); x.target.classList.add('nopage'); });   // 'print' draws in one go, even when the browser pauses animation
  }), { root: box, rootMargin: '200px' });
  box.querySelectorAll('.pg').forEach(x => io.observe(x));
}
// Keeps the boxes, the highlighted figures and the comparison line in step without redrawing the page.
function syncDoc(d) {
  const f = dlg().querySelector('form'); if (!f) return;
  for (const k of ['v', 'p', 's', 'f']) { const el = f.elements[k]; if (!el) continue; if (document.activeElement !== el || d.clicked) el.value = d.val[k] ?? ''; el.closest('label').classList.toggle('aim', d.focus === k); }
  dlg().querySelectorAll('.amt').forEach(b => b.classList.toggle('on', Object.values(d.pick).includes(b.dataset.key)));
  const a = S.accounts.find(x => x.id === d.acc), b = a && C.latestBalance(a, d.date || today()), rm = d.cur === 'MYR' ? d.val.v : d.val.v * d.fx, split = isEpf(d) && ['p', 's', 'f'].every(k => d.val[k] != null), bad = split && Math.abs(r2(d.val.p + d.val.s + d.val.f) - d.val.v) > .005;
  f.querySelector('.cmp').textContent = bad ? `The three accounts add to ${fmt(d.val.p + d.val.s + d.val.f)}, not ${fmt(d.val.v)}.` : d.val.v == null || !rm ? '' : (d.cur === 'MYR' ? '' : `${fmt(rm)}. `) + (!b ? 'First balance for this account.' : b.d === d.date ? `Replaces ${fmt(b.v)} saved for the same date.` : `${rm >= b.v ? 'Up' : 'Down'} ${fmt(Math.abs(rm - b.v))} from ${niceDate(b.d)}.${Math.max(rm, b.v) > 1000 && (rm > b.v * 3 || rm < b.v / 3) ? ' That is a big change, so check the figure.' : ''}`) + (a && d.date < (C.latestBalance(a, today())?.d || '') ? ' This is older than your latest balance, so it only adds to the history.' : '');
  f.querySelector('.cmp').classList.toggle('bad', bad); d.clicked = false;
}
async function saveDoc(d) {
  const say = t => { const c = dlg().querySelector('.cmp'); c.textContent = t; c.classList.add('bad'); };
  const keys = ['p', 's', 'f'].filter(k => d.val[k] != null), epfDoc = isEpf(d);
  if (!d.acc) return say('Choose which account this belongs to.');
  if (d.date > today()) return say('That date is in the future. Check the statement date.');
  if (d.kind !== 'image' && d.found.length && d.epfDoc !== epfDoc && !confirm(epfDoc ? 'This does not look like an EPF statement. Save it under EPF anyway?' : 'This looks like an EPF statement. Save it under a different account anyway?')) return;
  if (d.val.v == null || !Number.isFinite(d.val.v)) return say('Type or click the balance first.');
  if (epfDoc && keys.length && keys.length < 3) return say('Fill in all three accounts, or leave all three empty.');
  if (epfDoc && keys.length && Math.abs(r2(d.val.p + d.val.s + d.val.f) - d.val.v) > .005) return say(`The three accounts add to ${fmt(d.val.p + d.val.s + d.val.f)}, not ${fmt(d.val.v)}.`);
  if (d.cur !== 'MYR' && !(+d.fx > 0)) return say(`Type how many ringgit 1 ${d.cur} is.`);
  let a = S.accounts.find(x => x.id === d.acc);
  if (!a) { a = newAccount(d.newname, d.newtype || 'invest'); }
  addBalance(a, { d: d.date, v: r2(d.cur === 'MYR' ? d.val.v : d.val.v * d.fx), ...(epfDoc && keys.length ? { p: d.val.p, s: d.val.s, f: d.val.f } : {}), ...(epfDoc && d.kwsp ? { thru: d.kwsp.thru, paid: d.kwsp.paid, year: d.kwsp.year, ...(d.kwsp.open ? { open: d.kwsp.open } : {}) } : {}), ...(d.cur !== 'MYR' ? { orig: { cur: d.cur, amt: d.val.v, fx: +d.fx } } : {}), src: d.file.name, fileId: await keepFile(d.file) });
  if (epfDoc && d.kwsp) S.withdrawals = [...S.withdrawals.filter(w => w.d.slice(0, 4) !== d.kwsp.year), ...d.kwsp.withdrawals].sort((x, y) => x.d.localeCompare(y.d));   // the statement lists the whole year
  a.learn = { ...a.learn, ...Object.fromEntries(Object.entries(d.pick).filter(([, k]) => k)) }; if (d.cur !== 'MYR') a.fx = +d.fx;
  Q.saved.push(a.id); next();
}
async function saveSlips(it) {
  for (const x of it.list.filter(x => !x.issues.length)) {
    const row = { ...x.row, src: x.file.name, fileId: await keepFile(x.file) }, i = S.payslips.findIndex(r => r.m === row.m);
    if (i >= 0) S.payslips[i] = row; else S.payslips.push(row); S.slYear = row.m.slice(0, 4); S.month = row.m;
  }
  Q.saved.push('pay'); next();
}
function next() { save(); Q.i++; showItem(); render(); }
function finish() { const s = Q.saved; Q.items.forEach(d => d.url && URL.revokeObjectURL(d.url)); Q = null; dlg().close(); if (s.length) location.hash = s.at(-1) === 'pay' ? '#/income/job' : '#/acc/' + s.at(-1); render(); }
// One record per date: a second entry for the same day corrects the first.
function addBalance(acc, b) { const i = acc.balances.findIndex(x => x.d === b.d); if (i >= 0) acc.balances[i] = b; else acc.balances.push(b); }
function newAccount(name, type) { const used = S.accounts.map(a => a.color), a = { id: 'a' + Date.now(), type, name: name || 'New account', monthly: 0, start: '', rate: 0, balances: [], color: [0, 1, 2, 3, 4, 5, 6, 7].find(k => !used.includes(k)) ?? 8 }; S.accounts.push(a); return a; }

// ---------- shell ----------
const view = () => location.hash.slice(2) || 'overview';
const on = (...v) => v.some(x => view() === x || view().startsWith(x + '/')) ? 'aria-current="page"' : '';
// Only counts while there is something typed that is not kept yet, so a box left selected never holds up syncing.
const typing = () => { const e = document.activeElement; return !!e?.matches('#app input:not([type=checkbox]):not([type=range]), #app textarea') && e.value !== e.defaultValue; };
// A page that fails must never look like lost data: say so, and offer the way back.
function render() {
  try { renderPage(); } catch (e) {
    console.error(e); document.getElementById('app').innerHTML = `<h1>This page could not open</h1><p>Your figures are still saved. Go back to an earlier version, or save a backup first.</p><p><button class="btn main" data-act="goback" data-i="0">Use the last earlier version</button> <button class="btn" data-act="export">Back up</button></p><p class="muted">${esc(e.message)}</p>`;
  }
}
const keepDraft = () => { const f = draft(); return f && { id: f.dataset.save, vals: [...f.elements].filter(e => e.dataset.p).map(e => [e.dataset.p, e.value]) }; };
function bringBack(d) { const f = d && document.querySelector(`#app form[data-save="${d.id}"]`); if (!f) return; for (const [p, v] of d.vals) { const e = [...f.elements].find(x => x.dataset.p === p); if (e) e.value = v; } markDraft(f); }
const opened = new Set();   // panels left open stay open when a figure inside them changes
document.addEventListener('toggle', e => { const k = e.target.dataset?.keep; if (k && e.target.isConnected) e.target.open ? opened.add(k) : opened.delete(k); }, true);
function renderPage() {
  const v = view(), keep = document.activeElement?.dataset?.p, typed = keepDraft(); PLOTS = [];
  document.getElementById('side').innerHTML = `<a class="brand" href="#/overview">Money</a><button class="btn main wide" data-act="attach">Attach statement</button>
    <a href="#/overview" ${on('overview')}><span>Overview</span></a>
    <h3>Accounts</h3>${S.accounts.map(a => `<a href="#/acc/${esc(a.id)}" ${on('acc/' + a.id)}><i class="dot" style="background:${colorOf(a)}"></i><span>${esc(a.name)}</span><b>${short(C.latestBalance(a, today())?.v || 0)}</b></a>`).join('')}<button class="add" data-act="addacc">Add an account</button>
    <h3>Income</h3><a href="#/income" ${on('income')}><span>Income</span></a><a href="#/budget" ${on('budget')}><span>Budget</span></a><a href="#/tax" ${on('tax')}><span>Tax</span></a>
    <h3>Tools</h3>${TOOLS.map(([k, t]) => `<a href="#/${k}" ${on(k)}><span>${t}</span></a>`).join('')}<a href="#/settings" ${on('settings')}><span>Settings and backup</span></a><a href="#/settings" class="sync"></a>`;
  document.getElementById('tabs').innerHTML = `<a href="#/overview" ${on('overview')}>Overview</a><a href="#/accounts" ${on('accounts', 'acc')}>Accounts</a><button data-act="attach" aria-label="Attach statement">+</button><a href="#/income" ${on('income', 'budget')}>Income</a><a href="#/tools" ${on('tools', 'tax', 'settings', ...TOOLS.map(t => t[0]))}>More</a>`;
  if (v === 'pay') { location.replace('#/income/job'); return; }
  const pages = { overview: pageOverview, accounts: pageAccounts, income: pageIncome, budget: pageBudget, 'income/job': pagePay, tax: pageTax, tools: pageTools, settings: pageSettings, calc: tabSalary, whatif: tabInvest, epf: tabEPF, car: tabCar }, t = TOOLS.find(x => x[0] === v);
  document.getElementById('app').innerHTML = `${notice ? `<p class="note warn" role="alert">${esc(notice)}</p>` : ''}${cloud.configured ? '<a href="#/settings" class="sync phone-only"></a>' : ''}` + (t ? `<h1>${t[1]}</h1>` : '') + (v.startsWith('acc/') ? pageAccount(v.slice(4)) : v.startsWith('income/') && v !== 'income/job' ? pageSource(v.slice(7)) : (pages[v] || pageOverview)());
  if (v === 'tools') document.querySelector('#app .list').insertAdjacentHTML('afterbegin', '<li><a href="#/budget"><span>Budget<small>Expenses, savings and investing</small></span></a></li><li><a href="#/tax"><span>Tax<small>Your 2026 bill and the 2027 plan</small></span></a></li>');
  document.querySelectorAll('details[data-keep]').forEach(d => { d.open = opened.has(d.dataset.keep); });
  bringBack(typed); drawPlots(); showStatusText(); if (keep) document.querySelector(`#app [data-p="${CSS.escape(keep)}"]`)?.focus();
}
addEventListener('beforeunload', e => { if (draft()) e.preventDefault(); });
addEventListener('hashchange', () => { const f = draft(); if (f && !settle()) f.classList.remove('dirty'); if (lastSaved.at && Date.now() - new Date(lastSaved.at) > 3000) lastSaved = {}; render(); scrollTo(0, 0); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(drawPlots, 120); });

document.addEventListener('change', e => {
  const el = e.target, p = el.dataset.p, d = Q?.items[Q.i];
  if (el.form?.hasAttribute('data-read') && d) {
    if (el.name === 'acc') { d.acc = el.value; fillFrom(d); showItem(); } else if (el.name === 'cur') { d.cur = el.value; showItem(); } else if (el.name === 'newtype') d.newtype = el.value;
    return;
  }
  if (!p) return;
  if (el.closest('form[data-save]')) return markDraft(el.closest('form'));
  if (['sel', 'slYear'].includes(p) && !settle()) { render(); return; }
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.type === 'number' || el.type === 'range') v = v === '' ? '' : +v;
  if (v === 'true') v = true; else if (v === 'false') v = false;
  set(S, p, v); save(); setTimeout(render);   // after the browser has moved focus, so Tab keeps working
});
document.addEventListener('input', e => {
  if (e.target.closest('form[data-save]')) return markDraft(e.target.closest('form'));
  const el = e.target, d = Q?.items[Q.i]; if (!el.form?.hasAttribute('data-read') || !d) return;
  if (['v', 'p', 's', 'f'].includes(el.name)) { d.val[el.name] = el.value === '' ? undefined : +el.value; delete d.pick[el.name]; if (el.name !== 'v' && ['p', 's', 'f'].every(k => d.val[k] != null)) { d.val.v = r2(d.val.p + d.val.s + d.val.f); delete d.pick.v; } syncDoc(d); }
  if (['date', 'fx', 'newname'].includes(el.name)) { d[el.name] = el.value; syncDoc(d); }
  if (el.name === 'paste') { const t = readTable(el.value); if (t.cells.length) { d.found = findAmounts(t.cells); d.date = findDate(t.text, today()) || d.date; d.cur = findCurrency(t.text); fillFrom(d); syncDoc(d); dlg().querySelector('[name=date]').value = d.date; } }
});
document.addEventListener('focusin', e => { const d = Q?.items[Q.i]; if (d && ['v', 'p', 's', 'f'].includes(e.target.name) && e.target.form?.hasAttribute('data-read')) { d.focus = e.target.name; syncDoc(d); } });
document.addEventListener('click', async e => {
  const am = e.target.closest('.amt'), d = Q?.items[Q.i];
  if (am && d) { const a = d.found.find(x => x.key === am.dataset.key), k = d.focus || 'v'; d.val[k] = a.v; d.pick[k] = a.key; if (isEpf(d) && k !== 'v' && ['p', 's', 'f'].every(q => d.val[q] != null)) { d.val.v = r2(d.val.p + d.val.s + d.val.f); delete d.pick.v; } d.clicked = true; syncDoc(d); return; }
  const st = e.target.closest('[data-set]'); if (st) { if (['payView', 'month', 'slYear'].includes(st.dataset.set) && !settle()) return; S[st.dataset.set] = st.dataset.v; save(); render(); document.querySelector(`[data-set="${st.dataset.set}"][data-v="${st.dataset.v}"]`)?.focus(); return; }
  const fill = e.target.closest('[data-fill]'); if (fill) { const f = fill.closest('form'), [x, u, n] = fill.dataset.fill.split('|'); for (const e of f.elements) { const k = e.dataset.p?.split('.').pop(); if (k === 'start') e.value = x; if (k === 'bump') e.value = u; if (k === 'bumpAfter') e.value = n; if (k === 'bump2' || k === 'bump2After') e.value = ''; } return markDraft(f); }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const i = +b.dataset.i, a = b.dataset.act;
  if (a === 'attach') return pickFiles(b.dataset.acc || (view().startsWith('acc/') ? view().slice(4) : ''));
  if (a === 'closesheet') { if (Q) finish(); else dlg().close(); return; }
  if (a === 'skip') { Q.i++; return showItem(); }
  if (a === 'saveslips') { b.disabled = true; return saveSlips(d); }
  if (a === 'openfile') return openFile(b.dataset.id);
  if (a === 'typebal') { const f = document.querySelector('.typebal'); f.hidden = !f.hidden; if (!f.hidden) f.elements.v.focus(); return; }
  if (a === 'addacc') { const n = prompt('Name of the account, for example Maybank or ASB'); if (!n?.trim()) return; const x = newAccount(n.trim(), 'savings'); save(); location.hash = '#/acc/' + x.id; return; }
  if (a === 'delacc') { if (!confirm(`Remove ${S.accounts[i].name} and its ${S.accounts[i].balances.length} balances?`)) return; S.accounts.splice(i, 1); save(); location.hash = '#/overview'; return; }
  if (a === 'delbal') { if (!confirm('Delete this balance?')) return; S.accounts.find(x => x.id === view().slice(4)).balances.splice(+b.dataset.j, 1); }
  if (a === 'signin') return signInSheet();
  if (a === 'closelogin') return document.getElementById('login').close();
  if (a === 'sync') { cloud.run(); return; }
  if (a === 'signout') {
    if (cloud.state.pending) await cloud.run();
    if (cloud.state.pending && !confirm('Some changes have not reached GitHub. Sign out anyway and lose them?')) return;
    if (!confirm('Sign out and remove your figures from this device? They stay on GitHub.')) return;
    cloud.signOut(); for (const k of [KEY, HISTORY, KEY + '-unreadable']) localStorage.removeItem(k); await filesDb().then(db => new Promise(ok => { const t = db.transaction('files', 'readwrite'); t.objectStore('files').clear(); t.oncomplete = t.onerror = ok; })).catch(() => {}); S = upgrade({}); cloudVersions = null; location.hash = '#/overview'; render(); return;
  }
  if (a === 'cloudversions') { try { cloudVersions = await cloud.versions(); } catch { alert('Could not reach GitHub. Try again when you are online.'); } render(); return; }
  if (a === 'goback' || a === 'gobackcloud') {
    try { const v = a === 'goback' ? kept.list()[i] : null, d = v ? JSON.parse(v.data) : a === 'gobackcloud' ? await cloud.version(b.dataset.id) : null; if (!d) return alert('No earlier version is kept on this device. Restore a backup in Settings.');
      if (!confirm(`Go back to the version from ${v ? when(v.at) : niceDate(b.dataset.day)}?`)) return; notice = ''; replaceAll(d, 'Before going back'); render(); } catch { alert('That version could not be opened.'); }
    return;
  }
  if (a === 'addslip') {
    const last = [...S.payslips].sort((x, y) => x.m.localeCompare(y.m)).at(-1), [yy, mm] = (last?.m || today().slice(0, 7)).split('-').map(Number), m = !last ? last : mm === 12 ? `${yy + 1}-01` : `${yy}-${String(mm + 1).padStart(2, '0')}`, ym = m || today().slice(0, 7);
    const g = +(prompt(`Basic salary for ${mLabel(ym)}?`, last?.basic || '') || 0); if (!g) return; const p = payFor(g, ym);
    S.payslips.push(slip(ym, g, 0, p.eeEpf, p.erEpf, p.socsoEe, p.socsoEr, p.eisEe, p.skbbk, p.pcb, r2(g * .01), true)); S.slYear = ym.slice(0, 4); S.month = ym;
  }
  if (a === 'delslip') { if (!confirm(`Delete ${mLabel(S.payslips[i].m)}?`)) return; S.payslips.splice(i, 1); }
  if (a === 'addwd') S.withdrawals.push({ d: today(), a: +S.settings.flexWd || 0 });
  if (a === 'delwd') S.withdrawals.splice(i, 1);
  if (['addsource', 'addtrading', 'delsource', 'delrec'].includes(a) && !settle()) return;
  if (a === 'addsource') { const n = prompt('Name of the income, for example Part-time tutoring'); if (!n?.trim()) return; const x = { id: 'i' + Date.now(), kind: 'side', name: n.trim(), plan: '', investPct: 90, tax: 'business', records: [] }; S.sources.push(x); save(); location.hash = '#/income/' + x.id; return; }
  if (a === 'addtrading') { const x = { id: 'trading', kind: 'trading', name: 'Options trading', target: 40, account: (S.accounts.find(q => q.type === 'invest') || {}).id || '', records: [] }; S.sources.push(x); save(); location.hash = '#/income/trading'; return; }
  if (a === 'delsource') { if (!confirm(`Remove ${S.sources[i].name} and its ${S.sources[i].records.length} recorded months?`)) return; S.sources.splice(i, 1); save(); location.hash = '#/income'; return; }
  if (a === 'delrec') { if (!confirm('Delete this month?')) return; S.sources[i].records.splice(+b.dataset.j, 1); }
  if (a === 'addexp') { S.budget.expenses.push({ name: '', v: '' }); render(); const f = document.querySelector('#app form[data-save=budget]'); markDraft(f); f.querySelector(`[data-p="budget.expenses.${S.budget.expenses.length - 1}.name"]`)?.focus(); return; }
  if (a === 'delexp') { const f = document.querySelector('#app form[data-save=budget]'), j = +b.dataset.j, d = keepDraft(); S.budget.expenses.splice(j, 1); if (d) d.vals = d.vals.filter(([p]) => !p.startsWith(`budget.expenses.${j}.`)).map(([p, v]) => [p.replace(/^budget\.expenses\.(\d+)\./, (m, k) => `budget.expenses.${+k > j ? k - 1 : k}.`), v]); render(); bringBack(d || { id: 'budget', vals: [] }); return; }
  if (a === 'addsc' && !settle()) return;
  if (a === 'addsc') { S.scenarios.push({ ...scenario() }); S.sel = S.scenarios.length - 1; opened.add('plan'); }
  if (a === 'delsc' && (!settle() || !confirm(`Delete "${S.scenarios[i]?.name}"?`))) return;
  if (a === 'delsc' && S.scenarios.length > 1) { S.scenarios.splice(i, 1); S.sel = +S.sel > i ? +S.sel - 1 : Math.min(+S.sel, S.scenarios.length - 1); }
  if (a === 'reset') { if (!confirm(`Reset all figures${cloud.state.in ? ', on every device you use' : ''}? You can undo this from Earlier versions.`)) return; replaceAll({}, 'Before a reset'); render(); return; }
  if (a === 'export') { const url = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })); Object.assign(document.createElement('a'), { href: url, download: `money-planner-backup-${today()}.json` }).click(); return; }
  if (a === 'import') {
    const f = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' });
    f.onchange = async () => { try { const d = JSON.parse(await f.files[0].text()); if (!Array.isArray(d?.payslips)) throw 0; if (!isEmpty() && !confirm('Replace everything here with this backup? The current figures are kept in Earlier versions.')) return; replaceAll(d, 'Before restoring a backup'); render(); } catch { alert('That file is not a valid backup.'); } };
    f.click(); return;
  }
  save(); render();
});
document.addEventListener('submit', e => {
  e.preventDefault(); const form = e.target;
  if (form.dataset.rec != null) {
    const x = S.sources[+form.dataset.rec], m = form.elements.m.value, v = form.elements.v.value, say = t => { const c = form.querySelector('.savebar span'); c.innerHTML = t; };
    if (!/^\d{4}-\d{2}$/.test(m)) return say('<b class="bad">Choose the month</b>'); if (v === '' || !Number.isFinite(+v) || (x.kind !== 'trading' && +v < 0)) return say('<b class="bad">Type the amount</b>');
    if (m > today().slice(0, 7)) return say('<b class="bad">That month has not happened yet</b>');
    const old = x.records.findIndex(r => r.m === m); if (old >= 0 && !confirm(`${mLabel(m)} already has ${fmt(x.records[old].v)}. Replace it?`)) return;
    if (old >= 0) x.records.splice(old, 1); x.records.push({ m, v: r2(+v), note: form.elements.note.value.trim() }); save(); render(); return;
  }
  if (form.hasAttribute('data-save')) { if (saveForm(form)) render(); return; }
  if (form.hasAttribute('data-read')) return saveDoc(Q.items[Q.i]);
  if (form.hasAttribute('data-login')) {
    const say = form.querySelector('.cmp'), go = form.querySelector('.main'); go.disabled = true; say.textContent = 'Signing in…';
    cloud.signIn(form.elements.password.value.trim()).then(() => { document.getElementById('login').close(); form.reset(); render(); }, x => { say.textContent = x.message; go.disabled = false; form.elements.password.select(); });
    return;
  }
  const acc = S.accounts[+form.dataset.bal], q = Object.fromEntries(new FormData(form)), num = k => q[k] === '' || q[k] == null ? null : +q[k];
  const parts = ['p', 's', 'f'].map(num), given = parts.filter(x => x != null).length, total = num('v'), add = r2(parts.reduce((t, x) => t + (x || 0), 0));
  if (given && given < 3) return alert('Fill in all three accounts, or only the total.');
  if (!given && total == null) return alert('Type a balance first.');
  if (given && total != null && Math.abs(total - add) > .005) return alert(`The three accounts add to ${fmt(add)}, not ${fmt(total)}. Please check.`);
  addBalance(acc, { d: q.d, v: given ? add : total, ...(given ? { p: parts[0], s: parts[1], f: parts[2] } : {}), src: 'Typed' }); save(); render();
});
let drag = 0; const hasFile = e => e.dataTransfer?.types?.includes('Files');
document.addEventListener('dragenter', e => { if (hasFile(e)) { drag++; document.body.classList.add('dropping'); } });
document.addEventListener('dragleave', e => { if (hasFile(e) && --drag <= 0) { drag = 0; document.body.classList.remove('dropping'); } });
document.addEventListener('dragover', e => { if (hasFile(e)) e.preventDefault(); });
document.addEventListener('drop', e => { if (!hasFile(e)) return; e.preventDefault(); drag = 0; document.body.classList.remove('dropping'); take([...e.dataTransfer.files], view().startsWith('acc/') ? view().slice(4) : ''); });
dlg().addEventListener('cancel', e => { e.preventDefault(); if (Q) finish(); });
// ---------- keep every copy current ----------
const cloud = makeSync({
  config: CLOUD, fetch: (...a) => fetch(...a), store: { get: k => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) },
  read: () => S, isBlank: isEmpty, busy: () => typing() || !!Q || !!draft(), device: /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'browser', onStatus: () => showStatus(),
  apply: d => { if (!isEmpty()) keepVersion('Before syncing', JSON.stringify(S)); const st = upgrade({ ...Object.fromEntries(VIEW_KEYS.map(k => [k, S[k]])), ...d }); repair(st); S = st; store(); render(); },
  lock: f => navigator.locks ? navigator.locks.request('money-sync', { ifAvailable: true }, l => l ? f() : false) : f(),
  files: { ids: () => [...S.payslips, ...S.accounts.flatMap(a => a.balances)].map(x => x.fileId).filter(Boolean), get: getFile, put: putFile },
});
addEventListener('storage', e => { if (e.key !== KEY || !e.newValue) return; try { S = read(e.newValue); if (!typing() && !draft()) render(); } catch { } });   // the same app open in another tab
addEventListener('online', () => cloud.run()); addEventListener('focus', () => cloud.run());
document.addEventListener('visibilitychange', () => cloud.run());   // leaving: send the last change; coming back: fetch the newest
setInterval(() => { if (!document.hidden) cloud.run(); }, 60000);

navigator.storage?.persist?.();   // ask the browser not to clear the figures when space runs low
render();
cloud.run();
