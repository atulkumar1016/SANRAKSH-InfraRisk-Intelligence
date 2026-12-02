const D = window.SANRAKSH, P = D.projects, $ = (s, r = document) => r.querySelector(s), app = $('#app'), tip = $('#tip');
const PAST = D.past, ALL = P.concat(PAST), byC = Object.fromEntries(ALL.map(p => [p.c, p])); // ALL = every project on file: ongoing (scored) first, then completed or closed
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tc = s => String(s ?? '').toLowerCase().replace(/\b\w/g, c => c.toUpperCase()).replace(/ (And|Of|The|For) /g, m => m.toLowerCase());
const pc = (x, k = 0) => x == null ? '–' : (x * 100).toFixed(k) + '%';
const inr = (x, u = '') => x == null ? '–' : '₹ ' + x.toLocaleString('en-IN', { maximumFractionDigits: 0 }) + u;
const NM = { red: 'High risk', amber: 'Medium risk', green: 'Low risk' }, PRI = { red: 'Urgent', amber: 'Soon', green: 'Watch' };
const CV = { red: 'var(--red)', amber: 'var(--amb)', green: 'var(--grn)' };
const mon = (m, o = { month: 'short', year: 'numeric' }) => m ? new Date(m + '-01').toLocaleString('en', { ...o, timeZone: 'UTC' }) : '–';
const short = m => mon(m, { month: 'short', year: '2-digit' });
const chip = b => `<span class="chip ${b}"><i></i>${NM[b]}</span>`;
const go = c => (location.hash = '#/p/' + c);
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0), avg = (a, f) => a.length ? sum(a, f) / a.length : 0;
const nice = m => { const p = 10 ** Math.floor(Math.log10(m)); return Math.ceil(m / p) * p; };
const secOf = {}; P.forEach(p => (secOf[p.s] ||= []).push(p));
const COST_HI = .10; // cost-rise risk above this is about twice the average project
const CB = avg(P, p => p.pc); // average cost-rise risk
const STAT = { completed: 'Completed', deleted_or_frozen: 'Deleted or frozen', dropped_unclassified: 'Dropped from the reports' };
ALL.forEach(p => (p.hay = [p.n, p.c, p.st, p.a, p.s].join(' ').toLowerCase()));
const hits = t => { const w = t.toLowerCase().split(/\s+/).filter(Boolean); return ALL.filter(p => w.every(x => p.hay.includes(x))); }; // name, code, state, agency or sector, across every project
const lift = k => (D.rules[k] && k !== 'date' ? D.rules[k].rate / D.rules[k].other : 0);
const ev = k => { const r = D.rules[k]; return k === 'date' || !r ? '' : `In the last 2 years, ${pc(r.rate)} of past project-months like this ${r.y === 'delay' ? 'slipped 3+ months' : 'saw the cost estimate rise 5%+'} in the next 6 months, against ${pc(r.other)} for the rest.`; };
const REASON = { // typical fixes are standard practice written by the team, not learned from the data
  land_acquisition: ['Land acquisition', 'Take the pending land parcels to the state revenue department and fix a joint review date.'],
  other_clearance_approval: ['Clearances and approvals', 'List every pending clearance and chase them together in one review meeting.'],
  row_utility_shifting: ['Right of way and utility shifting', 'Agree a shifting schedule with the utility owners and the local body.'],
  forest_environment_clearance: ['Forest or environment clearance', 'Escalate the pending clearance file and confirm what the authority still needs.'],
  contractor_contractual: ['Contractor or contract issues', 'Review contractor progress and contract terms, and ask for a recovery plan.'],
  law_and_order: ['Law and order at the site', 'Involve the district administration for site security and access.'],
  equipment_material_supply: ['Equipment or material supply', 'Check supply orders and delivery dates with the contractor.'],
  fund_constraint: ['Fund constraint', 'Check fund release and pending bills.'],
  scope_design_change: ['Scope or design change', 'Freeze the design and get any change formally approved.'],
  geological_weather: ['Geology or weather', 'Re-plan the work around the season and ground conditions.']
};

/* ---------- suggestions: plain rules on each project's own numbers ---------- */
const ACT = {
  date: { t: 'Re-baseline the schedule', who: 'Agency', g: 'The anticipated month has already passed. Ask for a fresh completion date and a written reason for the overrun.', f: p => `The anticipated month passed ${-p.ml} months ago. Ask the agency for a fresh completion date and a written reason for the overrun.` },
  moved: { t: 'Review the plan and contract', who: 'Ministry + agency', g: 'The date has already moved a year or more. Review milestones, the contract and what is blocking progress.', f: p => `The date has already moved ${p.sl} months. Review milestones, the contract and what is blocking progress.` },
  late: { t: 'Check the money flow', who: 'Agency + finance', g: 'Over 90% of the time is used but under 70% of the money is spent. Check fund release, pending bills and contractor progress.', f: p => `Time used is ${pc(p.te)} but money spent is ${pc(p.fp)}. Check fund release, pending bills and contractor progress.` },
  cost: { t: 'Review the cost increase', who: 'Ministry + finance', g: 'The cost estimate is up 20% or more. Confirm the revised approval and what drove the rise.', f: p => `The cost estimate is up ${pc(p.cg)} from the original. Confirm the revised approval and what drove the rise.` },
  cost2: { t: 'Watch for a cost revision', who: 'Finance', g: 'The model sees a high chance of another cost rise. Check pending variations and escalation claims.', f: p => `The model gives a ${pc(p.pc)} chance of another cost rise in 6 months (average project ${pc(CB)}). Check pending variations and escalation claims.` },
  visit: { t: 'Inspect the site within 30 days', who: 'Monitoring cell', g: 'Due within 6 months with under 80% of the money spent. Verify physical progress on site.', f: p => `Due in ${p.ml} months with only ${pc(p.fp)} of the money spent. Verify physical progress on site.` },
  watch: { t: 'Ask for a progress update', who: 'Monitoring cell', g: 'The model flags risk but no single rule explains it. Ask the agency for a short status note.', f: p => `The model flags ${p.pp}% risk but no single rule explains it. Ask the agency for a short status note.` },
  none: { t: 'No action needed', who: 'Monitoring cell', g: '', f: () => 'No warning signal. Keep routine monitoring.' }
};
function advise(p) {
  const a = [];
  if (p.ml != null && p.ml < 0) a.push('date');
  if (p.sl >= 12) a.push('moved');
  if (p.te != null && p.fp != null && p.te > .9 && p.fp < .7) a.push('late'); // replaced the old 30-point money-gap rule: past projects with that gap slipped no more often than others
  if (p.cg >= .2) a.push('cost');
  if (p.pc >= COST_HI) a.push('cost2');
  if (p.ml != null && p.ml >= 0 && p.ml <= 6 && p.fp != null && p.fp < .8) a.push('visit');
  const rk = k => (D.rules[k].y === 'delay' ? 10 : 0) + lift(k); // delay steps first, strongest evidence first
  return a.length ? a.sort((x, y) => rk(y) - rk(x)) : [p.b === 'green' ? 'none' : 'watch'];
}
P.forEach(p => (p.adv = advise(p)));

