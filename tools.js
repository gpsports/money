// Calculator pages: tax, salary, what-if, 2027, EPF projection, car.
// ---------- tax panel (used for 2026 and 2027) ----------
function taxPanel(y, base) {
  const t = S.tax[y], res = taxFor(y, base), F = res.full, p = `tax.${y}`;
  const rel = C.RELIEFS.map(([k, label, cap]) => `<label>${label}${cap < 1e8 ? ` (max ${f0(cap)})` : ''}${inp(`${p}.reliefs.${k}`)}</label>`).join('');
  const bal = F.balance;
  return `
  <div class="grid2">
    <div>
      <h3>Other income for ${y}</h3>
      ${sideFor(y) ? `<table>${sideFor(y).list.map(([n, k, v]) => `<tr><td>${esc(n)}<small>${esc((TAX_KINDS.find(q => q[0] === k) || [, ''])[1])}${v.plan ? `, ${fmt(v.got)} received + ${fmt(v.plan)} planned` : ''}</small></td><td>${fmt(v.total)}</td></tr>`).join('')}</table><p class="muted">From your <a href="#/income">income sources</a>. Change them there.</p>` : `<div class="grid">
        <label>Side income type${sel(`${p}.sideType`, [['none', 'None'], ['business', 'Sole prop / freelance (business)'], ['employment', 'Second job (employment)']])}</label>
        ${t.sideType !== 'none' ? field(`Side income for the year (RM, ≈ ${f0((+t.sideAmt || 0) / 12)}/mo)`, `${p}.sideAmt`) : ''}
        ${t.sideType === 'business' ? field('Business expenses you can claim (RM/yr)', `${p}.bizExp`) : ''}
        ${t.sideType === 'employment' ? field('PCB deducted by the 2nd employer (RM/yr)', `${p}.sidePcb`) : ''}
        <label>Dividends from your Sdn Bhd: <b style="color:var(--ink)">${f0(t.div || 0)}</b>
          <input type="range" min="0" max="200000" step="5000" data-p="${p}.div" value="${+t.div || 0}"></label>
      </div>`}
      <h3>Reliefs you can claim <span class="muted">(added automatically: you RM${n2(C.indivRelief(+y, !!S.settings.b27)).slice(0, -3)}; EPF up to RM4,000; SOCSO + EIS up to RM350${+y >= 2027 && S.settings.b27 ? '; LINDUNG 24 up to RM150' : ''})</span></h3>
      <div class="grid">${rel}</div>
    </div>
    <div>
      <h3>Tax bill (YA${y}, filed in ${+y + 1})</h3>
      <table>
        <tr><td>Salary (taxable; claims and reimbursements left out)</td><td>${fmt(base.gross)}</td></tr>
        ${F.biz ? `<tr><td>Business income (after expenses)</td><td>${fmt(F.biz)}</td></tr>` : ''}
        ${F.total - base.gross - F.biz > 0 ? `<tr><td>Second job income</td><td>${fmt(F.total - base.gross - F.biz)}</td></tr>` : ''}
        <tr><td><b>Total income</b></td><td><b>${fmt(F.total)}</b></td></tr>
        ${Object.entries(F.reliefs).filter(([, v]) => v > 0).map(([k, v]) => `<tr><td class="muted">− ${RELIEF_NAMES[k] || k} relief</td><td class="muted">${fmt(-v)}</td></tr>`).join('')}
        <tr><td><b>Chargeable income</b></td><td><b>${fmt(F.chargeable)}</b></td></tr>
        <tr><td>Income tax (after RM400 rebate if chargeable income ≤ RM35k)</td><td>${fmt(F.tax)}</td></tr>
        <tr><td>Dividend tax (2% on dividends above RM100k)</td><td>${fmt(F.divTax)}</td></tr>
        <tr><td>− PCB already deducted from your salary</td><td>${fmt(-F.paid)}</td></tr>
        <tr class="tot"><td>${bal < 0 ? 'Refund from LHDN' : 'Still to pay when you file'}</td><td class="${bal < 0 ? 'good' : 'bad'}">${fmt(Math.abs(bal))}</td></tr>
      </table>
      <div class="note">File <b>Form ${F.form}</b>${F.form === 'B' ? ' (you have business income): due <b>30 June ' + (+y + 1) + '</b>, or 15 July if you e-file' : ': due <b>30 April ' + (+y + 1) + '</b>, or 15 May if you e-file'}.
        Effective tax rate on total income: <b>${F.total ? (100 * (F.tax + F.divTax) / F.total).toFixed(1) : 0}%</b>.
        ${res.extraTax > 0 ? `Your side income and dividends add <b>${fmt(res.extraTax)}</b> of tax on top of the salary-only bill.` : ''}</div>
    </div>
  </div>`;
}

