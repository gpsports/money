// Income sources, the budget, and the trading target.
// The full-time job lives in payslips. Every other source has a monthly plan and the amounts that actually came in.
const TAX_KINDS = [['business', 'Business or commission income (taxed)'], ['employment', 'Second job, with an EA form (taxed)'], ['dividend', 'Dividends from your company (tax-free to RM100k)'], ['none', 'Not taxable income']];
const sideSources = () => S.sources.filter(x => x.kind === 'side');
const tradeSource = () => S.sources.find(x => x.kind === 'trading');
const PLAN_YEAR = '2027';
const thisYear = () => today().slice(0, 4) > PLAN_YEAR ? today().slice(0, 4) : PLAN_YEAR;   // the year being planned: 2027, then each new year as it arrives
const inYear = (x, y) => (x.records || []).filter(r => r.m.startsWith(y));
// A source's money for a year: what came in, plus the plan for months that have not started yet. The current month counts only once recorded.
function yearOf(x, y) {
  const got = sum(inYear(x, y), 'v'), seen = new Set(inYear(x, y).map(r => r.m)), now = today().slice(0, 7);
  const left = [...Array(12).keys()].map(i => `${y}-${String(i + 1).padStart(2, '0')}`).filter(m => !seen.has(m) && m > now).length;
  return { got, plan: left * (+x.plan || 0), total: got + left * (+x.plan || 0) };
}
// Side income by tax type for a year, or null when there are no side sources (the Tax page then uses its own boxes).
function sideFor(y) {
  const src = sideSources(); if (!src.length) return null;
  const by = k => sum(src.filter(x => (x.tax || 'business') === k), x => yearOf(x, y).total);
  return { emp: by('employment'), biz: by('business'), div: by('dividend'), list: src.map(x => [x.name, x.tax || 'business', yearOf(x, y)]) };
}