/* ---------- charts (plain SVG) ---------- */
function line(labels, series, ymax, aria, o = {}) {
  const { w = 640, h = 270, ymin = 0, vf = (v, k) => pc(v, k), lf = short, tf = mon } = o;
  const L = 46, R = 14, T = 14, B = 32, n = labels.length, sx = (w - L - R) / (n - 1), rg = ymax - ymin || 1;
  const X = i => L + i * sx, Y = v => T + (1 - (v - ymin) / rg) * (h - T - B);
  const grid = [0, 1, 2, 3, 4].map(k => { const v = ymin + rg * k / 4, y = Y(v); return `<line class="gl" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/><text class="ax" x="${L - 8}" y="${y + 4}" text-anchor="end">${vf(v, 0)}</text>`; }).join('');
  const step = Math.ceil(n / 6), xl = labels.map((s, i) => i % step === 0 ? `<text class="ax" x="${X(i)}" y="${h - 8}" text-anchor="middle">${lf(s)}</text>` : '').join('');
  const body = series.map(s => {
    const runs = []; let pts = '';  // unbroken stretches, so a missing month never draws a false shape
    s.v.forEach((v, i) => { if (v == null) return; if (i > 0 && s.v[i - 1] != null) runs[runs.length - 1].push(i); else runs.push([i]); pts += `<circle class="pt" cx="${X(i)}" cy="${Y(v)}" r="4" fill="#fff" stroke="${s.c}" stroke-width="2.2"/>`; });
    const path = g => g.map((i, k) => (k ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(s.v[i]).toFixed(1)).join(''), d = runs.map(path).join('');
    const area = s.area ? `<path class="area" d="${runs.map(g => `${path(g)}L${X(g[g.length - 1])} ${Y(ymin)}L${X(g[0])} ${Y(ymin)}Z`).join('')}" fill="${s.c}" fill-opacity=".1"/>` : '';
    return area + `<path d="${d}" class="${s.dash ? 'fade' : 'draw'}" pathLength="1" fill="none" stroke="${s.c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="6 5"' : ''}/>` + (s.dots ? pts : '');
  }).join('');
  const hits = labels.map((m, i) => {
    const t = `<b>${tf(m)}</b>` + series.filter(s => s.v[i] != null).map(s => `<br>${esc(s.name)}: ${vf(s.v[i], 1)}`).join('');
    return `<rect class="hit" x="${X(i) - sx / 2}" y="${T}" width="${sx}" height="${h - T - B}" data-tip="${esc(t)}"/>`;
  }).join('');
  const lg = series.length > 1 ? `<div class="legend">${series.map(s => `<span><i style="--c:${s.c}"></i>${esc(s.name)}</span>`).join('')}</div>` : '';
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(aria)}">${grid}${xl}${body}${hits}</svg>${lg}`;
}
function cols(labels, series, aria, o = {}) { // stacked columns
  const { w = 640, h = 250, ax = (l, i) => l } = o, L = 40, R = 10, T = 12, B = 34, n = labels.length, bw = (w - L - R) / n;
  const tot = labels.map((_, i) => sum(series, s => s.v[i])), ymax = nice(Math.max(...tot, 1)), Y = v => T + (1 - v / ymax) * (h - T - B);
  const grid = [0, 1, 2, 3, 4].map(k => { const v = ymax * k / 4, y = Y(v); return `<line class="gl" x1="${L}" x2="${w - R}" y1="${y}" y2="${y}"/><text class="ax" x="${L - 8}" y="${y + 4}" text-anchor="end">${Math.round(v)}</text>`; }).join('');
  const bars = labels.map((_, i) => { let acc = 0; return series.map(s => { const v = s.v[i]; if (!v) return ''; const y0 = Y(acc), y1 = Y(acc + v); acc += v; return `<rect class="cb" x="${(L + i * bw + bw * .14).toFixed(1)}" y="${y1.toFixed(1)}" width="${(bw * .72).toFixed(1)}" height="${(y0 - y1).toFixed(1)}" rx="2" fill="${s.c}" stroke="#fff"/>`; }).join(''); }).join('');
  const xl = labels.map((l, i) => { const t = ax(l, i); return t ? `<text class="ax" x="${L + i * bw + bw / 2}" y="${h - 10}" text-anchor="middle">${t}</text>` : ''; }).join('');
  const hits = labels.map((l, i) => `<rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${h - T - B}" data-tip="${esc(`<b>${l}</b>` + series.filter(s => s.v[i]).map(s => `<br>${esc(s.name)}: ${s.v[i]}`).join('') + `<br>Total: ${tot[i]}`)}"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(aria)}">${grid}${bars}${xl}${hits}</svg><div class="legend">${series.map(s => `<span><i class="sq" style="background:${s.c}"></i>${esc(s.name)}</span>`).join('')}</div>`;
}
function donut(parts, total, aria) {
  let st = 0;
  const segs = parts.map(p => { const f = p.v / total * 100, s = `<circle class="dn ${p.k}" cx="80" cy="80" r="60" pathLength="100" transform="rotate(-90 80 80)" style="--d:${Math.max(f - .8, 0).toFixed(2)};stroke-dashoffset:${(-st).toFixed(2)}" data-tip="${esc(`<b>${NM[p.k]}</b><br>${p.v} projects (${f.toFixed(1)}%)`)}"/>`; st += f; return s; }).join('');
  return `<svg class="donut" viewBox="0 0 160 160" role="img" aria-label="${esc(aria)}"><circle class="gt" cx="80" cy="80" r="60"/>${segs}<text class="gv" x="80" y="84" text-anchor="middle" data-count="${total}">0</text><text class="gs" x="80" y="104" text-anchor="middle">projects</text></svg>`;
}
const hbar = (rows, fmt = v => v) => { const mx = Math.max(...rows.map(r => r.v), 1e-9); return rows.map(r => `<div class="srow"${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}><span class="sl" title="${esc(r.l)}">${esc(r.l)}</span><div class="sbar"><span class="seg ${r.k || 'brand'}" style="--w:${r.v / mx * 100}%"></span></div><span class="sn">${fmt(r.v)}</span></div>`).join(''); };
const gauge = p => `<svg class="gauge" viewBox="0 0 160 160" role="img" aria-label="Slip risk ${p.pp}%"><circle class="gt" cx="80" cy="80" r="64"/><circle class="gf ${p.b}" cx="80" cy="80" r="64" pathLength="100" style="--v:${(p.p * 100).toFixed(1)}" transform="rotate(-90 80 80)"/><text class="gv" x="80" y="86" text-anchor="middle" data-count="${p.pp}" data-suffix="%">0%</text><text class="gs" x="80" y="106" text-anchor="middle">slip risk</text></svg>`;
function timeline(p, rm = D.run, rl = 'Run month') { // approval -> original -> now -> anticipated -> predicted
  const pts = [['Approved', p.ap, '#9AA7BD'], ['Original date', p.ro, '#5A6B85'], [rl, rm, '#0B3D91'], ['Anticipated date', p.ra, '#D93025'], ['Predicted date', p.nd, '#F29900']].filter(x => x[1]);
  const t = m => +m.slice(0, 4) * 12 + +m.slice(5, 7), lo = Math.min(...pts.map(x => t(x[1]))), hi = Math.max(...pts.map(x => t(x[1]))), w = 640, L = 22, R = 22, y0 = 52;
  const X = m => L + (t(m) - lo) / (hi - lo || 1) * (w - L - R), yrs = Math.ceil((hi - lo) / 12 / 7) || 1;
  let ticks = ''; for (let y = Math.ceil(lo / 12); y * 12 <= hi; y += yrs) ticks += `<line class="gl" x1="${X(y + '-01')}" x2="${X(y + '-01')}" y1="${y0 + 14}" y2="${y0 + 20}"/><text class="ax" x="${X(y + '-01')}" y="${y0 + 36}" text-anchor="middle">${y}</text>`;
  const seg = (a, b, c) => a && b && t(b) > t(a) ? `<rect x="${X(a)}" y="${y0 - 7}" width="${X(b) - X(a)}" height="14" rx="7" fill="${c}"/>` : '';
  const dots = pts.map(([l, m, c]) => `<circle cx="${X(m)}" cy="${y0}" r="7" fill="${c}" stroke="#fff" stroke-width="2.5" data-tip="${esc(`<b>${l}</b><br>${mon(m)}`)}"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${w} 92" role="img" aria-label="Schedule timeline"><line x1="${L}" x2="${w - R}" y1="${y0}" y2="${y0}" stroke="#E4E9F0" stroke-width="3" stroke-linecap="round"/>${seg(p.ro, p.ra, 'rgba(217,48,37,.28)')}${seg(p.ra, p.nd, 'rgba(242,153,0,.4)')}${ticks}${dots}</svg><div class="legend">${pts.map(([l, m, c]) => `<span><i class="sq" style="background:${c}"></i>${l} ${short(m)}</span>`).join('')}</div>`;
}

/* ---------- pieces ---------- */
const kpi = (label, v, b) => `<div class="card kpi ${b || ''}"><span class="k-l">${b ? `<i class="dot ${b}"></i>` : ''}${label}</span><b data-count="${v}">0</b><small>${b ? pc(v / D.n, 1) + ' of all projects' : 'scored this run'}</small><div class="mini"><span style="--w:${(b ? v / D.n : 1) * 100}%"></span></div></div>`;
const rowPast = (p, i) => `<tr data-go="${p.c}"><td class="rk">${i + 1}</td><td><a class="pn" href="#/p/${p.c}">${esc(p.n)}</a><small>${p.c} · ${esc(tc(p.st))}</small></td><td>${esc(tc(p.s))}</td><td><span class="chip plain">${STAT[p.f]}</span><small>last report ${short(p.lm)}</small></td><td>${p.sl > 0 ? '+' + p.sl + ' mo' : '–'}</td><td>${p.cg > .005 ? '+' + pc(p.cg) : '–'}</td></tr>`;
const row = (p, i) => p.f ? rowPast(p, i) : `<tr data-go="${p.c}"><td class="rk">${i + 1}</td><td><a class="pn" href="#/p/${p.c}">${esc(p.n)}</a><small>${p.c} · ${esc(tc(p.st))}</small></td><td>${esc(tc(p.s))}</td><td><div class="risk"><span class="rbar"><i class="${p.b}" style="--w:${p.p * 100}%"></i></span><b>${p.pp}%</b></div></td><td>${p.sl > 0 ? '+' + p.sl + ' mo' : '–'}</td><td>${p.cg > .005 ? '+' + pc(p.cg) : '–'}</td></tr>`;
const thead = '<thead><tr><th>#</th><th>Project</th><th>Sector</th><th>Slip risk</th><th>Date moved</th><th>Cost growth</th></tr></thead>';
const prow = (p, i) => `<tr data-go="${p.c}"><td class="rk">${i + 1}</td><td><a class="pn" href="#/p/${p.c}">${esc(p.n)}</a><small>${p.c} · ${esc(tc(p.st))}</small></td><td>${esc(tc(p.s))}</td><td><div class="risk"><span class="rbar"><i class="${p.b}" style="--w:${p.p * 100}%"></i></span><b>${p.pp}%</b></div></td><td>${mon(p.nd)}<small>${p.nd ? '+' + p.ds + ' mo' : ''}</small></td><td>${pc(p.pc)}</td></tr>`;

function wireSearch() { // header search: Enter shows all matches in the Projects list, arrows pick one result
  const q = $('#q'), ul = $('#sug'); let items = [], all = [], i = 0, nav = false;
  const open = () => {
    const t = q.value.trim(); all = t ? hits(t) : []; items = all.slice(0, 7); i = 0; nav = false;
    ul.innerHTML = items.map((p, k) => `<li role="option" data-c="${p.c}" class="${k ? '' : 'act'}"><span><b>${esc(p.n)}</b><small>${p.c} · ${esc(tc(p.st))} · ${esc(p.a)}</small></span>${p.f ? `<span class="chip plain">${STAT[p.f]}</span><em></em>` : `${chip(p.b)}<em>${p.pp}%</em>`}</li>`).join('') + (all.length > 7 ? `<li class="all" data-all="1">See all ${all.length} matches</li>` : '') || (t ? '<li class="none">No project found</li>' : '');
    ul.hidden = !t; q.setAttribute('aria-expanded', !ul.hidden);
  };
  const seeAll = () => { st.q = q.value.trim().toLowerCase(); st.b = st.s = 'all'; ul.hidden = true; q.value = ''; location.hash === '#/projects' ? route() : (location.hash = '#/projects'); };
  const rows = () => items.length + (all.length > 7 ? 1 : 0);
  q.oninput = q.onfocus = open;
  q.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!rows()) return; nav = true; i = (i + (e.key === 'ArrowDown' ? 1 : -1) + rows()) % rows(); [...ul.children].forEach((li, k) => li.classList.toggle('act', k === i)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!all.length) return; ul.hidden = true; if (all.length === 1 || (nav && items[i])) { const c = (items[i] || all[0]).c; q.value = ''; go(c); } else seeAll(); }
    else if (e.key === 'Escape') ul.hidden = true;
  };
  ul.onmousedown = e => { const li = e.target.closest('li'); if (!li) return; if (li.dataset.all) seeAll(); else if (li.dataset.c) { q.value = ''; go(li.dataset.c); } };
  q.onblur = () => setTimeout(() => (ul.hidden = true), 120);
}