// ---------- tab: salary calculator
function tabSalary() {
  const c = S.calc, ym = c.ym, g = +c.gross || 0, p = payFor(g, ym), ya = ym.slice(0, 4);
  const line = (l, v, cls = '') => `<tr><td>${l}</td><td class="${cls}">${v}</td></tr>`;
  const from = +c.from || 0, to = +c.to || 0, step = Math.max(50, +c.step || 500), list = [];
  for (let x = from; x <= to && list.length < 200; x += step) list.push(x);
  const rows = list.map(x => { const q = payFor(x, ym);
    return `<tr ${x === g ? 'class="on"' : ''}><td><b>${n2(x)}</b></td><td>${n2(q.eeEpf)}</td><td>${n2(q.socsoEe)}</td><td>${n2(q.skbbk)}</td><td>${n2(q.eisEe)}</td><td>${n2(q.pcb)}</td>
      <td>${n2(q.deductions)}</td><td><b>${n2(q.net)}</b></td><td>${f0(q.net * 12)}</td><td class="muted">${n2(q.erEpf)}</td><td class="muted">${n2(q.employerCost)}</td><td>${n2(q.eeEpf + q.erEpf)}</td></tr>`; }).join('');
  return `
  <div class="card">
    <h2>Salary & PCB calculator</h2>
    <p class="muted">Any gross salary → exact payslip, using EPF's Third Schedule, PERKESO's SOCSO / LINDUNG 24 / EIS tables and LHDN's PCB method. Checked to the sen against real payslips.</p>
    <div class="grid">
      ${field('Gross monthly salary (RM)', 'calc.gross')}
      <label>Rules for${sel('calc.ym', [['2026-10', '2026 (YA2026 tax, LINDUNG 0.75%)'], ['2027-01', '2027 (Budget 2027 if switched on)'], ['2028-06', 'From Jun 2028 (LINDUNG 1.0%)'], ['2031-06', 'From Jun 2031 (LINDUNG 1.25%)']])}</label>
      <label>LINDUNG 24 Jam (SKBBK)${sel('settings.optOut', [['false', 'Paying (default)'], ['true', 'I opted out']])}</label>
      <label>Budget 2027 tax changes${sel('settings.b27', [['true', 'Apply'], ['false', 'Ignore']])}</label>
    </div>
    <div class="grid2">
      <div>
        <div class="kpis">${kpi('Net monthly take-home', fmt(p.net), 'good')}${kpi('Per year', fmt(p.net * 12))}</div>
        <table>
          ${line('Gross salary', fmt(g))}
          ${line('EPF (you, ' + S.settings.eeRate + '%)', fmt(-p.eeEpf))}
          ${line('SOCSO (invalidity 0.5%)', fmt(-p.socsoEe))}
          ${line('SKBBK / LINDUNG 24 Jam (injury outside work)', fmt(-p.skbbk))}
          ${line('EIS (0.2%)', fmt(-p.eisEe))}
          ${line('PCB monthly tax', fmt(-p.pcb))}
          <tr class="tot"><td>Take-home</td><td>${fmt(p.net)}</td></tr>
        </table>
      </div>
      <div>
        <h3 style="margin-top:0">What your employer pays on top</h3>
        <table>
          ${line('EPF employer (' + (g > 5000 ? 12 : 13) + '%)', fmt(p.erEpf))}${line('SOCSO employer', fmt(p.socsoEr))}${line('EIS employer', fmt(p.eisEr))}
          <tr class="tot"><td>Employer total</td><td>${fmt(p.employerCost)}</td></tr>
        </table>
        <h3>Into your EPF each month</h3>
        <table>${line('You + employer', fmt(p.eeEpf + p.erEpf))}${line('Per year', fmt((p.eeEpf + p.erEpf) * 12))}</table>
        <p class="muted">PCB assumes the same salary all year with only the individual (RM${ya >= 2027 && S.settings.b27 ? '12,000' : '9,000'}) and EPF reliefs declared to HR. Extra reliefs come back as a refund when you file.</p>
      </div>
    </div>
  </div>
  <div class="card">
    <h2>Every gross amount</h2>
    <div class="grid">${field('From (RM)', 'calc.from')}${field('To (RM)', 'calc.to')}${field('Step (RM)', 'calc.step')}</div>
    <div class="scroll"><table><tr><th>Gross</th><th>EPF</th><th>SOCSO</th><th>SKBBK</th><th>EIS</th><th>PCB</th><th>Deductions</th><th>Net / month</th><th>Net / year</th><th>EPF er</th><th>Employer total</th><th>Into EPF / month</th></tr>${rows}</table></div>
  </div>`;
}