// ---------- the income page ----------
// Planning is in 2027 terms; 2026 stays as the record of what actually came in.
function pageIncome() {
  const y = thisYear(), was = String(+y - 1), side = sideSources(), tr = tradeSource(), f = year2027(scenario());
  const jobWas = S.payslips.filter(r => r.m.startsWith(was)), sidePlan = sum(side, x => yearOf(x, y).total);
  const acc = tr && (S.accounts.find(a => a.id === tr.account) || S.accounts.find(a => a.type === 'invest')), cap = +(acc && C.latestBalance(acc, `${y}-01-01`))?.v || 0, trade = tr ? cap * (+tr.target || 0) / 100 : 0;
  const row = (href, name, sub, month, plan, got) => `<tr><td><a href="${href}">${esc(name)}</a><small>${sub}</small></td><td data-l="Plan a month">${month}</td><td data-l="${y} plan"><b>${plan}</b></td><td data-l="${was} actual">${got}</td></tr>`;
  return `<h1>Income for ${y}</h1>
  <header class="top"><div><p class="lbl">Planned income in ${y}</p><p class="fig">${fmt(f.gross + sidePlan + trade)}</p><p class="muted">${fmt(f.gross)} from your job, ${fmt(sidePlan)} from other work and your company${tr ? `, ${fmt(trade)} trading target${cap ? '' : ' (needs your 1 January balance)'}` : ''}, before tax. Trading profit stays in the account to compound.</p></div>
    <div class="then"><p class="lbl">Job take-home in ${y}</p><p class="fig2">${fmt(f.net)}</p><p class="muted">${fmt(f.net / 12)} a month, from your <a href="#/income/job">salary forecast</a></p></div></header>
  <section><h2>Where it comes from</h2><div class="scrollx"><table class="src"><tr><th>Source</th><th>Plan a month</th><th>${y} plan</th><th>${was} actual</th></tr>
    ${row('#/income/job', S.settings.jobTitle || 'Full-time job', 'Salary forecast and payslips · pays for your lifestyle', fmt(f.gross / 12) + '<small>gross</small>', fmt(f.gross), jobWas.length ? fmt(sum(jobWas, grossOf)) + '<small>gross</small>' : '–')}
    ${side.map(x => row(`#/income/${esc(x.id)}`, x.name, `${esc((TAX_KINDS.find(k => k[0] === (x.tax || 'business')) || [, ''])[1].split(' (')[0])} · ${+x.investPct || 0}% to investing`, +x.plan ? fmt(+x.plan) : '<span class="muted">Not set</span>', fmt(yearOf(x, y).total), fmt(sum(inYear(x, was), 'v')))).join('')}
    ${tr ? row(`#/income/${esc(tr.id)}`, tr.name, `Target ${+tr.target || 0}% a year on your investment account`, '–', cap ? fmt(cap * (+tr.target || 0) / 100) + '<small>profit target</small>' : '<span class="muted">Needs a 1 January balance</span>', fmt(sum(inYear(tr, was), 'v'))) : ''}
  </table></div><p><button class="btn" data-act="addsource">Add an income source</button> ${tr ? '' : '<button class="btn" data-act="addtrading">Track trading returns</button>'} <a class="btn" href="#/budget">See your ${y} budget</a></p></section>
  ${tr ? tradingSummary(tr) : ''}`;
}

// ---------- one side source, or trading ----------
function pageSource(id) {
  const i = S.sources.findIndex(x => x.id === id), x = S.sources[i]; if (!x) return pageIncome();
  const p = `sources.${i}`, y = thisYear(), trading = x.kind === 'trading', recs = (x.records || []).map((r, j) => [r, j]).sort(([a], [b]) => b.m.localeCompare(a.m));
  return `<p><a href="#/income">← Income</a></p><h1>${esc(x.name)}</h1>
  ${trading ? tradingSummary(x) : `<header class="top"><div><p class="lbl">Planned for ${y}</p><p class="fig">${fmt(yearOf(x, y).total)}</p><p class="muted">${fmt(+x.plan || 0)} a month${inYear(x, y).length ? `, ${fmt(yearOf(x, y).got)} received so far` : ''}</p></div><div class="then"><p class="lbl">${+y - 1} actual</p><p class="fig2">${fmt(sum(inYear(x, String(+y - 1)), 'v'))}</p><p class="muted">${inYear(x, String(+y - 1)).length} months recorded</p></div></header>`}
  <div class="cols"><div><section><h2>${trading ? 'Profit or loss each month' : 'What came in'}</h2>
    <form data-rec="${i}" novalidate class="two"><label>Month<input type="month" name="m" value="${today().slice(0, 7)}"></label><label>${trading ? 'Profit or loss (RM, minus for a loss)' : 'Amount received (RM)'}<input type="number" step="0.01" name="v"></label><label>Note (optional)<input name="note" maxlength="80"></label><div class="savebar"><button class="btn main">Add</button><span role="status"></span></div></form>
    ${recs.length ? `<div class="scrollx"><table><tr><th>Month</th><th>${trading ? 'Profit or loss' : 'Amount'}</th><th class="l">Note</th><th></th></tr>${recs.map(([r, j]) => `<tr><td class="nw">${mLabel(r.m)}</td><td class="${r.v < 0 ? 'bad' : ''}">${n2(r.v)}</td><td class="l">${esc(r.note || '')}</td><td><button class="x" data-act="delrec" data-i="${i}" data-j="${j}" aria-label="Delete ${mLabel(r.m)}">✕</button></td></tr>`).join('')}</table></div>` : '<p class="muted">Nothing recorded yet.</p>'}</section></div>
  <div><section><h2>Plan for ${y}</h2><form data-save="src" novalidate>${field('Name', p + '.name', { text: true })}
    ${trading ? `<div class="two">${field('Target return % a year', p + '.target')}<label>Account it trades in${sel(p + '.account', S.accounts.filter(a => a.type !== 'epf').map(a => [a.id, esc(a.name)]))}</label></div>`
      : `<div class="two">${field(`Expected a month in ${y} (RM, average)`, p + '.plan')}${field('% of it to investing', p + '.investPct')}</div><label>For tax${sel(p + '.tax', TAX_KINDS)}</label><p class="muted">The rest goes to savings, after setting aside its tax. ${x.tax === 'dividend' ? 'Company dividends come from profit the company has already paid tax on.' : ''}</p>`}
    ${saveBar('src')}</form><p><button class="link bad" data-act="delsource" data-i="${i}">Remove this source</button></p></section></div></div>`;
}
// Return on the investment account this year, against the yearly target, both compounding.
function tradingSummary(x) {
  const y = thisYear(), acc = S.accounts.find(a => a.id === x.account) || S.accounts.find(a => a.type === 'invest'), recs = inYear(x, y), pl = sum(recs, 'v');
  const start = acc && (C.latestBalance(acc, `${y}-01-01`) || acc.balances.filter(b => b.d.startsWith(y) && b.d <= today()).sort((a, b) => a.d.localeCompare(b.d))[0]);
  const T = (+x.target || 0) / 100, months = recs.length ? +recs.map(r => r.m).sort().at(-1).slice(5) : 0, cap = +start?.v || 0;
  const roi = cap ? pl / cap : null, pace = Math.pow(1 + T, months / 12) - 1, monthNeed = cap * (Math.pow(1 + T, 1 / 12) - 1);
  return `<section><h2>Options trading, ${y}</h2>${!cap ? `<p class="muted">Record what ${esc(acc?.name || 'your investment account')} held on 1 January (or when you started) to measure the return.</p>` : `
    <div class="kpis">${kpi('Return so far', `<span class="${roi >= pace ? 'good' : 'bad'}">${(100 * roi).toFixed(1)}%</span>`)}${kpi(`Target by ${months ? MON[months - 1] : 'now'}`, (100 * pace).toFixed(1) + '%')}${kpi('Profit so far', fmt(pl))}${kpi(`Target for ${y}`, fmt(cap * T))}</div>
    <p>${months ? (roi >= pace ? `<b class="good">Ahead of the ${+x.target}% pace</b> by ${fmt(pl - cap * pace)}.` : `<b class="bad">Behind the ${+x.target}% pace</b> by ${fmt(cap * pace - pl)}.`) : ''} On ${fmt(cap)} at the start, ${+x.target}% a year needs about <b>${fmt(monthNeed)} profit a month</b> at first, growing as the account grows.</p>`}
    <p class="muted">For context: 40% a year is far above long-run stock market returns of about 7 to 10%, and few traders keep it up. The account's own forecast uses the growth rate set on <a href="#/acc/${esc(acc?.id || '')}">its page</a> (${+acc?.rate || 0}%), not this target. Gains from trading shares are generally not taxed for individuals in Malaysia, unless LHDN sees the trading as a business.</p></section>`;
}

