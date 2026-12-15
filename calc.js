// Pure maths for the money planner. Checked against real payslips and money.com.my (Dec 2026).
const TBL = typeof module !== 'undefined' ? require('./tables.js') : { SOCSO_TABLE, EIS_TABLE };
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const ceil05 = x => Math.ceil(Math.round(x * 1e6) / 1e6 * 20) / 20;      // LHDN rounds PCB up to the next 5 sen

// Resident rates. YA2027 = Budget 2027 (announced): 18% / 24% middle bands, 30% above RM1m, RM12k individual relief.
const BRACKETS = {
  old: [[5000, 0], [20000, .01], [35000, .03], [50000, .06], [70000, .11], [100000, .19], [400000, .25], [600000, .26], [2000000, .28], [Infinity, .30]],
  b27: [[5000, 0], [20000, .01], [35000, .03], [50000, .06], [70000, .11], [100000, .18], [150000, .24], [400000, .25], [600000, .26], [1000000, .28], [Infinity, .30]],
};
const useB27 = (ya, b27 = true) => b27 && ya >= 2027;
const indivRelief = (ya, b27) => useB27(ya, b27) ? 12000 : 9000;

function incomeTax(ci, ya = 2026, b27 = true) { return r2(taxRaw(ci, ya, b27)); }
function taxRaw(ci, ya, b27) {
  let t = 0, prev = 0;
  for (const [top, rate] of BRACKETS[useB27(ya, b27) ? 'b27' : 'old']) { if (ci > prev) t += (Math.min(ci, top) - prev) * rate; prev = top; }
  return ci <= 35000 ? Math.max(0, t - 400) : t;       // RM400 individual rebate
}

// EPF Third Schedule: contribution on the top of the wage band, rounded up to the next ringgit.
function epfBase(w) {
  if (w <= 0) return 0;
  if (w > 20000) return w;
  const band = w > 5000 ? 100 : 20;
  return Math.ceil(w / band - 1e-9) * band;
}
function epf(w, age = 30, eeRate = 11) {
  const b = epfBase(w);
  if (age >= 60) return { ee: 0, er: Math.ceil(b * 0.04 - 1e-9) };
  return { ee: Math.ceil(b * eeRate / 100 - 1e-9), er: Math.ceil(b * (w > 5000 ? 0.12 : 0.13) - 1e-9) };
}

// SOCSO = invalidity 0.5% + LINDUNG 24 Jam ("SKBBK" on your payslip). PERKESO's table in the First Phase
// (Jun 2026 - May 2028); after that the LINDUNG share steps up and is estimated as a % (as money.com.my does).
// EIS 0.2% from PERKESO's table. Wage ceiling RM6,000.
const LINDUNG_PHASES = [['2026-06', .0075], ['2028-06', .01], ['2031-06', .0125]];
function socsoEis(w, age = 30, opt = {}) {
  const ym = opt.ym || '2027-01', out = !!opt.optOut;
  const zero = { socsoEe: 0, lindung: 0, socsoEr: 0, eisEe: 0, eisEr: 0 };
  if (w <= 0) return zero;
  const cw = Math.min(w, 6000);
  const rate = ym < '2026-06' ? 0 : LINDUNG_PHASES.filter(([d]) => ym >= d).at(-1)[1];
  const row = TBL.SOCSO_TABLE.find(r => r[0] >= cw);
  let inv, lin;
  if (rate === .0075 || rate === 0) { inv = row[2]; lin = rate ? row[3] : 0; }
  else { inv = r2(cw * .005); lin = r2(cw * rate); }
  const eis = age >= 60 ? 0 : TBL.EIS_TABLE.find(r => r[0] >= cw)[1];
  if (age >= 60) return { ...zero, lindung: out ? 0 : lin, socsoEr: row[4] };
  return { socsoEe: inv, lindung: out ? 0 : lin, socsoEr: row[1], eisEe: eis, eisEr: eis };
}