/* ---------- pages ---------- */
function home() { // snapshot only: KPIs, where the risk sits, the worst few. Detail lives in the other sections.
  const c = D.counts;
  const sectors = D.sectors.map(s => { const t = s.red + s.amber + s.green, seg = (k, v) => `<span class="seg ${k}" style="--w:${v / t * 100}%"></span>`;
    return `<div class="srow" data-tip="${esc(`<b>${esc(tc(s.s))}</b><br>High ${s.red} · Medium ${s.amber} · Low ${s.green}`)}"><span class="sl" title="${esc(tc(s.s))}">${esc(tc(s.s))}</span><div class="sbar">${seg('red', s.red)}${seg('amber', s.amber)}${seg('green', s.green)}</div><span class="sn">${t}</span></div>`; }).join('');
  const dleg = ['red', 'amber', 'green'].map(b => `<div><i class="dot ${b}"></i><b data-count="${c[b]}">0</b><span>${NM[b]}<small>${pc(c[b] / D.n, 1)} of projects</small></span></div>`).join('');
  return `<section class="hero"><div class="wrap"><p class="eyebrow">${mon(D.run)} run · ${D.n.toLocaleString('en-IN')} ongoing projects scored · ${PAST.length.toLocaleString('en-IN')} completed or closed on file</p>
  <h1>Which infrastructure projects<br>are likely to slip next?</h1>
  <p class="lead">Every project gets a delay risk, an expected date shift and a cost-rise risk for the next 6 months, plus suggested next steps.</p></div></section>
  <div class="wrap"><div class="kpis">${kpi('Projects tracked', D.n)}${kpi('High risk · 50% or more', c.red, 'red')}${kpi('Medium risk · 25 to 50%', c.amber, 'amber')}${kpi('Low risk · under 25%', c.green, 'green')}</div>
  <div class="grid2"><div class="card"><h2 class="ct">Risk by sector</h2><p class="cs">Eight largest sectors, projects per risk level</p>${sectors}
    <div class="legend"><span><i class="sq" style="background:var(--red)"></i>High</span><span><i class="sq" style="background:var(--amb)"></i>Medium</span><span><i class="sq" style="background:var(--grn)"></i>Low</span></div></div>
  <div class="card"><h2 class="ct">Risk mix</h2><p class="cs">Share of projects in each risk level</p><div class="dwrap">${donut(['red', 'amber', 'green'].map(k => ({ k, v: c[k] })), D.n, 'Projects by risk level')}<div class="dleg">${dleg}</div></div></div></div>
  <div class="card" style="margin-top:20px"><h2 class="ct">Highest-risk projects</h2><p class="cs">Top 5 this run. <a href="#/projects" style="color:var(--brand);font-weight:600">See all projects</a></p><div class="tw"><table>${thead}<tbody>${P.slice(0, 5).map(row).join('')}</tbody></table></div></div></div>`;
}

