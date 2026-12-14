// Reads statements in the browser: PDF (vendor-pdf.js, Mozilla pdf.js 5.4.530), CSV, or pasted text. Nothing leaves the page.
// Every source becomes "cells": pieces of text with a position, so one finder works on any layout.
function loadPdfEngine() {
  return loadPdfEngine.p ??= new Promise((ok, no) => {
    const s = Object.assign(document.createElement('script'), { src: 'vendor-pdf.js', onload: ok, onerror: () => { loadPdfEngine.p = null; no(new Error('The PDF reader file (vendor-pdf.js) is missing.')); } });
    document.head.append(s);
  });
}
async function readPdf(file) {
  await loadPdfEngine();
  const task = PDFLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, useWorkerFetch: false });
  task.onPassword = (give, why) => { const pw = prompt(why === 2 ? 'That password did not open it. Try again:' : `${file.name} is locked. Type its password (it is not kept):`); pw == null ? task.destroy() : give(pw); };
  const pdf = await task.promise, cells = [], pages = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 40); n++) {
    const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 }); pages.push({ page, w: vp.width, h: vp.height });
    let last = null;
    for (const it of (await page.getTextContent()).items) {
      if (!it.str?.trim()) continue;
      const t = PDFLib.Util.transform(vp.transform, it.transform), h = Math.hypot(t[2], t[3]) || 10, c = { s: it.str, x: t[4], y: t[5] - h, w: it.width, h, page: n - 1 };
      const gap = last ? c.x - last.x - last.w : 1e9;
      if (last && last.page === c.page && Math.abs(last.y - c.y) < 2 && gap > -2 && gap < h * .9) { last.s += (gap > h * .12 && !/\s$/.test(last.s) ? ' ' : '') + c.s; last.w = c.x + c.w - last.x; }
      else cells.push(last = c);
    }
  }
  for (const c of cells) c.s = c.s.trim();
  return { kind: 'pdf', pages, cells, text: cells.map(c => c.s).join('\n') };
}
// CSV or pasted text: rows and columns stand in for page positions.
function readTable(text) {
  const rows = []; let row = [''], q = false; const csv = /^[^\n]*,[^\n]*,/m.test(text) && !/\t/.test(text) && text.split('\n').filter(l => /",|,"|,[A-Za-z]|[A-Za-z],/.test(l)).length > 2;
  if (csv) for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else q = false; } else row[row.length - 1] += ch; }
    else if (ch === '"') q = true; else if (ch === ',') row.push(''); else if (ch === '\n') { rows.push(row); row = ['']; } else if (ch !== '\r') row[row.length - 1] += ch;
  }
  if (csv) rows.push(row); else {
    const L = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean), bare = l => !l.replace(AMOUNT, '').replace(/RM|MYR/g, '').trim();
    for (let i = 0; i < L.length;) {   // text copied out of a picture often lists all the labels, then all the figures: pair them up again
      let n = 0; while (i + n < L.length && bare(L[i + n])) n++;
      if (n > 1 && rows.length >= n && rows.slice(-n).every(r => r.length === 1 && !/\d{2}/.test(r[0]))) { rows.slice(-n).forEach((r, k) => r.push(L[i + k])); i += n; } else rows.push(L[i++].split(/\t|\s{2,}/));
    }
  }
  const cells = [];
  rows.forEach((r, y) => r.forEach((s, x) => { if (s.trim()) cells.push({ s: s.trim(), x: x * 120, y: y * 20, w: 110, h: 12, page: 0 }); }));
  return { kind: 'table', cells, text: cells.map(c => c.s).join('\n') };
}

// A kept statement back as a file. Older app versions kept the File itself, newer ones its bytes. A File has a method that is
// also called bytes, which is why the kind is checked first. Anything damaged counts as not there.
function storedFile(row) {
  if (!row) return undefined; if (row instanceof Blob) return row.size === 34 ? undefined : row;
  return row.bytes instanceof ArrayBuffer && row.bytes.byteLength && row.bytes.byteLength !== 34 ? new File([row.bytes], row.name, { type: row.type }) : undefined;
}