// PCB: LHDN's computerised MTD for a steady monthly salary. EPF relief split K1 + K2 x 11 with K2 cut to
// the sen, result rounded up to 5 sen. Matches real 2026 payslips to the sen.
function pcb(gross, eeEpf, ya = 2026, b27 = true) {
  const k = eeEpf * 12 <= 4000 ? eeEpf * 12 : eeEpf + Math.floor((4000 - eeEpf) / 11 * 100) / 100 * 11;
  const p = Math.max(0, gross * 12 - indivRelief(ya, b27) - k);
  return ceil05(taxRaw(p, ya, b27) / 12);   // unrounded: LHDN keeps the fraction, then rounds up
}

function payslip(gross, opt = {}) {
  const age = opt.age ?? 30, ym = opt.ym || '2027-01', ya = +ym.slice(0, 4);
  const e = epf(gross, age, opt.eeRate ?? 11), s = socsoEis(gross, age, opt);
  const tax = opt.pcb ?? pcb(gross, e.ee, ya, opt.b27 ?? true);
  const ded = e.ee + s.socsoEe + s.lindung + s.eisEe + tax;
  return { gross, eeEpf: e.ee, erEpf: e.er, socsoEe: s.socsoEe, socsoEr: s.socsoEr, eisEe: s.eisEe, eisEr: s.eisEr,
    skbbk: s.lindung, pcb: tax, deductions: r2(ded), net: r2(gross - ded), employerCost: r2(e.er + s.socsoEr + s.eisEr) };
}

// Annual tax return. Single-tier dividends are exempt; 2% applies only above RM100k (YA2025+).
const RELIEFS = [
  ['lifestyle', 'Lifestyle (books, phone, PC, internet, courses; AI subscriptions from 2027)', 2500],
  ['sports', 'Sports equipment, facilities, training', 1000],
  ['medIns', 'Education & medical insurance', 4000],
  ['life', 'Life insurance / takaful', 3000],
  ['prs', 'PRS / deferred annuity', 3000],
  ['sspn', 'SSPN net deposit', 8000],
  ['medical', 'Own medical expenses (incl. check-ups)', 10000],
  ['parents', 'Parents medical / care', 8000],
  ['homeLoan', 'First-home loan interest (S&P 2025–2027)', 7000],
  ['other', 'Any other relief you are sure of', 1e9],
];
function taxYear(o) {
  const ya = o.ya ?? 2026, b27 = o.b27 ?? true;
  const biz = Math.max(0, (o.bizRevenue || 0) - (o.bizExpenses || 0));
  const total = (o.employment || 0) + (o.sideEmployment || 0) + biz;
  const rel = o.reliefs || {};
  const reliefs = {
    individual: indivRelief(ya, b27),
    epf: Math.min(4000, o.epfEe || 0),
    life: Math.min(3000, +rel.life || 0, Math.max(0, 7000 - Math.min(4000, o.epfEe || 0))),
    socsoEis: Math.min(350, o.socsoEis || 0),
    lindung: useB27(ya, b27) ? Math.min(150, o.lindung || 0) : 0,     // Budget 2027: extra RM150 for LINDUNG 24
  };
  for (const [k, , cap] of RELIEFS) if (k !== 'life') reliefs[k] = Math.min(cap, +rel[k] || 0);
  const reliefTotal = Object.values(reliefs).reduce((a, b) => a + b, 0);
  const chargeable = Math.max(0, total - reliefTotal);
  const tax = incomeTax(chargeable, ya, b27);
  const divTax = r2(0.02 * Math.max(0, (o.dividends || 0) - 100000));
  const paid = (o.pcbPaid || 0) + (o.otherPcb || 0);
  const balance = r2(tax + divTax - paid);                  // >0 pay, <0 refund
  return { biz, total, reliefs, reliefTotal, chargeable, tax, divTax, paid, balance, form: biz > 0 ? 'B' : 'BE' };
}

// Salary for month m (0 = first month of the projection). Raise each 12 months, capped.
function wageAt(sc, m) {
  const set = (v, after) => +v > 0 && after !== '' && after != null;
  const one = set(sc.bump, sc.bumpAfter), two = one && set(sc.bump2, sc.bump2After);   // the second raise counts its months from the first
  const base = two && m >= +sc.bumpAfter + +sc.bump2After ? +sc.bump2 : one && m >= +sc.bumpAfter ? +sc.bump : +sc.start;
  const w = base * Math.pow(1 + (+sc.growth || 0) / 100, Math.floor(m / 12));
  return r2(+sc.cap ? Math.min(w, Math.max(+sc.cap, base)) : w);
}