function predict() { // the forecast: what is expected, where, and which projects to watch
  const exp = Math.round(sum(P, p => p.p)), cexp = Math.round(sum(P, p => p.pc)), red = P.filter(p => p.b === 'red');
  const watch = red.filter(p => p.ml != null && p.ml >= 0 && p.ml <= 6), money = sum(red, p => p.ca || 0) / 1e5;
  const tile = (b, s) => `<div class="card stat"><b>${b}</b><span>${s}</span></div>`;
  const bk = [['Overdue', m => m < 0], ['0 to 3 mo', m => m <= 3], ['4 to 6 mo', m => m <= 6], ['7 to 12 mo', m => m <= 12], ['13 to 24 mo', m => m <= 24], ['25+ mo', () => true]];
  const due = P.filter(p => p.ml != null), bi = m => bk.findIndex(([, f]) => f(m));
  const dueC = cols(bk.map(x => x[0]), ['red', 'amber', 'green'].map(b => ({ name: NM[b], c: CV[b], v: bk.map((_, i) => due.filter(p => p.b === b && bi(p.ml) === i).length) })), 'Projects by months to anticipated commissioning and risk level');
  const secs = D.sectors.map(s => s.s), by = f => secs.map(s => ({ l: tc(s), v: avg(secOf[s], f) })).sort((a, b) => b.v - a.v);
  const delayB = hbar(by(p => p.p * p.dm).map(r => ({ ...r, tip: `<b>${esc(r.l)}</b><br>Expected shift ${r.v.toFixed(1)} months per project` })), v => v.toFixed(1) + ' mo');
  const costB = hbar([{ l: 'All projects', v: avg(P, p => p.pc), k: 'mut' }, ...by(p => p.pc).map(r => ({ ...r, k: r.v > avg(P, p => p.pc) * 1.25 ? 'amber' : 'brand' }))], v => pc(v, 1));
  const st = {}; red.forEach(p => (st[p.st] = (st[p.st] || 0) + 1));
  const states = hbar(Object.entries(st).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, v]) => ({ l: tc(l), v, k: 'red', tip: `<b>${esc(tc(l))}</b><br>${v} High-risk projects` })));
  return `<div class="wrap pg"><h1 class="h2">Predictions</h1><p class="sub">What the models expect over the next 6 months, scored on the ${mon(D.run)} report. Rough estimates from a small prototype model.</p>
  <div class="stats" style="margin-top:0">${tile(`<span data-count="${exp}">0</span>`, 'projects expected to slip 3+ months (sum of all delay risks)')}${tile(`<span data-count="${cexp}">0</span>`, 'projects expected to see the cost estimate rise 5%+')}${tile(`<span data-count="${watch.length}">0</span>`, 'High-risk projects due within 6 months')}${tile(`₹ ${money.toFixed(1)} lakh Cr`, 'anticipated cost of all High-risk projects')}</div>
  <div class="grid2"><div class="card"><h2 class="ct">Due soon, and how risky</h2><p class="cs">Projects by months left to the anticipated commissioning date</p>${dueC}</div>
  <div class="card"><h2 class="ct">Expected date shift by sector</h2><p class="cs">Delay risk times the months a slipping project usually moves, averaged per project</p>${delayB}</div></div>
  <div class="grid2"><div class="card"><h2 class="ct">Cost-rise risk by sector</h2><p class="cs">Average chance the cost estimate rises 5% or more in the next 6 months</p>${costB}</div>
  <div class="card"><h2 class="ct">States with the most High-risk projects</h2><p class="cs">Top 8 states</p>${states}</div></div>
  <div class="card" style="margin-top:20px"><h2 class="ct">Watchlist: High risk and due within 6 months</h2><p class="cs">Date if it slips = anticipated date plus the months a slipping project of this kind usually moves</p><div class="tw"><table><thead><tr><th>#</th><th>Project</th><th>Sector</th><th>Delay risk</th><th>Date if it slips</th><th>Cost risk</th></tr></thead><tbody>${watch.slice(0, 10).map(prow).join('') || '<tr><td colspan="6" class="none">No projects match</td></tr>'}</tbody></table></div></div></div>`;
}

function actions() {
  const hm = P.filter(p => p.b !== 'green'), keys = Object.keys(ACT).filter(k => k !== 'none'), by = Object.fromEntries(keys.map(k => [k, hm.filter(p => p.adv.includes(k))]));
  const cards = keys.sort((a, b) => by[b].length - by[a].length).map(k => `<div class="card ac"><div class="ah"><b data-count="${by[k].length}">0</b><span class="chip plain">${ACT[k].who}</span></div><h3>${ACT[k].t}</h3><p>${ACT[k].g}</p><p class="ev">${ev(k)}</p><div class="mini"><span style="--w:${by[k].length / hm.length * 100}%"></span></div><ul>${by[k].slice(0, 5).map(p => `<li><a href="#/p/${p.c}">${esc(p.n)}</a><em>${p.pp}%</em></li>`).join('')}</ul></div>`).join('');
  const q = P.filter(p => p.b === 'red').slice(0, 15).map((p, i) => `<tr data-go="${p.c}"><td class="rk">${i + 1}</td><td><a class="pn" href="#/p/${p.c}">${esc(p.n)}</a><small>${p.c} · ${esc(tc(p.st))}</small></td><td><div class="risk"><span class="rbar"><i class="${p.b}" style="--w:${p.p * 100}%"></i></span><b>${p.pp}%</b></div></td><td><b>${ACT[p.adv[0]].t}</b>${p.adv.length > 1 ? `<small>+ ${p.adv.length - 1} more step${p.adv.length > 2 ? 's' : ''}</small>` : ''}</td><td>${ACT[p.adv[0]].who}</td></tr>`).join('');
  const reasons = `<div class="card" style="margin-top:20px"><h2 class="ct">What usually delays projects, by sector</h2><p class="cs">Reasons stated in past reports for delayed projects, with the share of delayed projects that cite each. Typical fixes are on each project's report.</p><div class="tw"><table><thead><tr><th>Sector</th><th>Delayed projects with reasons</th><th>Most cited reasons</th></tr></thead><tbody>${Object.entries(D.rsec).map(([k, r]) => `<tr><td>${esc(tc(k))}</td><td>${r.n}</td><td>${r.t.filter(([t]) => REASON[t]).map(([t, v]) => `<span class="chip plain">${REASON[t][0]} ${pc(v)}</span>`).join(' ')}</td></tr>`).join('')}</tbody></table></div></div>`;
  return `<div class="wrap pg"><h1 class="h2">Suggestions</h1><p class="sub">Next steps for the ${hm.length.toLocaleString('en-IN')} High and Medium risk projects. Plain rules on each project's own numbers, each shown with how past projects like this really behaved. A project can need more than one step. The full system will word these with an LLM.</p>
  <div class="actg">${cards}</div>
  <div class="card" style="margin-top:20px"><h2 class="ct">Priority queue</h2><p class="cs">The 15 highest-risk projects and the first step suggested for each</p><div class="tw"><table><thead><tr><th>#</th><th>Project</th><th>Delay risk</th><th>First step</th><th>Owner</th></tr></thead><tbody>${q}</tbody></table></div></div>${reasons}</div>`;
}