// Every money figure, with the words that describe it. Best guesses for "the balance" come first.
const AMOUNT = /(-|\()?\s*(?:RM|MYR|USD|US\$|SGD|S\$|\$)?\s*(-)?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d{2,})(?![\d%/])\)?/g;
function findAmounts(cells) {
  const words = cells.filter(c => /[A-Za-z]{2}/.test(c.s.replace(AMOUNT, '').replace(/\b(RM|MYR|USD|SGD)\b/g, ''))), clean = s => s.replace(AMOUNT, '').replace(/\b(RM|MYR|USD|SGD)\b|[:|]/g, '').replace(/\s+/g, ' ').trim();
  const out = [], seen = {};
  for (const c of cells) for (const m of c.s.matchAll(AMOUNT)) {
    const v = +m[3].replace(/,/g, '') * (m[1] || m[2] ? -1 : 1); if (!v) continue;
    const row = o => o.page === c.page && Math.abs(o.y + o.h / 2 - c.y - c.h / 2) < Math.max(o.h, c.h) * .6;
    const left = words.filter(o => o !== c && row(o) && o.x < c.x).sort((a, b) => b.x - a.x)[0];
    const above = words.filter(o => o.page === c.page && o.y + o.h <= c.y + 1 && o.x < c.x + c.w + 8 && o.x + o.w > c.x - 8).sort((a, b) => b.y - a.y)[0];
    const many = cells.filter(o => row(o) && o.s.match(AMOUNT)).length > 1, own = clean(c.s);
    const label = (/[A-Za-z]{2}/.test(own) ? own : left ? clean(left.s) + (many && above ? ' · ' + clean(above.s) : '') : above ? clean(above.s) : '').slice(0, 70);
    const base = label.toLowerCase(), n = seen[base] = (seen[base] || 0) + 1;
    let score = /net asset value|total savings|jumlah simpanan|closing|ending|portfolio value|account value|current value|market value|baki akhir|nilai semasa/i.test(label) ? 5 : 0;
    if (/total|balance|baki|jumlah|current/i.test(label)) score += 3;
    if (/change|fee|interest|dividen|contribution|caruman|withdraw|deposit|opening|pembuka|starting|prior|rate|cost|profit|gain|loss|units?|price|tax/i.test(label)) score -= 4;
    out.push({ v, label, key: `${base}#${n}`, score, cell: c });
  }
  return out.sort((a, b) => b.score - a.score || Math.abs(b.v) - Math.abs(a.v));
}