// Month-by-month EPF projection. Dividend accrues monthly, credited each December.
// Before 55: 75/15/10 split, Fleksibel withdrawals. At 55: all into Akaun 55; later money into Akaun Emas, merged at 60.
function projectEPF(sc, s) {
  const [by, bmo] = s.dob.split('-').map(Number);
  let P = s.open.p, S = s.open.s, F = s.open.f, A55 = 0, EM = 0, acc = 0;
  let tEe = 0, tEr = 0, tDiv = 0, tWd = 0;
  const rows = [], snap = {};
  const total = () => P + S + F + A55 + EM;
  for (let m = 0; ; m++) {
    const k = m + (s.startMonth || 0), y = s.startYear + Math.floor(k / 12), mo = k % 12;
    const ageM = (y - by) * 12 + (mo + 1 - bmo);
    if (y > by + s.endAge) break;                          // runs to December of that year, with the year's dividend in
    if (ageM === 55 * 12) { snap.share = P + S + F ? P / (P + S + F) : .75; A55 = P + S + F; P = S = F = 0; }
    if (ageM === 60 * 12) { A55 += EM; EM = 0; }
    const age = ageM / 12, working = y <= by + s.workUntil;      // the whole of the year you turn that age, then retired from January
    const gross = working ? (s.wage ? s.wage(y, mo) : wageAt(sc, m)) : 0;
    const bonus = working && mo === 11 ? gross * (s.bonusMonths || 0) : 0;
    const c = epf(gross + bonus, age, s.eeRate);
    const t = c.ee + c.er;
    let wd = 0;
    if (age < 55) {
      P += t * .75; S += t * .15; F += t * .10;
      wd = Math.min(s.flexWd || 0, F); F -= wd;
    } else EM += t;
    acc += total() * s.divRate / 100 / 12;
    let div = 0;
    if (mo === 11) {
      div = acc; const tot = total();
      if (tot > 0) { const k = 1 + acc / tot; P *= k; S *= k; F *= k; A55 *= k; EM *= k; }
      acc = 0;
    }
    tEe += c.ee; tEr += c.er; tDiv += div; tWd += wd;
    if (mo === 11 && (y === by + 55 || y === by + 60)) snap[y - by] = total();
    rows.push({ y, mo, age, gross, bonus, ee: c.ee, er: c.er, wd, div, P, S, F, A55, EM, bal: total() });
  }
  const final = total() + acc;
  tDiv += acc;
  return { rows, final, snap, tEe, tEr, tDiv, tWd, years: rows.length / 12 };
}

// Car loans. Reducing balance (EIR) is required for new agreements from June 2026 (banks have until 31 Mar 2027).
function instalment(loan, eirPct, years) {
  const r = eirPct / 100 / 12, n = years * 12;
  return r === 0 ? loan / n : loan * r / (1 - Math.pow(1 + r, -n));
}
function maxLoan(pay, eirPct, years) {
  const r = eirPct / 100 / 12, n = years * 12;
  return r === 0 ? pay * n : pay * (1 - Math.pow(1 + r, -n)) / r;
}
const flatInstalment = (loan, flatPct, years) => loan * (1 + flatPct / 100 * years) / (years * 12);
// EIR that costs the same as a flat rate (bisection on the instalment).
function flatToEir(flatPct, years) {
  const target = flatInstalment(1, flatPct, years);
  let lo = 0, hi = 60;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; instalment(1, mid, years) > target ? hi = mid : lo = mid; }
  return (lo + hi) / 2;
}