function agencies() { // risk-adjusted: compare what happened with what the model expected for the same projects
  const A = D.agencies, V = { better: ['green', 'Better than expected'], 'as expected': ['plain', 'As expected'], worse: ['red', 'Worse than expected'] }, n = v => A.filter(a => a.v === v).length;
  const tile = (b, t) => `<div class="card stat"><b>${b}</b><span>${t}</span></div>`;
  const bar = (v, c) => `<div class="risk"><span class="rbar"><i style="--w:${v * 100}%;background:${c}"></i></span><b>${pc(v)}</b></div>`;
  const rows = A.map(a => `<tr data-ag="${esc(a.a)}"><td><b>${esc(a.a)}</b><small>${a.n} projects scored · ${a.cn} in the current run</small></td><td>${bar(a.o, 'var(--blue)')}</td><td>${bar(a.e, '#9AA7BD')}</td><td><span class="chip ${V[a.v][0]}"><i></i>${V[a.v][1]}</span></td><td>#${a.rawRank} → #${a.fairRank}</td></tr>`).join('');
  return `<div class="wrap pg"><h1 class="h2">Agencies</h1><p class="sub">A fair scorecard: each agency is compared with what the model expected for its own mix of projects, so agencies with hard projects are not punished. Click an agency to see its projects.</p>
  <div class="stats" style="margin-top:0">${tile(A.length, 'agencies compared (10+ projects each)')}${tile(n('better'), 'better than expected')}${tile(n('as expected'), 'as expected')}${tile(n('worse'), 'worse than expected')}</div>
  <div class="card" style="margin-top:20px"><h2 class="ct">Agency scorecard</h2><p class="cs">Share of projects that slipped 3+ months within 6 months (Apr to Sep 2024, one snapshot per project), against what the model expected for the same projects. Rank goes from plain (by raw delay share) to fair (after adjusting). #1 is best.</p><div class="tw"><table><thead><tr><th>Agency</th><th>Actually slipped</th><th>Expected to slip</th><th>Verdict</th><th>Rank: plain → fair</th></tr></thead><tbody>${rows}</tbody></table></div></div></div>`;
}