// ---------- budget ----------
const BUDGET_YEAR = thisYear();
// Salary pays the lifestyle; what is left, and the side income, is split into savings and investing.
function budgetNumbers() {
  // The budget is for 2027: job take-home is the 2027 salary forecast, side income is each source's 2027 monthly plan.
  const b = S.budget, y27 = year2027(scenario());
  const job = y27.net / 12, spend = sum(b.expenses, 'v'), left = job - spend, saveShare = Math.min(100, Math.max(0, +b.savePct || 0)) / 100;
  const side = sideSources().map(x => ({ x, v: +x.plan || 0, inv: Math.min(100, Math.max(0, +x.investPct || 0)) / 100 })), sideTotal = sum(side, 'v');
  const tax = sideTotal ? Math.max(0, taxFor('2027', y27).extraTax / 12) : 0, sideNet = Math.max(0, sideTotal - tax), w = sideTotal ? sum(side, s => s.v * s.inv) / sideTotal : 0;
  const toSave = Math.max(0, left) * saveShare + sideNet * (1 - w), toInvest = Math.max(0, left) * (1 - saveShare) + sideNet * w, income = job + sideTotal;
  return { job, spend, left, side, sideTotal, tax, toSave, toInvest, income, rate: income ? (toSave + toInvest) / income : 0 };
}
function pageBudget() {
  const b = S.budget, n = budgetNumbers(), part = (l, v, c) => [l, v, c], parts = [part('Expenses', n.spend, '#8a8f8c'), part('Tax set aside', n.tax, '#f47230'), part('Savings', n.toSave, '#00b894'), part('Investing', n.toInvest, '#257de0')].filter(p => p[1] > 0);
  const sav = S.accounts.find(a => a.id === b.saveAcc), inv = S.accounts.find(a => a.id === b.investAcc), have = sav ? C.latestBalance(sav, today())?.v || 0 : 0, cushion = n.spend * (+b.bufferMonths || 0);
  const fi = n.spend * 12 * 25, nest = [sav, inv].filter(Boolean), fiMonth = n.spend > 0 && nest.length ? (() => { const v = nest.map(a => C.projectAccount(a, today(), 600, a === sav ? n.toSave : n.toInvest)); return v[0].findIndex((_, i) => v.reduce((t, s) => t + s[i], 0) >= fi); })() : -1;
  const p = 'budget', accs = S.accounts.filter(a => a.type !== 'epf').map(a => [a.id, esc(a.name)]);
  return `<h1>Budget for ${BUDGET_YEAR}</h1>
  <header class="top"><div><p class="lbl">Saved or invested each month</p><p class="fig">${fmt(n.toSave + n.toInvest)}</p><p class="muted">${(100 * n.rate).toFixed(0)}% of your income. For FIRE, many aim for 50% or more.</p></div>
    <div class="then"><p class="lbl">Income a month</p><p class="fig2">${fmt(n.income)}</p><p class="muted">${fmt(n.job)} job take-home${n.sideTotal ? ` + ${fmt(n.sideTotal)} other income` : ''}</p></div></header>
  ${parts.length ? `<div class="split" role="img" aria-label="${parts.map(q => `${q[0]} ${fmt(q[1])}`).join(', ')}">${parts.map(q => `<i style="flex:${q[1]};background:${q[2]}"></i>`).join('')}</div><div class="legend">${parts.map(q => `<span><i class="sq" style="background:${q[2]}"></i>${q[0]} <b>${fmt(q[1])}</b> ${(100 * q[1] / n.income).toFixed(0)}%</span>`).join('')}</div>` : ''}
  ${n.left < 0 ? `<p class="note warn">Your expenses are ${fmt(-n.left)} more than your job take-home. Your other income is covering the gap.</p>` : ''}
  <form data-save="budget" novalidate><div class="cols"><div>
    <section><h2>Expenses a month</h2><p class="muted">What your job has to cover. Keep this steady and invest every raise: that is the FIRE plan.</p>
      <table class="exp">${b.expenses.map((e, j) => `<tr><td>${inp(`${p}.expenses.${j}.name`, { text: true, attr: 'aria-label="What it is" placeholder="What it is"' })}</td><td>${inp(`${p}.expenses.${j}.v`, { attr: 'aria-label="RM a month" min="0" placeholder="0"' })}</td><td><button type="button" class="x" data-act="delexp" data-j="${j}" aria-label="Remove">✕</button></td></tr>`).join('')}
        <tr class="tot"><td>Total</td><td data-exp="total">${n2(n.spend)}</td><td></td></tr></table><p><button type="button" class="btn" data-act="addexp">Add an expense</button></p></section>
  </div><div>
    <section><h2>Your job pays for</h2><p class="muted">Take-home is the monthly average of your <a href="#/income/job">${BUDGET_YEAR} salary forecast</a>.</p>
      <table><tr><td>Take-home, ${BUDGET_YEAR} average</td><td>${fmt(n.job)}</td></tr><tr><td>Expenses</td><td data-exp="neg">${fmt(-n.spend)}</td></tr><tr class="tot"><td>Left over</td><td data-exp="left" data-job="${n.job}" class="${n.left < 0 ? 'bad' : ''}">${fmt(n.left)}</td></tr></table>
      <div class="two" style="margin-top:12px">${field('% of what is left to savings', p + '.savePct')}${field('Emergency fund, months of expenses', p + '.bufferMonths')}</div><p class="muted">The rest goes to investing.</p></section>
    <section><h2>Other income goes to</h2>${n.side.length ? `<table>${n.side.map(s => `<tr><td><a href="#/income/${esc(s.x.id)}">${esc(s.x.name)}</a><small>${Math.round(100 * s.inv)}% investing, ${100 - Math.round(100 * s.inv)}% savings</small></td><td>${fmt(s.v)}</td></tr>`).join('')}${n.tax ? `<tr><td>Tax to set aside for it</td><td>${fmt(-n.tax)}</td></tr>` : ''}</table>` : '<p class="muted">Add your other income on the <a href="#/income">Income page</a>.</p>'}</section>
    <section><h2>Where it lands</h2><div class="two"><label>Savings account${sel(p + '.saveAcc', accs)}</label><label>Investment account${sel(p + '.investAcc', accs)}</label></div>
      <table><tr><td>Into ${esc(sav?.name || 'savings')} a month</td><td><b>${fmt(n.toSave)}</b></td></tr><tr><td>Into ${esc(inv?.name || 'investing')} a month</td><td><b>${fmt(n.toInvest)}</b></td></tr></table>
      <p class="muted">Saving the budget also sets these as "Add each month" on both accounts, so every forecast follows it.</p></section>
  </div></div>${saveBar('budget')}</form>
  <section><h2>How you are doing</h2><table>
    <tr><td>Emergency fund (${+b.bufferMonths || 0} months of expenses)</td><td>${cushion ? `${fmt(have)} of ${fmt(cushion)} <b class="${have >= cushion ? 'good' : ''}">${have >= cushion ? 'done' : Math.round(100 * have / cushion) + '%'}</b>` : '–'}</td></tr>
    <tr><td>Financial independence number (25 years of expenses)</td><td>${n.spend ? fmt(fi) : 'Add your expenses'}</td></tr>
    <tr><td>Reached, at this budget</td><td>${fiMonth > 0 ? `<b>${atMonth(fiMonth)}</b>, age ${Math.floor(ageAt(...atMonthYm(fiMonth)))}` : fiMonth === 0 ? '<b class="good">Already</b>' : n.spend ? 'Not within 50 years' : '–'}</td></tr></table>
    <p class="muted">The 25-times rule means you could live on about 4% of it a year. It counts only ${esc(sav?.name || 'savings')} and ${esc(inv?.name || 'investing')}, using each account's own growth rate, not EPF.</p></section>`;
}
const atMonthYm = i => { const [y, m] = today().split('-').map(Number), k = m - 1 + i; return [y + Math.floor(k / 12), k % 12]; };
// After the budget is saved: its amounts become the accounts' monthly deposits.
function applyBudget() {
  const n = budgetNumbers(), from = `${BUDGET_YEAR}-01`, next = addMonth(today().slice(0, 7), 1), start = next > from ? next : from;
  for (const [id, v] of [[S.budget.saveAcc, n.toSave], [S.budget.investAcc, n.toInvest]]) { const a = S.accounts.find(x => x.id === id); if (!a) continue; a.monthly = Math.round(v); if (!a.start || a.start < start) a.start = start; }
  if (S.budget.saveAcc === S.budget.investAcc) { const a = S.accounts.find(x => x.id === S.budget.saveAcc); if (a) a.monthly = Math.round(n.toSave + n.toInvest); }
}
// While typing, the expense total and what is left update before Save.
function liveExpenses(f) {
  const tot = f.querySelector('[data-exp="total"]'); if (!tot) return;
  const t = [...f.elements].filter(e => /^budget\.expenses\.\d+\.v$/.test(e.dataset.p || '')).reduce((a, e) => a + (+e.value || 0), 0), left = f.querySelector('[data-exp="left"]');
  tot.textContent = n2(t); f.querySelector('[data-exp="neg"]').textContent = fmt(-t); left.textContent = fmt(+left.dataset.job - t); left.classList.toggle('bad', +left.dataset.job - t < 0);
}