// Which account a file belongs to. Only solid evidence picks one; otherwise '' and the app asks.
const looksEpf = (text, kwsp) => !!kwsp || [/Persaraan|Akaun 1\b/i, /Sejahtera|Akaun 2\b/i, /Fleksibel|Akaun 3\b/i, /Penyata Ahli|i-Akaun|Kumpulan Wang Simpanan Pekerja|Employees Provident Fund/i].filter(r => r.test(text)).length >= 2;
function chooseAccount(text, accounts, from, epfDoc) {
  if (epfDoc) return accounts.find(a => a.type === 'epf').id;
  const t = text.toLowerCase(), plain = /^(savings?|investments?|portfolio|account|cash|bank|fund|money|current|fixed|deposit|new|main)$/, others = accounts.filter(a => a.type !== 'epf');
  const named = others.filter(a => a.name.toLowerCase().split(/[^a-z0-9]+/).some(w => w.length > 2 && !plain.test(w) && new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`).test(t)));
  if (named.length === 1) return named[0].id;
  if (others.some(a => a.id === from)) return from;                                    // attached from that account's own page
  const inv = others.filter(a => a.type === 'invest');
  return /net asset value|securities account|unit trust|brokerage|interactive brokers|stocks? holdings?/i.test(text) && inv.length === 1 && !named.length ? inv[0].id : '';
}

// The statement's own date: one beside "as of / statement date / to" wins, else the latest date that is not in the future.
function findDate(text, today) {
  const t = text.replace(/\s+/g, ' '), iso = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null, mon = monthNo;
  const hits = [];
  for (const [re, f] of [[/\b(\d{4})-(\d{2})-(\d{2})\b/g, m => iso(m[1], +m[2], +m[3])], [/\b(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})\b/g, m => iso(m[3], +m[2], +m[1])],
    [/\b(\d{1,2})(?:st|nd|rd|th)?[ -]([A-Za-z]{3,9})[ -,]+(\d{4})\b/g, m => iso(m[3], mon(m[2]), +m[1])], [/\b([A-Za-z]{3,9}) (\d{1,2}),? (\d{4})\b/g, m => iso(m[3], mon(m[1]), +m[2])]])
    for (const m of t.matchAll(re)) { const d = f(m); const pre = t.slice(Math.max(0, m.index - 22), m.index); if (d && d <= today) hits.push({ d, rank: /(as (of|at)|setakat|pada)\W{0,4}$/i.test(pre) ? 2 : /(statement date|tarikh penyata|\bto|until|hingga|[-–—])\W{0,4}$/i.test(pre) ? 1 : 0 }); }
  return hits.sort((a, b) => a.rank - b.rank || a.d.localeCompare(b.d)).at(-1)?.d || '';
}
const findCurrency = text => { const usd = (text.match(/\bUSD\b|US\$/g) || []).length, rm = (text.match(/\bRM|\bMYR\b|Ringgit/g) || []).length, sgd = (text.match(/\bSGD\b|S\$/g) || []).length; return usd > rm && usd >= sgd ? 'USD' : sgd > rm ? 'SGD' : 'MYR'; };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthNo = s => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1 || { mac: 3, mei: 5, ogo: 8, ogs: 8, okt: 10, dis: 12 }[s.slice(0, 3).toLowerCase()] || 0;   // English or Malay
const cents = x => Math.round(x * 100) / 100;
const money = s => { const m = /^(-)?\s*(?:RM)?\s*(-)?([\d,]+\.\d{2})$/.exec(String(s).trim()); return m ? (m[1] || m[2] ? -1 : 1) * +m[3].replace(/,/g, '') : null; };

// Payslip text -> one row in the app's payslip shape, plus `issues` (empty = every total on the slip ties).
function parsePayslip(text) {
  const L = text.replace(/E\n'\nR/g, "E'R").split('\n').map(x => x.trim()).filter(Boolean);
  const at = re => L.findIndex(x => re.test(x));
  const block = (a, b) => {
    const i = at(a), out = []; if (i < 0) return out;
    let label = [];      // a label can run over several lines, e.g. "Basic" + "( before unpaid leave deduction; before" + "pro-rated : RM 3,500.00)"
    for (let k = i + 1; k < L.length && !b.test(L[k]); k++) { const v = money(L[k]); if (v == null) label.push(L[k]); else if (label.length) { const all = label.join(' '); out.push([all.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim() || all, v]); label = []; } }
    return out;
  };
  const after = re => { const i = at(re); return i < 0 ? null : money(L[i + 1] ?? ''); };
  const issues = [], pm = /Period:\s*([A-Za-z]{3})[a-z]*\s+(\d{4})/.exec(L.join(' '));
  const mi = pm ? MONTHS.indexOf(pm[1].toLowerCase()) : -1;
  if (mi < 0) issues.push('No pay period found');
  const r = { m: mi < 0 ? '' : `${pm[2]}-${String(mi + 1).padStart(2, '0')}`, basic: 0, claims: 0, other: 0, eeEpf: 0, erEpf: 0, eeSocso: 0, erSocso: 0,
    eeEis: 0, erEis: 0, skbbk: 0, pcb: 0, otherDed: 0, hrdf: 0, est: false };
  const extra = [];
  for (const [k, v] of block(/^Earnings\/Reimbursements$/, /^Total Earnings$/)) {
    if (/^basic/i.test(k)) r.basic += v; else if (/claim|reimburse/i.test(k)) r.claims += v; else { r.other += v; extra.push(`${k} (earning)`); }
  }
  for (const [k, v] of block(/^Employee Deductions$/, /^Total Deductions$/)) {
    const f = { 'employee epf': 'eeEpf', 'employee socso': 'eeSocso', skbbk: 'skbbk', tax: 'pcb', 'employee eis': 'eeEis' }[k.toLowerCase()];
    if (f) r[f] += v; else { r.otherDed += v; extra.push(`${k} (deduction)`); }
  }
  const er = Object.fromEntries(block(/^Totals this period$/, /^Totals YTD$/)), ytd = Object.fromEntries(block(/^Totals YTD$/, /^NET PAY$/));
  Object.assign(r, { erEpf: er["E'R EPF"] || 0, erSocso: er["E'R SOCSO"] || 0, erEis: er["E'R EIS"] || 0, hrdf: er.HRDF || 0 });
  const tie = (name, got, want) => { if (want == null) issues.push(`${name} is missing`); else if (Math.abs(got - want) > 0.005) issues.push(`${name}: lines add to ${cents(got)}, slip says ${want}`); };
  const earn = r.basic + r.claims + r.other, ded = r.eeEpf + r.eeSocso + r.eeEis + r.skbbk + r.pcb + r.otherDed;
  tie('Total earnings', earn, after(/^Total Earnings$/)); tie('Total deductions', ded, after(/^Total Deductions$/)); tie('Net pay', earn - ded, after(/^NET PAY$/));
  if (!r.basic) issues.push('No basic salary found');
  if (ytd['Gross Pay'] != null) r.ytd = { gross: ytd['Gross Pay'], net: ytd['Net Pay'] };
  return { row: r, extra, issues };
}


// KWSP's yearly member statement (Penyata Ahli): closing balances, each contribution and each withdrawal.
// A contribution is listed under the month it is paid in, which is the month after the wage.
function parseKwsp(cells) {
  const rows = []; for (const c of [...cells].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x)) { const r = rows.at(-1); if (r && r.page === c.page && Math.abs(r.y - c.y - c.h / 2) < 4) r.cells.push(c); else rows.push({ page: c.page, y: c.y + c.h / 2, cells: [c] }); }
  const lines = rows.map(r => r.cells.sort((a, b) => a.x - b.x).map(c => c.s).join(' ').replace(/\s+/g, ' ')), num = s => +s.replace(/,/g, ''), day = s => s.split('/').reverse().join('-'), N = '(-?[\\d,]+\\.\\d{2})';
  if (!lines.some(l => /PENYATA AHLI|JUMLAH SIMPANAN/i.test(l))) return null;
  const last = re => { const l = lines.find(x => re.test(x) && /\.\d{2}$/.test(x)); return l ? num(l.match(/(-?[\d,]+\.\d{2})$/)[1]) : null; }, find = re => lines.map(l => re.exec(l)).find(Boolean);
  const opening = re => { const l = lines.find(x => re.test(x) && /\.\d{2}$/.test(x)), n = l?.match(/-?[\d,]+\.\d{2}/g); return n?.length === 5 ? num(n[0]) : null; };   // opening, in, out, dividend, closing
  const out = { p: last(/^Akaun Persaraan/i), s: last(/^Akaun Sejahtera/i), f: last(/^Akaun Fleksibel/i), paid: [], withdrawals: [] }, tot = find(/JUMLAH SIMPANAN\s*:?\s*RM\s*([\d,]+\.\d{2})/i), dt = find(/Tarikh Penyata\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i), yr = find(/PENYATA AHLI TAHUN (\d{4})/i);
  out.v = tot ? num(tot[1]) : null; out.d = dt ? day(dt[1]) : ''; out.year = yr?.[1] || out.d.slice(0, 4);
  if (out.year < out.d.slice(0, 4)) out.d = `${out.year}-12-31`;   // an earlier year's statement printed later still shows that year's closing balance
  const op = [/^Akaun Persaraan/i, /^Akaun Sejahtera/i, /^Akaun Fleksibel/i].map(opening); if (op.every(x => x != null)) out.open = { p: op[0], s: op[1], f: op[2] };
  for (const l of lines) {
    let m = new RegExp(`^([A-Za-z]{3})-(\\d{2}) .*?(\\d{2}/\\d{2}/\\d{4}) ${N} ${N} ${N}$`).exec(l);
    if (m && monthNo(m[1])) { const k = (2000 + +m[2]) * 12 + monthNo(m[1]) - 2; out.paid.push({ m: `${Math.floor(k / 12)}-${String(k % 12 + 1).padStart(2, '0')}`, d: day(m[3]), er: num(m[4]), ee: num(m[5]) }); }
    m = new RegExp(`^Pengeluaran.*? (\\d{2}/\\d{2}/\\d{4}) ${N}$`).exec(l); if (m) out.withdrawals.push({ d: day(m[1]), a: Math.abs(num(m[2])), ...(/Persaraan/i.test(l) ? { k: 'p' } : /Sejahtera/i.test(l) ? { k: 's' } : {}) });   // no k = Fleksibel
  }
  if ([out.p, out.s, out.f, out.v].some(x => x == null) || Math.abs(cents(out.p + out.s + out.f) - out.v) > .005) return null;   // not understood: fall back to click-to-pick
  out.thru = out.paid.map(x => x.m).sort().at(-1); return out;
}

if (typeof module !== 'undefined') module.exports = { storedFile, looksEpf, chooseAccount, parseKwsp, readTable, findAmounts, findDate, findCurrency, parsePayslip };