// ---------- tab: investments & savings
function tabInvest() {
  const v = S.inv, N = Math.max(1, Math.min(40, +v.years || 1));
  const P = C.growPortfolio({ start: +v.pStart || 0, monthly: +v.pMonthly || 0, ratePct: +v.pRate || 0, years: N });
  const V = C.dailySavings({ start: +v.sStart || 0, monthly: +v.sMonthly || 0, ratePct: +v.sRate || 0, years: N, day: +v.sDay || 1 });
  const sc = S.scenarios[S.sel] || S.scenarios[0], y27 = year2027(sc), t27 = taxFor('2027', y27);
  const epfRows = runEPF(sc).rows, epfAt = yr => epfRows.find(r => r.y === yr && r.mo === 11)?.bal;
  const left = t27.cash / 12 - (+v.pMonthly || 0) - (+v.sMonthly || 0);
  const p1 = P.years[0], s1 = V.years[0];
  const yrows = P.years.map((p, i) => { const q = V.years[i], e = epfAt(p.y);
    return `<tr><td>${p.y}</td><td>${Math.floor(ageAt(p.y, 11))}</td><td>${f0(p.add)}</td><td class="good">${f0(p.gain)}</td><td>${(100 * p.gain / (p.open + p.add / 2)).toFixed(1)}%</td><td><b>${f0(p.end)}</b></td>
      <td>${f0(q.add)}</td><td class="good">${f0(q.gain)}</td><td><b>${f0(q.end)}</b></td><td><b>${f0(p.end + q.end)}</b></td><td class="muted">${e != null ? f0(e) : '–'}</td><td>${e != null ? f0(p.end + q.end + e) : '–'}</td></tr>`; }).join('');
  const mrows = P.months.slice(0, 12).map((p, i) => { const q = V.months[i];
    return `<tr><td>${MON[p.mo]} ${p.y}</td><td>${n2(p.open)}</td><td>${n2(p.add)}</td><td class="good">${n2(p.gain)}</td><td><b>${n2(p.end)}</b></td><td>${n2(q.add)}</td><td class="good">${n2(q.gain)}</td><td><b>${n2(q.end)}</b></td></tr>`; }).join('');
  const cmp = [4, 6, 8, 10, 12].map(r => { const x = C.growPortfolio({ start: +v.pStart || 0, monthly: +v.pMonthly || 0, ratePct: r, years: N }), put = (+v.pStart || 0) + (+v.pMonthly || 0) * 12 * N;
    return `<tr ${r === +v.pRate ? 'class="on"' : ''}><td>${r}% a year</td><td>${f0(x.years[0].end)}</td><td>${f0(x.years[0].gain)}</td><td><b>${f0(x.end)}</b></td><td class="good">${f0(x.end - put)}</td></tr>`; }).join('');
  const series = [
    { name: 'Investment portfolio', c: COLORS[0], pts: [[ageAt(2027, 0), +v.pStart || 0], ...P.years.map(p => [ageAt(p.y, 11) + 1 / 12, p.end])] },
    { name: 'Savings (daily interest)', c: COLORS[1], pts: [[ageAt(2027, 0), +v.sStart || 0], ...V.years.map(p => [ageAt(p.y, 11) + 1 / 12, p.end])] },
    { name: 'Total', c: COLORS[3], w: 3, pts: [[ageAt(2027, 0), (+v.pStart || 0) + (+v.sStart || 0)], ...P.years.map((p, i) => [ageAt(p.y, 11) + 1 / 12, p.end + V.years[i].end])] },
  ];
  return `
  <div class="card">
    <h2>Investments & savings from January 2027</h2>
    <div class="grid2">
      <div><h3 style="margin-top:0">Investment portfolio</h3><div class="grid">
        ${field('Portfolio at start of 2027 (RM)', 'inv.pStart')}${field('Add each month (RM)', 'inv.pMonthly')}${field('Expected return % a year', 'inv.pRate')}</div></div>
      <div><h3 style="margin-top:0">Savings (Versa or similar)</h3><div class="grid">
        ${field('Savings at start (RM)', 'inv.sStart')}${field('Deposit each month (RM)', 'inv.sMonthly')}${field('Rate % a year (daily interest)', 'inv.sRate')}${field('Deposit on day of month', 'inv.sDay')}</div></div>
    </div>
    <div class="grid">${field('Years to project', 'inv.years')}</div>
    <div class="kpis">
      ${kpi('Portfolio, end of 2027', fmt(p1.end))}${kpi('Portfolio return in 2027', fmt(p1.gain), 'good')}
      ${kpi('Savings, end of 2027', fmt(s1.end))}${kpi('Savings interest in 2027', fmt(s1.gain), 'good')}
      ${kpi('Total, end of 2027', fmt(p1.end + s1.end))}
      ${kpi('Left to spend each month after investing & saving', fmt(left), left < 0 ? 'bad' : '')}
    </div>
    <p class="muted">"Left to spend" = your 2027 monthly income from all sources (${esc(sc.name)}, ${fmt(t27.cash / 12)}) minus ${fmt(+v.pMonthly || 0)} invested and ${fmt(+v.sMonthly || 0)} saved. The portfolio grows monthly at the yearly rate, with top-ups at the end of each month. Savings earn rate ÷ 365 on each day's balance, added daily, like Versa.</p>
    <div class="note">Versa's rate comes from a money market fund. It moves with the market and isn't guaranteed, and it isn't PIDM-protected like a bank deposit. Money market fund returns are generally tax-free for individuals. The portfolio return is just an assumption: real returns go up and down from year to year, and you'll owe tax on any dividends above RM100k.</div>
  </div>

  <div class="card">
    <h2>Growth by year</h2>
    ${chart(series, [])}
    <div class="scroll" style="margin-top:14px"><table><tr><th>Year</th><th>Age</th><th>Portfolio added</th><th>Portfolio return</th><th>Return on money</th><th>Portfolio end</th><th>Savings added</th><th>Interest</th><th>Savings end</th><th>Portfolio + savings</th><th>EPF (${esc(sc.name)})</th><th>Total incl. EPF</th></tr>${yrows}</table></div>
  </div>

  <div class="card">
    <h2>2027 month by month</h2>
    <div class="scroll"><table><tr><th>Month</th><th>Portfolio start</th><th>Added</th><th>Return</th><th>Portfolio end</th><th>Savings deposit</th><th>Interest (daily)</th><th>Savings end</th></tr>${mrows}</table></div>
  </div>

  <div class="card">
    <h2>What different returns would give</h2>
    <table><tr><th>Return</th><th>End of 2027</th><th>Return in 2027</th><th>After ${N} years</th><th>Total profit over ${N} years</th></tr>${cmp}</table>
  </div>`;
}