const chat = [], SKIP = new Set(['department', 'higher', 'family', 'affairs', 'transport']), AGS = [...new Set(P.map(p => p.a))], STS = [...new Set(P.map(p => p.st))];
const re = s => new RegExp('\\b' + s.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?\\b');
const plist = (a, f) => `<ol>${a.map(p => `<li><a href="#/p/${p.c}">${esc(p.n)}</a> · ${f(p)} · ${esc(tc(p.st))}</li>`).join('')}</ol>`;
function answer(q) { // keyword rules over the dashboard data; the full system will use an LLM grounded on the same data
  const t = q.toLowerCase(), band = /high|riskiest|risky|critical|urgent/.test(t) ? 'red' : /medium/.test(t) ? 'amber' : /\blow\b/.test(t) ? 'green' : null;
  const secs = Object.keys(secOf).filter(s => s.toLowerCase().split(' ').some(w => w.length > 3 && !SKIP.has(w) && re(w).test(t)));
  const sts = STS.filter(s => re(s).test(t)), ag = AGS.filter(a => re(a).test(t)).sort((x, y) => y.length - x.length)[0];
  const one = ALL.find(p => t.includes(p.c.toLowerCase()) || (p.n.length >= 12 && t.includes(p.n.toLowerCase())));
  const src = `<small>From the ${mon(D.run)} run. Prototype assistant: simple keyword rules over this dashboard's data.</small>`;
  if (one && one.f) return `<b><a href="#/p/${one.c}">${esc(one.n)}</a></b> (${one.c}, ${esc(tc(one.st))}): ${STAT[one.f].toLowerCase()}, last reported ${mon(one.lm)}. It is no longer ongoing, so it is not scored. Its report shows how it went: date moved ${one.sl > 0 ? '+' + one.sl + ' months' : 'none'}, cost growth ${one.cg > .005 ? '+' + pc(one.cg) : 'none'}.${src}`;
  if (one) return `<b><a href="#/p/${one.c}">${esc(one.n)}</a></b> (${one.c}, ${esc(tc(one.st))}): ${NM[one.b].toLowerCase()}, ${one.pp}% chance of slipping 3+ months in the next 6. ${one.nd ? `If it slips, the date moves about ${one.ds} months to ${mon(one.nd)}. ` : ''}Cost-rise risk ${pc(one.pc)}.<br><br><b>Why flagged:</b> ${one.w.map(esc).join('; ')}.<br><b>First suggested step:</b> ${ACT[one.adv[0]].t}.${src}`;
  if (/agenc|perform|scorecard|contractor/.test(t)) {
    const A = D.agencies, f = (v, rev) => (rev ? A.slice().reverse() : A).filter(a => a.v === v).slice(0, 4).map(a => `${esc(a.a)} (${pc(a.o)} slipped vs ${pc(a.e)} expected)`).join(', ') || 'none', x = ag && A.find(a => a.a === ag);
    return (x ? `${esc(x.a)}: ${pc(x.o)} of its projects slipped against ${pc(x.e)} expected for its mix, so it is ${x.v === 'as expected' ? 'about as expected' : x.v + ' than expected'}. Plain rank #${x.rawRank}, fair rank #${x.fairRank}.` : `<b>Better than expected:</b> ${f('better')}.<br><b>Worse than expected:</b> ${f('worse', 1)}.`) + ' See the <a href="#/agencies">Agencies</a> page.' + src;
  }
  const base = P.filter(p => (!secs.length || secs.includes(p.s)) && (!sts.length || sts.includes(p.st)) && (!ag || p.a === ag)), S = band ? base.filter(p => p.b === band) : base;
  const filt = secs.length || sts.length || ag || band, scope = [...secs.map(tc), ...sts.map(tc), ag, band && NM[band].toLowerCase()].filter(Boolean).join(', ') || 'all projects';
  const kind = /how many|count|number of/.test(t) ? 'count' : /due|soon|deadline|commission|month/.test(t) ? 'due' : /cost|price|budget|overrun/.test(t) ? 'cost' : /top|highest|riskiest|worst|most|list|which|show|risk/.test(t) || filt ? 'top' : null;
  if (!kind) return `I can answer things like: which projects are at highest risk in a sector, state or agency; how many are high risk; what is due in the next 6 months; which have the highest cost-rise risk; how an agency is doing; or why a named project is flagged.${src}`;
  if (!S.length || (kind === 'count' && !base.length)) return `No projects match (${esc(scope)}).${src}`;
  if (kind === 'count') return `${base.length.toLocaleString('en-IN')} projects match (${esc([...secs.map(tc), ...sts.map(tc), ag].filter(Boolean).join(', ') || 'all projects')}): ${['red', 'amber', 'green'].map(b => `${base.filter(p => p.b === b).length} ${NM[b].toLowerCase()}`).join(', ')}.${src}`;
  if (kind === 'due') { const d = (band ? S : S.filter(p => p.b === 'red')).filter(p => p.ml != null && p.ml >= 0 && p.ml <= 6); return `${d.length} ${band ? '' : 'high-risk '}projects (${esc(scope)}) are due within 6 months. Top 5 by risk:${plist(d.slice(0, 5), p => `${p.pp}% risk, due ${mon(p.ra)}`)}${src}`; }
  if (kind === 'cost') return `Highest chance of a cost rise of 5% or more (${esc(scope)}):${plist(S.slice().sort((a, b) => b.pc - a.pc).slice(0, 5), p => `${pc(p.pc)} cost-rise risk`)}${src}`;
  return `Top 5 by delay risk (${esc(scope)}), out of ${S.length.toLocaleString('en-IN')} matching:${plist(S.slice(0, 5), p => `${p.pp}% risk`)}${src}`;
}
function ask() {
  const ex = ['Which projects are at highest risk in Railways?', 'How many high risk projects are in Bihar?', 'Which agencies are worse than expected?', 'High risk projects due in the next 6 months', 'Why is ' + P[0].n + ' flagged?'];
  return `<div class="wrap pg"><h1 class="h2">Ask</h1><p class="sub">Ask in plain language and get an answer from this dashboard's data, with links to the projects. This is a prototype assistant built on keyword rules. The full system will use an LLM grounded on the same data.</p>
  <div class="card ask"><div id="chat" aria-live="polite"></div><div class="exs">${ex.map(x => `<button type="button">${esc(x)}</button>`).join('')}</div><form id="askf"><input id="aq" type="text" autocomplete="off" placeholder="Type a question" aria-label="Your question"><button class="btn">Ask</button></form></div></div>`;
}
function wireAsk() {
  const log = $('#chat'), draw = () => { log.innerHTML = chat.map(m => `<div class="msg q">${esc(m.q)}</div><div class="msg a">${m.a}</div>`).join(''); };
  const send = q => { q = q.trim(); if (!q) return; chat.push({ q, a: answer(q) }); draw(); $('#aq').value = ''; log.lastElementChild.scrollIntoView({ block: 'nearest' }); };
  $('#askf').onsubmit = e => { e.preventDefault(); send($('#aq').value); };
  document.querySelectorAll('.exs button').forEach(b => (b.onclick = () => send(b.textContent)));
  draw();
}

const prog = (l, v, c, note = '') => v == null ? '' : `<div class="sig"><span>${l}</span><div class="track"><i style="--w:${Math.min(100, Math.max(0, v * 100))}%;background:${c}"></i></div><em>${pc(v)}</em></div>${note ? `<p class="ev" style="margin:-2px 0 8px">${note}</p>` : ''}`;
const progress = p => `<div class="card prog" style="margin-top:20px"><h2 class="ct">How much is done</h2><p class="cs">Progress at the ${p.f ? 'last report on file' : mon(D.run) + ' report'}. Time used above 100% means the planned time has run out.</p>${prog('Money spent', p.fp, 'var(--blue)')}${prog('Time used', p.te, 'var(--mut)')}${p.ph == null ? '<p class="cs" style="margin-top:6px">Physical progress is not available for this project.</p>' : prog('Physical progress', p.ph / 100, 'var(--grn)', p.phe ? 'Estimated by a model (about 13 points off on average), not printed in the report.' : 'As printed in the report.')}</div>`;

function past(p) { // not ongoing, so not scored and no prediction; every project still gets a report of how it performed
  const ST = { completed: 'Reported as completed, so there is nothing left to predict. This report shows how it actually performed.', deleted_or_frozen: 'Marked deleted or frozen in the reports. It is no longer tracked, so there is no prediction.', dropped_unclassified: 'Dropped from the monthly reports without a completion mark, so its final status is not clear and there is no prediction.' };
  const H = p.h, lab = H.m.map(i => 2010 + Math.floor(i / 12) + '-' + String(i % 12 + 1).padStart(2, '0')), sc = (x, k) => x.map(v => (v == null ? null : v / k)), vals = x => x.filter(v => v != null);
  const te = sc(H.te, 100), fp = sc(H.fp, 100), ph = sc(H.ph, 100), cg = sc(H.cg, 100), sl = H.sl;
  const chart = (series, aria, o) => lab.length > 1 && series.some(s => vals(s.v).length) ? line(lab, series, o.ymax, aria, o) : '<p class="cs">Not enough reports on file to draw this chart.</p>';
  const smin = Math.min(0, ...vals(sl)), cmin = Math.min(0, ...vals(cg));
  const progC = chart([{ name: 'Time used', v: te, c: 'var(--mut)', dash: 1 }, { name: 'Money spent', v: fp, c: 'var(--blue)', area: 1, dots: 1 }, ...(vals(ph).length ? [{ name: H.phe ? 'Physical progress (estimated)' : 'Physical progress', v: ph, c: 'var(--grn)', dots: 1 }] : [])], 'Time used, money spent and physical progress by report month', { ymax: Math.ceil(Math.max(1, ...vals(te), ...vals(fp), ...vals(ph)) / .2) * .2 });
  const slipC = chart([{ name: 'Commissioning date moved', v: sl, c: 'var(--red)', area: 1, dots: 1 }], 'Months the commissioning date had moved, by report month', { ymax: nice(Math.max(1, ...vals(sl))), ymin: smin < 0 ? -nice(-smin) : 0, vf: v => Math.round(v) + ' mo' });
  const costC = chart([{ name: 'Cost estimate vs original', v: cg, c: 'var(--amb)', area: 1, dots: 1 }], 'Cost estimate growth against the original cost, by report month', { ymax: Math.ceil(Math.max(.1, ...vals(cg)) * 10) / 10, ymin: cmin < 0 ? -Math.ceil(-cmin * 10) / 10 : 0 });
  const how = [p.ro && p.ra ? (p.sl > 0 ? `Planned for ${mon(p.ro)}. The last anticipated date was ${mon(p.ra)}, ${p.sl} months later.` : `Planned for ${mon(p.ro)}. The last anticipated date was ${mon(p.ra)}, on time or earlier.`) : 'The original or the final commissioning date is not available.',
    p.co && p.ca ? `The cost estimate went from ${inr(p.co, ' Cr')} to ${inr(p.ca, ' Cr')} (${p.cg > .005 ? '+' + pc(p.cg) : p.cg < -.005 ? pc(p.cg) : 'no change'}).` : 'Cost figures are not available.',
    `At the last report ${pc(p.fp)} of the money was spent and ${pc(p.te)} of the planned time was used.`, `On file for ${p.nr} monthly reports, from ${mon(p.fm)} to ${mon(p.lm)}.`];
  const f = [['Final status', STAT[p.f]], ['First reported', mon(p.fm)], ['Last reported', mon(p.lm)], ['Reports on file', p.nr], ['Original cost', inr(p.co, ' Cr')], ['Last anticipated cost', inr(p.ca, ' Cr')], ['Spent at last report', inr(p.ex, ' Cr')], ['Approved', mon(p.ap)], ['Original completion', mon(p.ro)], ['Last anticipated completion', mon(p.ra)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  return `<div class="wrap pg">
  <div class="ph"><div><h1 class="h2" style="font-size:30px">${esc(p.n)}</h1><div class="meta"><span class="chip plain">${STAT[p.f]}</span><span class="chip plain">${p.c}</span><span class="chip plain">${esc(tc(p.s))}</span><span class="chip plain">${esc(p.a)}</span><span class="chip plain">${esc(tc(p.st))}</span></div></div><button class="btn noprint" onclick="print()">Print report</button></div>
  <div class="top3"><div class="card tile"><span>Final status</span><b style="font-size:26px">${STAT[p.f]}</b><small>last reported ${mon(p.lm)}</small></div><div class="tiles">
    <div class="card tile"><span>Commissioning date moved</span><b>${p.sl > 0 ? '+' + p.sl + ' mo' : p.sl == null ? '–' : 'None'}</b><small>vs the original plan</small></div>
    <div class="card tile"><span>Cost growth</span><b>${p.cg > .005 ? '+' + pc(p.cg) : 'None'}</b><small>vs the original cost</small></div>
    <div class="card tile"><span>Physical progress</span><b>${p.ph == null ? '–' : pc(p.ph / 100)}</b><small>${p.ph == null ? 'not available' : p.phe ? 'estimated' : 'printed in the report'}</small></div></div></div>
  <div class="card" style="margin-top:20px"><h2 class="ct">Not scored</h2><p class="cs">${ST[p.f]}</p></div>
  ${progress(p)}
  <div class="card" style="margin-top:20px"><h2 class="ct">How it performed</h2><p class="cs">Summary from the reports on file</p><ul class="why">${how.map(x => `<li><i class="dot"></i><span>${esc(x)}</span></li>`).join('')}</ul></div>
  <div class="grid2"><div class="card"><h2 class="ct">Progress over its life</h2><p class="cs">Time used against money spent${vals(ph).length ? ' and physical progress' : ''}, up to 30 reports across its life</p>${progC}</div>
  <div class="card"><h2 class="ct">Delay over its life</h2><p class="cs">Months the commissioning date had moved from the original plan</p>${slipC}</div></div>
  <div class="grid2"><div class="card"><h2 class="ct">Cost over its life</h2><p class="cs">How far the cost estimate was above the original</p>${costC}</div>
  <div class="card"><h2 class="ct">Project facts</h2><p class="cs">From the reports on file</p><dl>${f}</dl></div></div>
  <div class="card" style="margin-top:20px"><h2 class="ct">Schedule</h2><p class="cs">Red is the delay up to the last report</p>${timeline(p, p.lm, 'Last report')}</div></div>`;
}

function project(c) {
  const p = byC[c];
  if (!p) return `<div class="wrap pg"><a class="crumb" href="#/">← Overview</a><p>Project not found.</p></div>`;
  if (p.f) return past(p);
  const sig = [['Date already moved', p.sig[0]], ['Time ahead of money', p.sig[1]], ['Cost growth', p.sig[2]], ['Commissioning is near', p.sig[3]]]
    .map(([l, v]) => `<div class="sig"><span>${l}</span><div class="track"><i class="${v >= 66 ? 'red' : v >= 33 ? 'amber' : 'green'}" style="--w:${v}%;background:var(--${v >= 66 ? 'red' : v >= 33 ? 'amb' : 'grn'})"></i></div><em>${v}</em></div>`).join('');
  const ymax = Math.ceil(Math.max(1, ...p.hte.filter(x => x != null), ...p.hfp.filter(x => x != null)) / .4) * .4;
  const ml = p.ml == null ? '–' : p.ml < 0 ? -p.ml + ' mo over' : p.ml + ' mo';
  const f = [['Original cost', inr(p.co, ' Cr')], ['Anticipated cost', inr(p.ca, ' Cr')], ['Spent so far', inr(p.ex, ' Cr')], ['Approved', mon(p.ap)], ['Original completion', mon(p.ro)], ['Current completion', mon(p.ra)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const cb = p.pc >= COST_HI ? 'red' : p.pc >= CB * 1.5 ? 'amber' : 'green';
  const sa = avg(secOf[p.s], x => x.p), aa = avg(P, x => x.p), top = Math.max(1, Math.ceil(P.filter(x => x.p >= p.p).length / P.length * 100)), secP = secOf[p.s];
  const peers = hbar([{ l: 'This project', v: p.p, k: p.b }, { l: 'Sector average', v: sa, k: 'brand' }, { l: 'All projects', v: aa, k: 'mut' }], v => pc(v));
  const sm = p.sim, sb = sm.s >= .5 ? 'red' : sm.s >= .25 ? 'amber' : 'green', rl = p.rs.length ? p.rs.map(t => [t, null]) : (D.rsec[p.s]?.t || []).slice(0, 3);
  const similar = `<div class="card" style="margin-top:20px"><h2 class="ct">Similar past projects</h2><p class="cs">The ${sm.n} closest matches from the last 2 years: same sector, similar progress, date and cost</p>
    <div class="pred"><div><span>Slipped 3+ months</span><b class="${sb}">${pc(sm.s)}</b><p>of those ${sm.n} projects slipped within 6 months${sm.smo ? `, by a median of ${sm.smo} months` : ''}.</p></div>
    <div class="wide"><span>${p.rs.length ? "Reasons already given in this project's reports" : `Reasons most often given for delayed ${esc(tc(p.s))} projects`}</span><ul class="why" style="margin-top:8px">${rl.filter(([t]) => REASON[t]).map(([t, v]) => `<li><i class="dot"></i><span><b>${REASON[t][0]}</b>${v != null ? ` (${pc(v)} of delayed projects)` : ''}. ${REASON[t][1]}</span></li>`).join('') || '<li><span>No stated reasons on file for this sector.</span></li>'}</ul></div></div>
    <p class="cs" style="margin:12px 0 0">Reasons come from the text of past reports (keyword match). The fixes are standard practice written by the team, not learned from the data.</p></div>`;
  return `<div class="wrap pg">
  <div class="ph"><div><h1 class="h2" style="font-size:30px">${esc(p.n)}</h1><div class="meta">${chip(p.b)}<span class="chip plain">${p.c}</span><span class="chip plain">${esc(tc(p.s))}</span><span class="chip plain">${esc(p.a)}</span><span class="chip plain">${esc(tc(p.st))}</span></div></div><button class="btn noprint" onclick="print()">Print report</button></div>
  <div class="top3"><div class="card">${gauge(p)}</div><div class="tiles">
    <div class="card tile"><span>Commissioning date moved</span><b>${p.sl > 0 ? '+' + p.sl + ' mo' : 'None'}</b><small>vs the original plan</small></div>
    <div class="card tile"><span>Cost growth</span><b>${p.cg > .005 ? '+' + pc(p.cg) : 'None'}</b><small>vs the original cost</small></div>
    <div class="card tile"><span>Time to commissioning</span><b>${ml}</b><small>${mon(p.ra)}</small></div></div></div>
  ${progress(p)}
  <div class="card" style="margin-top:20px"><h2 class="ct">Prediction for the next 6 months</h2><p class="cs">Three model outputs for this project, scored on the ${mon(D.run)} report</p><div class="pred">
    <div><span>Delay risk</span><b class="${p.b}">${p.pp}%</b><p>chance the commissioning date moves 3 or more months.</p></div>
    <div><span>Date if it slips</span><b>${p.nd ? '+' + p.ds + ' mo' : '–'}</b><p>${p.nd ? `If it slips, projects like this usually move about ${p.ds} months, to ${mon(p.nd)}.` : 'No anticipated date to shift.'}</p></div>
    <div><span>Cost-rise risk</span><b class="${cb}">${pc(p.pc)}</b><p>chance the cost estimate goes up 5% or more. The average project is ${pc(CB)}.</p></div></div></div>
  <div class="card" style="margin-top:20px"><h2 class="ct">Suggested next steps</h2><p class="cs">Rule-based from this project's own numbers. For discussion, not an order.</p><ul class="steps">${p.adv.map(k => `<li><span class="chip ${p.b}">${PRI[p.b]}</span><div><b>${ACT[k].t}</b><p>${ACT[k].f(p)}</p>${ev(k) ? `<p class="ev">${ev(k)}</p>` : ''}</div><em>${ACT[k].who}</em></li>`).join('')}</ul></div>
  ${similar}<div class="grid2"><div class="card"><h2 class="ct">Why this project is flagged</h2><p class="cs">Plain checks on the data, shown next to the model score</p><ul class="why">${p.w.map(x => `<li><i class="dot ${p.b}"></i><span>${esc(x)}</span></li>`).join('')}</ul></div>
  <div class="card"><h2 class="ct">Warning signals</h2><p class="cs">0 is calm, 100 is the strongest signal</p>${sig}</div></div>
  <div class="grid2"><div class="card"><h2 class="ct">Time used vs money spent</h2><p class="cs">If time runs ahead of money, the plan is slipping</p>${line(D.hm, [{ name: 'Time used', v: p.hte, c: 'var(--mut)', dash: 1 }, { name: 'Money spent', v: p.hfp, c: 'var(--blue)', area: 1, dots: 1 }], ymax, 'Time used and money spent by report month')}</div>
  <div class="card"><h2 class="ct">Risk compared with peers</h2><p class="cs">In the top ${top}% riskiest of all ${P.length.toLocaleString('en-IN')} projects</p>${peers}<dl class="one" style="margin-top:14px"><div><dt>Rank overall</dt><dd>#${P.indexOf(p) + 1} of ${P.length.toLocaleString('en-IN')}</dd></div><div><dt>Rank in sector</dt><dd>#${secP.indexOf(p) + 1} of ${secP.length.toLocaleString('en-IN')}</dd></div><div><dt>High risk in this sector</dt><dd>${pc(secP.filter(x => x.b === 'red').length / secP.length)}</dd></div></dl></div></div>
  <div class="grid2"><div class="card"><h2 class="ct">Schedule</h2><p class="cs">Red is the delay so far, amber is the delay the model expects next</p>${timeline(p)}</div>
  <div class="card"><h2 class="ct">Project facts</h2><p class="cs">From the latest report</p><dl>${f}</dl></div></div>
  <p class="cs" style="margin-top:14px">Delay risk = the model's estimated chance that the anticipated commissioning date moves 3 or more months within the next 6 months. Small prototype model trained on the last 2 years of reports.</p></div>`;
}

const st = { b: 'all', s: 'all', q: '', o: 'risk', n: 50 };
function list() {
  const secs = [...new Set(ALL.map(p => p.s))].sort();
  return `<div class="wrap pg"><h1 class="h2">Projects</h1><p class="sub">All ${ALL.length.toLocaleString('en-IN')} projects on file: ${P.length.toLocaleString('en-IN')} ongoing and scored in the ${mon(D.run)} run, ${PAST.length.toLocaleString('en-IN')} completed or closed</p>
  <div class="card filters"><div class="seg-b" id="bands">${['all', 'red', 'amber', 'green', 'past'].map(b => `<button data-b="${b}" aria-pressed="${st.b === b}">${b === 'all' ? 'All' : b === 'past' ? 'Completed or closed' : NM[b]}</button>`).join('')}</div>
  <select id="sec" aria-label="Sector"><option value="all">All sectors</option>${secs.map(s => `<option value="${esc(s)}" ${st.s === s ? 'selected' : ''}>${esc(tc(s))}</option>`).join('')}</select>
  <input id="flt" type="search" placeholder="Filter by name, code, state or agency" value="${esc(st.q)}" aria-label="Filter">
  <select id="ord" aria-label="Sort"><option value="risk">Highest risk first</option><option value="low">Lowest risk first</option><option value="cost">Biggest cost growth</option><option value="delay">Biggest date move</option></select><button class="btn" id="clr" type="button">Clear filters</button></div>
  <div class="card"><div class="tw"><table>${thead.replace('Slip risk', 'Slip risk or status')}<tbody id="tb"></tbody></table></div><div class="more"><span id="cnt"></span><button class="btn" id="more">Show 50 more</button></div></div></div>`;
}
function fillList() {
  const o = { risk: (a, b) => (b.p ?? -1) - (a.p ?? -1), low: (a, b) => (a.p ?? 2) - (b.p ?? 2), cost: (a, b) => (b.cg ?? -9) - (a.cg ?? -9), delay: (a, b) => (b.sl ?? -9) - (a.sl ?? -9) }[st.o];
  const r = ALL.filter(p => (st.b === 'all' || (st.b === 'past' ? p.f : p.b === st.b)) && (st.s === 'all' || p.s === st.s) && (!st.q || st.q.split(/\s+/).every(x => p.hay.includes(x)))).sort(o);
  const on = [st.b !== 'all' && (st.b === 'past' ? 'Completed or closed' : NM[st.b]), st.s !== 'all' && tc(st.s), st.q && '"' + st.q + '"'].filter(Boolean).join(' + ');
  $('#tb').innerHTML = r.slice(0, st.n).map(row).join('') || `<tr><td colspan="6" class="none">No projects match these filters (${esc(on)}). Press Clear filters.</td></tr>`;
  $('#cnt').textContent = `Showing ${Math.min(st.n, r.length)} of ${r.length}`; $('#more').hidden = r.length <= st.n;
  requestAnimationFrame(() => app.classList.add('on'));
}
function wireList() {
  const upd = () => { st.n = 50; fillList(); };
  $('#bands').onclick = e => { const b = e.target.dataset.b; if (!b) return; st.b = b; document.querySelectorAll('#bands button').forEach(x => x.setAttribute('aria-pressed', x.dataset.b === b)); upd(); };
  $('#sec').onchange = e => { st.s = e.target.value; upd(); };
  $('#flt').oninput = e => { st.q = e.target.value.trim().toLowerCase(); upd(); };
  $('#ord').value = st.o; $('#ord').onchange = e => { st.o = e.target.value; upd(); };
  $('#more').onclick = () => { st.n += 50; fillList(); };
  $('#clr').onclick = () => { Object.assign(st, { b: 'all', s: 'all', q: '', o: 'risk', n: 50 }); route(); };
  fillList();
}

/* ---------- router + effects ---------- */
function countUp() {
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, suf = el.dataset.suffix || '', t0 = performance.now();
    const f = t => { const k = rm ? 1 : Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * e).toLocaleString('en-IN') + suf; if (k < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
}
const PAGES = { '/': home, '/predict': predict, '/actions': actions, '/agencies': agencies, '/ask': ask, '/projects': list }, NAV = { '/': 'home', '/predict': 'predict', '/actions': 'actions', '/agencies': 'agencies', '/ask': 'ask', '/projects': 'projects' };
function route() {
  const h = location.hash.slice(1) || '/', m = h.match(/^\/p\/(.+)$/);
  app.classList.remove('on'); app.style.animation = 'none'; void app.offsetWidth; app.style.animation = '';
  const LB = { '/predict': 'Predictions', '/actions': 'Suggestions', '/agencies': 'Agencies', '/ask': 'Ask', '/projects': 'Projects' }, code = m && decodeURIComponent(m[1]);
  const crumbs = h === '/' ? '' : `<div class="wrap crumbs noprint" role="navigation" aria-label="Breadcrumb"><a href="#/">Home</a><span>›</span>${m ? `<a href="#/projects">Projects</a><span>›</span>${esc(code)}` : LB[h] || ''}</div>`;
  app.innerHTML = crumbs + (m ? project(code) : (PAGES[h] || home)());
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.dataset.nav === (m ? 'projects' : NAV[h] || 'home')));
  if ($('#tb')) wireList(); if ($('#askf')) wireAsk();
  window.scrollTo(0, 0); countUp(); requestAnimationFrame(() => requestAnimationFrame(() => app.classList.add('on')));
}
$('#run').textContent = 'Data month: ' + mon(D.run); $('#fm').textContent = mon(D.run);
document.querySelectorAll('.ctl button').forEach(b => (b.onclick = () => { app.style.zoom = b.dataset.z; document.querySelectorAll('.ctl button').forEach(x => x.setAttribute('aria-pressed', x === b)); }));
document.addEventListener('click', e => {
  const tr = e.target.closest('tr[data-go]'), ag = e.target.closest('tr[data-ag]');
  if (tr && !e.target.closest('a')) go(tr.dataset.go);
  if (ag) { st.q = ag.dataset.ag.toLowerCase(); st.b = st.s = 'all'; location.hash = '#/projects'; }
});
document.addEventListener('mousemove', e => {
  const t = e.target.closest && e.target.closest('[data-tip]');
  tip.classList.toggle('show', !!t); if (!t) return;
  tip.innerHTML = t.dataset.tip; tip.style.left = Math.min(e.clientX + 14, innerWidth - 270) + 'px'; tip.style.top = e.clientY + 16 + 'px';
});
wireSearch(); addEventListener('hashchange', route); route();