// Investment portfolio: monthly compounding at the yearly return, top-up at the end of each month.
function growPortfolio({ start, monthly, ratePct, years, startYear = 2027 }) {
  const m = Math.pow(1 + ratePct / 100, 1 / 12) - 1, months = [], yearsOut = [];
  let bal = start;
  for (let i = 0; i < years * 12; i++) {
    const open = bal, gain = bal * m;
    bal += gain + monthly;
    months.push({ y: startYear + Math.floor(i / 12), mo: i % 12, open, add: monthly, gain, end: bal });
  }
  for (let y = 0; y < years; y++) {
    const ms = months.slice(y * 12, y * 12 + 12);
    yearsOut.push({ y: startYear + y, open: ms[0].open, add: monthly * 12, gain: ms.reduce((a, r) => a + r.gain, 0), end: ms[11].end });
  }
  return { months, years: yearsOut, end: bal };
}

// Savings with daily interest (e.g. Versa): interest = balance x rate / 365 each day, added daily.
// Deposit lands on `day` of each month (or the month's last day if shorter).
function dailySavings({ start, monthly, ratePct, years, startYear = 2027, day = 1 }) {
  const months = [], yearsOut = [], d = ratePct / 100 / 365;
  let bal = start;
  for (let i = 0; i < years * 12; i++) {
    const y = startYear + Math.floor(i / 12), mo = i % 12, dim = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    const open = bal; let interest = 0;
    for (let dd = 1; dd <= dim; dd++) {
      if (dd === Math.min(day, dim)) bal += monthly;
      const it = bal * d; interest += it; bal += it;
    }
    months.push({ y, mo, open, add: monthly, gain: interest, end: bal });
  }
  for (let k = 0; k < years; k++) {
    const ms = months.slice(k * 12, k * 12 + 12);
    yearsOut.push({ y: startYear + k, open: ms[0].open, add: monthly * 12, gain: ms.reduce((a, r) => a + r.gain, 0), end: ms[11].end });
  }
  return { months, years: yearsOut, end: bal };
}

// A tracked account month by month. series[0] = latest recorded balance; series[i] = end of the i-th month after `from`.
// Records dated after `from` are plans: the balance is set to them when their month arrives.
// Investments compound monthly with the top-up at month end; savings earn daily with the deposit on the 1st.
function latestBalance(acc, date) {
  return acc.balances.filter(b => b.d && b.d <= date && b.v !== '').sort((a, b) => a.d.localeCompare(b.d)).at(-1) || null;
}
function projectAccount(acc, from, months, monthly = +acc.monthly || 0) {
  const real = latestBalance(acc, from), plans = acc.balances.filter(b => b.d > from && b.v !== '' && !(real && b.src === 'Plan'))   // a starting plan steps aside once a real balance exists
    .sort((a, b) => a.d.localeCompare(b.d));
  const [fy, fm] = from.split('-').map(Number), rate = +acc.rate || 0, out = [+(real?.v ?? 0)];
  let bal = out[0];
  for (let i = 1; i <= months; i++) {
    const k = fm - 1 + i, y = fy + Math.floor(k / 12), mo = k % 12, ym = `${y}-${String(mo + 1).padStart(2, '0')}`;
    while (plans.length && plans[0].d.slice(0, 7) <= ym) bal = +plans.shift().v;
    const add = !acc.start || ym >= acc.start ? monthly : 0;
    if (acc.type === 'invest') bal = bal * Math.pow(1 + rate / 100, 1 / 12) + add;
    else { bal += add; bal *= Math.pow(1 + rate / 100 / 365, new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()); }
    out.push(bal);
  }
  return out;
}
// Deposit needed each month to reach `target` in `months` (the future value is linear in the deposit).
function neededMonthly(acc, from, months, target) {
  const base = projectAccount(acc, from, months, 0).at(-1), slope = projectAccount(acc, from, months, 1).at(-1) - base;
  return slope > 0 ? Math.max(0, (target - base) / slope) : null;
}

const Calc = { latestBalance, projectAccount, neededMonthly, growPortfolio, dailySavings, r2, incomeTax, indivRelief, epf, epfBase, socsoEis, pcb, payslip, taxYear, RELIEFS, wageAt, projectEPF,
  instalment, maxLoan, flatInstalment, flatToEir };
if (typeof module !== 'undefined') module.exports = Calc; else window.Calc = Calc;