// ---------- tab: 2027 ----------
function tab2027() {
  const sc = S.scenarios[S.sel] || S.scenarios[0], y = year2027(sc), t = taxFor('2027', y), F = t.full;
  const mrows = y.months.map((r, i) => `<tr><td>${MON[i]} 2027</td><td>${n2(r.gross)}</td><td>${n2(r.eeEpf)}</td><td>${n2(r.socsoEe)}</td><td>${n2(r.eisEe)}</td>
    <td>${n2(r.skbbk)}</td><td>${n2(r.pcb)}</td><td><b>${n2(r.net)}</b></td><td class="muted">${n2(r.erEpf)}</td><td class="muted">${n2(r.socsoEr)}</td><td class="muted">${n2(r.eisEr)}</td></tr>`).join('');
  const cmp = S.scenarios.map((s, i) => {
    const yy = year2027(s), tt = taxFor('2027', yy);
    return `<tr ${i === +S.sel ? 'class="on"' : ''}><td><i style="display:inline-block;width:10px;height:10px;background:${COLORS[i % 8]};border-radius:50%"></i> ${esc(s.name)}</td>
      <td>${f0(yy.gross)}</td><td>${f0(yy.net)}</td><td>${f0(yy.ee + yy.er)}</td><td>${f0(yy.pcb)}</td><td>${f0(tt.due)}</td>
      <td class="${tt.full.balance < 0 ? 'good' : 'bad'}">${tt.full.balance < 0 ? 'refund ' : 'pay '}${f0(Math.abs(tt.full.balance))}</td><td><b>${f0(tt.cash / 12)}</b></td></tr>`;
  }).join('');
  return `
  <div class="card">
    <h2>2027 salary scenario ${sel('sel', S.scenarios.map((s, i) => [i, esc(s.name)]))}</h2>
    <div class="kpis">
      ${kpi('Average monthly income, all sources, after all tax', fmt(t.cash / 12), 'good')}
      ${kpi('Salary take-home / month (avg)', fmt(y.net / 12))}
      ${kpi('Side income / month (before tax)', fmt(t.sideCash / 12))}
      ${kpi('Dividends / month', fmt((sideFor('2027')?.div ?? (+S.tax[2027].div || 0)) / 12))}
      ${kpi('Total cash for 2027', fmt(t.cash))}
      ${kpi(F.balance < 0 ? 'Refund in 2028' : 'Tax to pay in 2028', fmt(Math.abs(F.balance)), F.balance < 0 ? 'good' : 'bad')}
    </div>
    <p class="muted">"All sources" = salary + side income + dividends − EPF, SOCSO, EIS, SKBBK − the full year's tax bill. Your PCB is part of that tax bill, so the balance you settle when you file is already counted here.</p>
    <h3>Compare all scenarios for 2027</h3>
    <div style="overflow-x:auto"><table><tr><th>Scenario</th><th>Gross</th><th>Salary take-home</th><th>EPF in (you + er)</th><th>PCB deducted</th><th>Total tax bill</th><th>When you file</th><th>Monthly, all sources</th></tr>${cmp}</table></div>
  </div>

  <div class="card">
    <h2>Month by month: ${esc(sc.name)}</h2>
    <div class="scroll"><table><tr><th>Month</th><th>Gross</th><th>EPF</th><th>SOCSO</th><th>EIS</th><th>SKBBK</th><th>PCB</th><th>Net pay</th><th>EPF er</th><th>SOCSO er</th><th>EIS er</th></tr>${mrows}
      <tr class="tot"><td>2027</td><td>${n2(y.gross)}</td><td>${n2(y.ee)}</td><td>${n2(y.so)}</td><td>${n2(y.ei)}</td><td>${n2(y.sk)}</td><td>${n2(y.pcb)}</td><td>${n2(y.net)}</td><td>${n2(y.er)}</td><td></td><td></td></tr></table></div>
    <div class="grid">
      <label>Budget 2027 tax changes${sel('settings.b27', [['true', 'Apply (RM12k relief, 18%/24% bands)'], ['false', 'Ignore (old YA2026 rules)']])}</label>
      <label>LINDUNG 24 Jam (SKBBK)${sel('settings.optOut', [['false', 'Paying (default)'], ['true', 'I opted out']])}</label>
    </div>
    <p class="muted">Every deduction now follows the official tables: PERKESO's SOCSO/LINDUNG/EIS bands and LHDN's PCB method. With Budget 2027 applied, 2027 PCB is lower than under the 2026 rules, because the RM12,000 relief should reach the PCB schedule once the Finance Act passes.</p>
  </div>

  <div class="card">
    <h2>Side income, dividends & your 2027 tax return</h2>
    ${taxPanel('2027', y)}
    <h3>How to file on top of your salary</h3>
    <ul class="tight">
      <li><b>Second job (employment income):</b> add it to your salary on <b>Form BE</b>. You get an EA form from each employer, and each one deducts its own PCB. Reliefs are claimed once on the combined income.</li>
      <li><b>Sole prop / freelance (business income):</b> register with SSM, keep receipts, and file <b>Form B</b> instead of BE (due 30 June; it covers both your salary and the business). Only profit (income − expenses) is taxed, and it stacks on your salary at your top rate. LHDN may later ask for instalments (CP500). E-invoicing exempts businesses with turnover below RM1 million.</li>
      <li><b>Dividends from your Sdn Bhd:</b> single-tier dividends are tax-free up to RM100k a year; above that you pay <b>2%</b> on the excess through your return (nothing is withheld). Dividends only come from the company's taxed retained profits. They don't count for EPF, PCB or reliefs.</li>
      <li>Your salary already has PCB taken off. Extra tax from side or business income is due when you file, so set aside about <b>${f0(t.extraTax / 12)}/month</b> for it.</li>
    </ul>
  </div>`;
}

function tabEPF() {
  const st = epfSettings(), real = v => realNow(v, monthsTo(OUT_AGE));
  const res = S.scenarios.map(sc => runEPF(sc));
  const tier = v => v >= 1.3e6 ? '<span class="good">Enhanced</span>' : v >= 650000 ? '<span class="good">Adequate</span>' : v >= 390000 ? 'Basic' : '<span class="bad">Below Basic</span>';
  const box = (i, k, l) => `<td data-l="${l}">${inp(`scenarios.${i}.${k}`, { attr: `aria-label="${l}"` })}</td>`;
  const scRows = S.scenarios.map((sc, i) => `<tr class="${i === +S.sel ? 'on' : ''}"><td><i class="dot" style="background:${COLORS[i % 8]}"></i><b data-planname="${i}">${esc(sc.name)}</b></td>${box(i, 'start', 'Starting gross')}${box(i, 'bump', 'Raised to')}${box(i, 'bumpAfter', 'After how many months')}${box(i, 'bump2', 'Raised again to')}${box(i, 'bump2After', 'After more months')}${box(i, 'growth', 'Raise % a year')}${box(i, 'cap', 'Stop raises at')}
      <td><button type="button" class="x" data-act="delsc" data-i="${i}" aria-label="Delete ${esc(sc.name)}">✕</button></td></tr>`).join('');
  const out = res.map((r, i) => { const now = real(r.final);
    return `<tr ${i === +S.sel ? 'class="on"' : ''}><td>${esc(S.scenarios[i].name)}</td><td><b>${f0(r.final)}</b></td><td><b>${f0(now)}</b></td><td>${f0(r.tEe)}</td><td>${f0(r.tEr)}</td><td>${f0(r.tDiv)}</td><td>${f0(r.tWd)}</td><td>${tier(now)}<small>Persaraan only: ${tier(now * (r.snap.share ?? .75))}</small></td></tr>`; }).join('');
  const series = res.map((r, i) => ({ name: S.scenarios[i].name, c: COLORS[i % 8], w: i === +S.sel ? 3.5 : 2,
    pts: [[ageAt(st.startYear, st.startMonth), st.open.p + st.open.s + st.open.f], ...r.rows.filter(x => x.mo === 11 || x === r.rows.at(-1)).map(x => [x.age + 1 / 12, x === r.rows.at(-1) ? r.final : x.bal])] }));      // the last point includes the dividend earned since December

  const R = res[+S.sel] || res[0];
  let detail;
  if (S.detail === 'monthly') {
    detail = R.rows.map(x => `<tr><td>${MON[x.mo]} ${x.y}</td><td>${Math.floor(x.age)}</td><td>${n2(x.gross)}${x.bonus ? ' +' + n2(x.bonus) : ''}</td><td>${n2(x.ee)}</td><td>${n2(x.er)}</td>
      <td>${n2(x.ee + x.er)}</td><td>${x.wd ? n2(-x.wd) : ''}</td><td>${x.div ? n2(x.div) : ''}</td><td>${n2(x.P)}</td><td>${n2(x.S)}</td><td>${n2(x.F)}</td><td>${n2(x.A55)}</td><td>${n2(x.EM)}</td><td><b>${n2(x.bal)}</b></td></tr>`).join('');
  } else {
    const byY = {}; R.rows.forEach(x => (byY[x.y] ??= []).push(x));
    detail = Object.entries(byY).map(([yr, xs]) => { const l = xs.at(-1);
      // the year the forecast starts in: add what the KWSP statement already shows for it, so the row covers the whole year
      const past = +yr === st.startYear ? epfLedger(S).find(q => q.year === yr)?.items || [] : [], pay = S.payslips.filter(r => r.m.startsWith(yr)), gross = past.length && pay.length ? sum(pay, r => +r.basic + +(r.other || 0)) / pay.length : sum(xs, 'gross') / xs.length;
      const ee = sum(xs, 'ee') + sum(past, 'ee'), er = sum(xs, 'er') + sum(past, 'er'), out = sum(xs, 'wd') - sum(past.filter(q => q.kind === 'out'), 'net');
      return `<tr><td>${yr}${past.length ? '*' : ''}</td><td>${Math.floor(l.age)}</td><td>${n2(gross)}</td><td>${n2(ee)}</td><td>${n2(er)}</td>
      <td>${n2(ee + er)}</td><td>${n2(-out)}</td><td>${n2(sum(xs, 'div'))}</td><td>${n2(l.P)}</td><td>${n2(l.S)}</td><td>${n2(l.F)}</td><td>${n2(l.A55)}</td><td>${n2(l.EM)}</td><td><b>${n2(l.bal)}</b></td></tr>`; }).join('');
  }
  return `
  <div class="card">
    <h2>Assumptions</h2>
    <div class="grid">
      <label>Date of birth<input type="date" data-p="settings.dob" value="${S.settings.dob}"></label>
      ${field('EPF dividend % a year (2024: 6.30, 2025: 6.15)', 'settings.divRate')}
      <label>Last working age (you work to December of that year${+S.settings.workUntil ? ', ' + (+dobOf().slice(0, 4) + +S.settings.workUntil) : ''})${inp('settings.workUntil')}</label>
      <label>Full withdrawal<input value="December ${outYear()}, at 55" readonly></label>
      ${field('Your EPF rate % (11, or more if you top up)', 'settings.eeRate')}
      ${field('Bonus months each December', 'settings.bonusMonths')}
      ${field('Fleksibel withdrawal each month (RM)', 'settings.flexWd')}
      ${field('Inflation % (for today\'s-money value)', 'settings.inflation')}
    </div>
    <p class="muted">Starts from your latest EPF balance (${fmt(st.open.p + st.open.s + st.open.f)}) and adds each month's contribution not yet in it. Dividends earned before that balance date are left out until you record the credited balance.
      Employer pays 13% on wages up to RM5,000 and 12% above that. From age 60, only the employer pays (4%).</p>
    <div class="note"><b>Full withdrawal at 55.</b> Under current rules Persaraan, Sejahtera and Fleksibel merge into Akaun 55 on your 55th birthday, and you can take all of it. This plan leaves it in until December ${outYear()} so it earns the whole year's dividend. Money paid in after 55 would go to Akaun Emas, which stays locked until 60.</div>
  </div>

  <div class="card">
    <h2>Salary scenarios <span class="muted">(also used by the forecasts and the car page)</span></h2>
    <form data-save="plans" novalidate><div class="scrollx"><table class="plans"><tr><th>Plan (named from its numbers)</th><th>Starting gross</th><th>Raised to</th><th>After months</th><th>Raised again to</th><th>After more months</th><th>Raise % a year</th><th>Stop raises at</th><th></th></tr>${scRows}</table></div>${saveBar('plans')}</form><p class="muted">To remove a plan, use ✕ or clear its starting gross and save.</p>
    <p><button class="btn" data-act="addsc">+ Add scenario</button> <span class="muted">Raises apply every January from 2028. Set "Raise %" to 0 for no raises. The cap stops raises once the salary reaches it (e.g. RM10,000).</span></p>
  </div>

  <div class="card">
    <h2>EPF balance by age</h2>
    ${chart(series, [+S.settings.workUntil])}
    <h3>What you take out in December ${outYear()}</h3>
    <p class="muted">At 55, after the whole ${outYear()} dividend. KWSP usually credits a year's dividend around March of the next year, so withdraw once it is in.</p>
    <div style="overflow-x:auto"><table class="res"><tr><th>Plan</th><th>You withdraw</th><th>In today's money</th><th>You add</th><th>Employer adds</th><th>Dividends</th><th>Withdrawn before</th><th>KWSP tier*</th></tr>${out}</table></div>
    <p class="muted">*KWSP's savings tiers: <b>Basic RM390,000</b>, <b>Adequate RM650,000</b>, <b>Enhanced RM1,300,000</b>. They are in today's prices, so your balance is first turned into today's money at ${S.settings.inflation}% inflation. KWSP sets them for age 60 and counts only Akaun Persaraan, shown in small text.</p>
  </div>

  <div class="card">
    <h2>Contributions in detail: ${sel('sel', S.scenarios.map((s, i) => [i, esc(s.name)]))} ${sel('detail', [['yearly', 'By year'], ['monthly', 'By month']])}</h2>
    <div class="scroll"><table><tr><th>${S.detail === 'monthly' ? 'Month' : 'Year'}</th><th>Age</th><th>${S.detail === 'monthly' ? 'Gross' : 'Avg gross'}</th><th>You</th><th>Employer</th><th>Total in</th><th>Withdrawn</th><th>Dividend</th>
      <th>Persaraan</th><th>Sejahtera</th><th>Fleksibel</th><th>Akaun 55</th><th>Akaun Emas</th><th>Balance</th></tr>${detail}</table></div>
    <p class="muted">Age is how old you are at the end of each ${S.detail === 'monthly' ? 'month' : 'year'}. ${S.detail !== 'monthly' && epfLedger(S).some(q => +q.year === st.startYear) ? `*${st.startYear} combines your KWSP statement with the months still to come. Its dividend counts only from your last statement; KWSP pays the full ${st.startYear} dividend in early ${st.startYear + 1}, and your next statement will show it.` : ''}</p>
  </div>`;
}

// ---------- tab: car ----------
function tabCar() {
  const c = S.car, sc = S.scenarios[S.sel] || S.scenarios[0], y = year2027(sc), t = taxFor('2027', y);
  const income = c.basis === 'salary' ? y.net / 12 : t.cash / 12;
  const maxPay = income * (+c.pct || 0) / 100, down = +c.down || 0, eir = +c.eir || 0, flat = c.rateType === 'flat', fr = +c.flat || 0;
  const payOf = (loan, yrs) => flat ? C.flatInstalment(loan, fr, yrs) : C.instalment(loan, eir, yrs);
  const loanOf = (pay, yrs) => flat ? pay * yrs * 12 / (1 + fr / 100 * yrs) : C.maxLoan(pay, eir, yrs);
  const other = (loan, yrs, int) => flat ? C.flatToEir(fr, yrs).toFixed(2) + '% EIR' : (loan ? (100 * int / loan / yrs).toFixed(2) : 0) + '% flat';
  const priceCapByMargin = (+c.margin || 0) < 100 ? down / (1 - (+c.margin || 0) / 100) : Infinity;
  const afford = [5, 7, 9].map(yrs => {
    let loan = loanOf(maxPay, yrs), price = loan + down;
    const capped = price > priceCapByMargin; if (capped) { price = priceCapByMargin; loan = price - down; }
    const pay = payOf(loan, yrs), int = pay * yrs * 12 - loan;
    return `<tr><td>${yrs} years</td><td>${fmt(pay)}</td><td>${f0(loan)}</td><td><b>${f0(price)}</b>${capped ? ' <span class="muted">(capped by the margin)</span>' : ''}</td><td>${f0(int)}</td><td>${other(loan, yrs, int)}</td></tr>`;
  }).join('');
  const loan = Math.max(0, (+c.price || 0) - down);
  const check = [5, 7, 9].map(yrs => {
    const pay = payOf(loan, yrs), int = pay * yrs * 12 - loan, pct = 100 * pay / income, all = 100 * (pay + +c.running) / income;
    return `<tr><td>${yrs} years</td><td><b>${fmt(pay)}</b></td><td class="${pct > +c.pct ? 'bad' : 'good'}">${pct.toFixed(1)}%</td><td>${all.toFixed(1)}%</td><td>${f0(int)}</td><td>${f0(pay * yrs * 12 + down)}</td><td>${other(loan, yrs, int)}</td></tr>`;
  }).join('');
  const marginOk = loan <= (+c.price || 0) * (+c.margin || 0) / 100;
  return `
  <div class="card">
    <h2>What car can I afford?</h2>
    <div class="grid">
      ${field('Down payment (RM)', 'car.down')}
      <label>Loan type${sel('car.rateType', [['eir', 'Reducing balance (new rules, EIR)'], ['flat', 'Flat rate (old method)']])}</label>
      ${flat ? field('Flat rate % a year', 'car.flat') : field('EIR % a year (reducing balance)', 'car.eir')}
      ${field('Car instalment as % of monthly income', 'car.pct')}
      <label>Income to use${sel('car.basis', [['salary', 'Salary take-home only'], ['all', 'All sources (salary + side + dividends)']])}</label>
      ${field('Highest loan the bank gives (% of price)', 'car.margin')}
      ${field('Running costs / month (insurance, road tax, petrol, parking, service)', 'car.running')}
      <label>Salary scenario${sel('sel', S.scenarios.map((s, i) => [i, esc(s.name)]))}</label>
    </div>
    <div class="kpis">${kpi('Monthly income used (2027 average)', fmt(income))}${kpi(`Highest instalment (${c.pct}%)`, fmt(maxPay), 'good')}</div>
    <table><tr><th>Loan length</th><th>Monthly instalment</th><th>Highest loan</th><th>Highest car price</th><th>Total interest</th><th>${flat ? 'Same as EIR of' : 'Same as flat rate of'}</th></tr>${afford}</table>
    <div class="note">Since 1 June 2026 (Hire-Purchase (Amendment) Act 2026), new car loans charge interest on the <b>reducing balance</b> and quote an EIR. The old flat rate and Rule of 78 are gone, so settling early now saves real interest.
      Banks have until <b>31 March 2027</b> to switch, so ask which method your agreement uses. Example: a 3% flat rate over 7 years costs about the same as 5.57% EIR, and new-car EIRs seen in 2026 run around 4.3–4.5%. Used cars cost more. The legal minimum down payment is 10%.</div>
    <div class="note warn">Banks look at your <b>debt service ratio</b>: all monthly loan payments ÷ net income, usually 60–70% at most. They usually count salary from EA forms and payslips. Business and dividend income usually needs 2 years of Form B and bank statements before they count it. "Salary take-home only" is the safer setting for a loan approval.
      A common rule of thumb: keep the instalment under 15–20% of take-home pay and the car's total cost (instalment + running) under about 30%.</div>
  </div>

  <div class="card">
    <h2>Check a specific car</h2>
    <div class="grid">${field('Car price (RM, on-the-road)', 'car.price')}</div>
    <p class="muted">Loan amount: <b>${f0(loan)}</b> (${(+c.price ? 100 * loan / +c.price : 0).toFixed(0)}% of the price) ${marginOk ? '' : '<span class="bad">— more than the bank\'s highest loan: you need a bigger down payment</span>'}</p>
    <table><tr><th>Loan length</th><th>Monthly instalment</th><th>% of income</th><th>Incl. running costs</th><th>Total interest</th><th>Total cost of the car</th><th>${flat ? 'Same as EIR of' : 'Same as flat rate of'}</th></tr>${check}</table>
  </div>`;
}
