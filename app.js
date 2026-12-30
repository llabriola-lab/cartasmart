'use strict';
(() => {
  const APP = 'CartaSmart';
  const KEY = 'cartasmart.v1';
  const CAP = window.capacitorExports?.Capacitor;
  const NATIVE = !!CAP?.isNativePlatform?.();
  const Fs = window.capacitorFilesystemPluginCapacitor || window.capacitorFilesystem, Shr = window.capacitorShare?.Share, AppP = window.capacitorApp?.App;
  const VERSION = '1.0.0';
  const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
  const MESI_B = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
  const DOW_FULL = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  const STATI = ['Cliente', 'Possibile', 'Riprovare', 'Zero'];
  const TYPE_ICO = { bar: '☕', ristorante: '🍽️', trattoria: '🍽️', pizzeria: '🍕', frutteria: '🍎', tabaccheria: '🚬', forno: '🥖', pasticceria: '🧁', feste: '🎉' };

  let S;
  const now = new Date();
  const UI = { tab: 'home', y: now.getFullYear(), m: now.getMonth() + 1, hy: now.getFullYear(), oF: 'tutti', cQ: '', cSt: 'Cliente', cPl: '', gView: 'magazzino', sQ: '', lQ: '', persisted: null };

  function defaultState() {
    return { app: 'cartasmart', settings: { commission: 10, lastBackup: null, autoBackup: true, autoAt: null, autoErr: '', sort: { stock: 'az', list: 'orig', clients: 'tot', orders: 'date' } }, clients: [], orders: [], purchases: [], stock: [], stockHistory: {}, pricelists: [] };
  }
  function normalize(o) {
    const d = defaultState();
    const n = { ...d, settings: { ...d.settings, ...(o.settings || {}) } };
    n.settings.sort = { ...d.settings.sort, ...(o.settings?.sort || {}) };
    for (const k of ['clients', 'orders', 'purchases', 'stock', 'pricelists']) n[k] = Array.isArray(o[k]) ? o[k].map(x => ({ ...x })) : [];
    n.stockHistory = { ...(o.stockHistory || {}) };
    n.clients.forEach(c => { for (const k of ['name', 'type', 'place', 'address', 'contact', 'phone', 'status', 'notes', 'lamps']) c[k] = c[k] || ''; if (!STATI.includes(c.status)) c.status = 'Possibile'; });
    n.orders.forEach(x => { x.amount = Number(x.amount) || 0; x.invoiced = !!x.invoiced; x.note = x.note || ''; if (x.invoiced) x.rate = x.rate == null || x.rate === '' ? Number(n.settings.commission) || 0 : Number(x.rate); else delete x.rate; });
    n.purchases.forEach(x => { x.value = Number(x.value) || 0; x.personal = Number(x.personal) || 0; x.sold = x.sold === null || x.sold === undefined || x.sold === '' ? null : Number(x.sold); x.note = x.note || ''; });
    n.stock.forEach(s => { s.qty = Number(s.qty) || 0; s.price = Number(s.price) || 0; });
    n.pricelists.forEach(l => { l.items = Array.isArray(l.items) ? l.items.map(i => ({ ...i })) : []; l.note = l.note || ''; l.kind = l.kind || 'cliente'; });
    return n;
  }
  function load() {
    try { const raw = localStorage.getItem(KEY); S = raw ? normalize(JSON.parse(raw)) : defaultState(); }
    catch (e) { S = defaultState(); }
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch (e) { toast('Errore nel salvataggio: ' + e.message); }
  }
  function save() { persist(); scheduleAuto(); }

  // ---------- salvataggio automatico in Documenti/CartaSmart ----------
  const AUTO_DIR = APP, AUTO_KEEP = 30, AUTO_RE = /^CartaSmart-backup-\d{4}-\d{2}-\d{2}.*\.json$/;
  const autoOn = () => NATIVE && !!Fs?.Filesystem && S.settings.autoBackup !== false;
  let autoTimer = null, autoBusy = false;
  function scheduleAuto() { if (!autoOn()) return; clearTimeout(autoTimer); autoTimer = setTimeout(autoBackup, 4000); }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('il telefono non ha risposto in tempo')), ms))]);
  async function autoBackup(force) {
    clearTimeout(autoTimer); autoTimer = null;
    const why = !NATIVE ? 'funziona solo nell\'app installata' : !Fs?.Filesystem ? 'manca il modulo file dell\'app' : S.settings.autoBackup === false ? 'il salvataggio automatico è spento'
      : autoBusy ? 'sto già salvando, riprova tra qualche secondo' : (!S.orders.length && !S.clients.length) ? 'non ci sono ancora dati da salvare: importa prima i dati iniziali' : '';
    if (why) { if (force) toast('Copia non salvata: ' + why, null, null, 6000); return false; }
    autoBusy = true;
    if (force) toast('Salvataggio in corso…');
    const { Filesystem, Directory, Encoding } = Fs;
    const name = `${APP}-backup-${todayStr()}.json`;
    const data = JSON.stringify({ app: 'cartasmart', kind: 'backup-automatico', exportedAt: new Date().toISOString(), ...S });
    const write = path => withTimeout(Filesystem.writeFile({ path, data, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true }), 20000).then(() => path);
    let ok = false;
    try {
      // un file al giorno; se quello di oggi è di un'installazione precedente, ne crea uno con un nome nuovo
      let path;
      try { path = await write(`${AUTO_DIR}/${name}`); } catch (e) { path = await write(`${AUTO_DIR}/${name.replace('.json', '-' + Date.now().toString(36) + '.json')}`); }
      S.settings.autoAt = Date.now(); S.settings.autoErr = ''; S.settings.autoFile = path; ok = true;
      try {
        const r = await Filesystem.readdir({ path: AUTO_DIR, directory: Directory.Documents });
        const files = (r.files || []).map(f => typeof f === 'string' ? f : f.name).filter(n => AUTO_RE.test(n)).sort();
        const days = [...new Set(files.map(n => n.slice(18, 28)))].sort();
        const old = new Set(days.slice(0, Math.max(0, days.length - AUTO_KEEP)));
        for (const n of files) if (old.has(n.slice(18, 28))) await Filesystem.deleteFile({ path: `${AUTO_DIR}/${n}`, directory: Directory.Documents }).catch(() => {});
      } catch (e) { /* la pulizia dei vecchi file non è indispensabile */ }
    } catch (e) { S.settings.autoErr = String(e?.message || e); }
    finally { autoBusy = false; persist(); }
    if (force) toast(ok ? `Copia salvata: Documents/${S.settings.autoFile} (${Math.round(data.length / 1024)} KB)` : 'Salvataggio non riuscito: ' + S.settings.autoErr, null, null, 7000);
    return ok;
  }

  // ---------- utilities ----------
  const $ = (s, el = document) => el.querySelector(s);
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => ymd(new Date());
  const ymKey = (y, m) => `${y}-${pad(m)}`;
  const addMonth = (y, m, k) => { const t = y * 12 + (m - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const round2 = n => Math.round(n * 100) / 100;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = n => (n || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
  const num2 = n => (n || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const numQ = n => (n || 0).toLocaleString('it-IT', { maximumFractionDigits: 2 });
  const pct = n => isFinite(n) ? Math.round(n * 100) + '%' : '–';
  const compact = n => Math.abs(n) >= 1000 ? (n / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + 'k' : Math.round(n).toLocaleString('it-IT');
  const fmtDate = s => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`;
  const fmtDM = s => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
  const fmtDay = s => { const d = new Date(s + 'T12:00'); return `${DOW_FULL[d.getDay()]} ${d.getDate()} ${MESI[d.getMonth()].toLowerCase()}`; };
  const daysAgo = s => Math.round((new Date(todayStr() + 'T12:00') - new Date(s + 'T12:00')) / 864e5);
  function parseAmount(v) {
    let s = String(v).trim().replace(/[\s€]/g, '');
    if (!s) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return round2(parseFloat(s));
  }
  const sumBy = (arr, f) => round2(arr.reduce((a, x) => a + (Number(f(x)) || 0), 0));
  const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0);
  const cmpTxt = (a, b) => String(a || '').localeCompare(String(b || ''), 'it', { sensitivity: 'base', numeric: true });
  const cmpNum = (a, b) => (a ?? Infinity) - (b ?? Infinity);
  const SORTS = {
    stock: [['az', 'Nome A→Z'], ['za', 'Nome Z→A'], ['pu', 'Prezzo crescente'], ['pd', 'Prezzo decrescente'], ['vd', 'Valore più alto'], ['qd', 'Più pezzi'], ['qu', 'Meno pezzi'], ['orig', 'Come nell\'Excel']],
    list: [['orig', 'Come nel listino'], ['az', 'Nome A→Z'], ['za', 'Nome Z→A'], ['pu', 'Prezzo crescente'], ['pd', 'Prezzo decrescente'], ['code', 'Codice articolo']],
    clients: [['tot', 'Più venduto nell\'anno'], ['az', 'Nome A→Z'], ['za', 'Nome Z→A'], ['last', 'Ultimo ordine'], ['place', 'Zona']],
    orders: [['date', 'Per giorno'], ['ad', 'Importo più alto'], ['au', 'Importo più basso'], ['az', 'Cliente A→Z']],
  };
  const sortSel = k => `<select class="inp sortsel" id="sort-${k}" aria-label="Ordina">${SORTS[k].map(([v, l]) => `<option value="${v}" ${S.settings.sort[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  function sortItems(arr, mode, f) { // f: { name, price, qty, code }
    const a = arr.slice(); const nm = (x, y) => cmpTxt(f.name(x), f.name(y));
    const by = { az: nm, za: (x, y) => nm(y, x),
      pu: (x, y) => cmpNum(f.price(x), f.price(y)) || nm(x, y), pd: (x, y) => cmpNum(f.price(y) ?? -Infinity, f.price(x) ?? -Infinity) || nm(x, y),
      vd: (x, y) => (f.qty(y) * f.price(y)) - (f.qty(x) * f.price(x)) || nm(x, y), qd: (x, y) => f.qty(y) - f.qty(x) || nm(x, y), qu: (x, y) => f.qty(x) - f.qty(y) || nm(x, y),
      code: (x, y) => cmpTxt(f.code(x), f.code(y)) || nm(x, y) }[mode];
    return by ? a.sort(by) : a;
  }
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

  // ---------- calcoli ----------
  const defRate = () => Number(S.settings.commission) || 0;
  const rateOf = o => o.rate ?? defRate();
  const commOf = o => o.invoiced ? round2(o.amount * rateOf(o) / 100) : 0;
  const rateTxt = r => numQ(r) + '%';
  const clientOf = id => S.clients.find(c => c.id === id);
  const clientName = id => clientOf(id)?.name || 'Cliente eliminato';
  const typeIcon = c => TYPE_ICO[norm(c?.type)] || (c ? '🏪' : '•');
  const clientByName = name => { const k = norm(name); return S.clients.find(c => norm(c.name) === k); };
  const ordersIn = p => S.orders.filter(o => o.date.startsWith(p));
  const purchasesIn = p => S.purchases.filter(x => x.date.startsWith(p)).sort(byDate);

  // Le vendite senza fattura del mese si collegano all'acquisto più recente (stesso mese) fatto prima dell'ordine.
  function linkMonth(ym) {
    const ps = purchasesIn(ym); const map = new Map(ps.map(p => [p.id, []]));
    const cash = ordersIn(ym).filter(o => !o.invoiced).sort(byDate);
    if (!ps.length) return { ps, map, free: cash };
    for (const o of cash) { let t = ps[0]; for (const p of ps) if (p.date <= o.date) t = p; map.get(t.id).push(o); }
    return { ps, map, free: [] };
  }
  const soldOf = (p, lk) => p.sold != null ? p.sold : sumBy((lk || linkMonth(p.date.slice(0, 7))).map.get(p.id) || [], o => o.amount);
  function monthStats(ym) {
    const os = ordersIn(ym);
    const cash = sumBy(os.filter(o => !o.invoiced), o => o.amount);
    const inv = sumBy(os.filter(o => o.invoiced), o => o.amount);
    const lk = linkMonth(ym);
    const buy = sumBy(lk.ps, p => p.value), personal = sumBy(lk.ps, p => p.personal);
    const sold = round2(sumBy(lk.ps, p => soldOf(p, lk)) + sumBy(lk.free, o => o.amount));
    const commission = sumBy(os, commOf);
    const gain = round2(sold - buy);
    return { n: os.length, nInv: os.filter(o => o.invoiced).length, cash, inv, commission, buy, personal, cost: round2(buy - personal), sold, gain, total: round2(gain + commission), nBuy: lk.ps.length };
  }
  function clientStats() {
    const y = todayStr().slice(0, 4); const m = new Map();
    for (const o of S.orders) {
      let s = m.get(o.client); if (!s) m.set(o.client, s = { n: 0, tot: 0, totY: 0, last: '', lastInv: false, rate: null, rateDate: '' });
      if (o.invoiced && o.date >= s.rateDate) { s.rate = rateOf(o); s.rateDate = o.date; }
      s.n++; s.tot += o.amount; if (o.date.startsWith(y)) s.totY += o.amount;
      if (o.date >= s.last) { s.last = o.date; s.lastInv = o.invoiced; }
    }
    return m;
  }
  function topClients(k, days = 120) {
    const from = ymd(new Date(Date.now() - days * 864e5)); const cnt = new Map();
    for (const o of S.orders) if (o.date >= from && clientOf(o.client)) cnt.set(o.client, (cnt.get(o.client) || 0) + 1);
    return [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([id]) => clientOf(id));
  }
  const stockValue = () => sumBy(S.stock, s => s.qty * s.price);
  const touchStock = () => { S.stockHistory[todayStr().slice(0, 7)] = stockValue(); };
  const markup = (sold, cost) => cost > 0 ? sold / cost - 1 : NaN;
  const years = () => { const ys = new Set([new Date().getFullYear()]); for (const o of S.orders) ys.add(+o.date.slice(0, 4)); for (const p of S.purchases) ys.add(+p.date.slice(0, 4)); return [...ys].sort((a, b) => b - a); };

  // ---------- render ----------
  const view = $('#view'), sheet = $('#sheet'), backdrop = $('#sheet-backdrop'), fileInput = $('#file-input');
  let sheetCtx = null;
  function render() {
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === UI.tab));
    const fn = { home: renderHome, ordini: renderOrdini, clienti: renderClienti, acquisti: renderAcquisti, magazzino: renderMagazzino }[UI.tab];
    view.innerHTML = fn();
    if (UI.tab === 'clienti') renderClientList();
    if (UI.tab === 'magazzino' && UI.gView === 'magazzino') renderStockList();
    bindBars();
  }
  const switcher = (lbl, prev, next) => `<div class="switcher"><button data-action="${prev}" aria-label="Precedente">‹</button><div class="lbl">${lbl}</div><button data-action="${next}" aria-label="Successivo">›</button></div>`;
  const orderItem = (o, showDate, byClient) => {
    const c = clientOf(o.client);
    const sub = byClient ? [o.invoiced ? 'Con fattura' : 'Senza fattura', o.note].filter(Boolean).join(' · ') : [showDate ? fmtDate(o.date) : '', c?.place, o.note].filter(Boolean).join(' · ');
    return `<li class="item" data-action="o-edit" data-id="${o.id}"><div class="ico" aria-hidden="true">${byClient ? '🧾' : typeIcon(c)}</div>
      <div class="grow"><div class="t">${esc(byClient ? fmtDate(o.date) : clientName(o.client))}${o.invoiced && !byClient ? '<span class="st fat">fattura</span>' : ''}</div><div class="s">${esc(sub || (o.invoiced ? 'Con fattura' : 'Senza fattura'))}</div></div>
      <div class="a right">${eur(o.amount)}${o.invoiced ? `<span class="sub">provv. ${eur(commOf(o))}${rateOf(o) !== defRate() ? ` (${rateTxt(rateOf(o))})` : ''}</span>` : ''}</div></li>`;
  };

  // ---------- HOME ----------
  function renderHome() {
    const t = todayStr(); const y = +t.slice(0, 4), m = +t.slice(5, 7);
    const st = monthStats(ymKey(y, m));
    let html = '';
    if (!S.orders.length && !S.clients.length) {
      html += `<div class="banner"><b>Benvenuto in ${APP}</b>Importa il file dei dati iniziali (clienti, ordini, acquisti, magazzino e listini del 2026) oppure inizia ad aggiungere ordini con il tasto +.
        <div class="btn-row"><button class="btn primary" data-action="import">Importa dati iniziali</button></div></div>`;
    } else {
      const lb = S.settings.lastBackup; const days = lb ? Math.floor((Date.now() - lb) / 864e5) : null;
      const autoOk = autoOn() && !S.settings.autoErr && S.settings.autoAt && Date.now() - S.settings.autoAt < 7 * 864e5;
      if (autoOn() && S.settings.autoErr) html += `<div class="banner warn"><b>Salvataggio automatico non riuscito</b>${esc(S.settings.autoErr)}<div class="btn-row"><button class="btn" data-action="settings">Apri le impostazioni</button></div></div>`;
      else if (days === null ? !autoOk : days >= (autoOk ? 30 : 14)) html += `<div class="banner warn"><b>${days === null ? 'Nessun backup su Drive ancora' : `Ultimo backup su Drive ${days} giorni fa`}</b>${autoOk ? 'Le copie automatiche restano sul telefono: ogni tanto salvane una anche su Drive.' : 'I dati vivono solo su questo telefono: salva un backup su Drive ogni tanto.'}
        <div class="btn-row"><button class="btn" data-action="backup">Fai il backup ora</button></div></div>`;
    }
    html += `<div class="card" data-action="tab" data-tab="ordini">
      <div class="muted small">Guadagno di ${MESI[m - 1].toLowerCase()} ${y}</div>
      <div class="hero num">${eur(st.total)}</div>
      <div class="small muted" style="margin-top:4px">Vendite ${eur(st.sold)} − acquisti ${eur(st.buy)} + provvigioni ${eur(st.commission)}</div>
      ${(([py, pm]) => { const ps = monthStats(ymKey(py, pm)); return ps.n || ps.nBuy ? `<div class="small muted">${MESI[pm - 1]}: ${eur(ps.total)} con ${ps.n} ordini</div>` : ''; })(addMonth(y, m, -1))}
      <div class="kpis">
        <div class="kpi"><div class="l">Senza fattura</div><div class="v">${eur(st.cash)}</div></div>
        <div class="kpi"><div class="l">Con fattura</div><div class="v">${eur(st.inv)}</div></div>
        <div class="kpi"><div class="l">Ordini</div><div class="v">${st.n}</div></div>
      </div></div>`;
    const top = topClients(9);
    if (top.length) html += `<div class="card"><h2>Nuovo ordine per…</h2><div class="chips">${top.map(c => `<button class="chip" data-action="o-new-client" data-id="${c.id}">${typeIcon(c)} ${esc(c.name)}</button>`).join('')}</div></div>`;
    const cs = clientStats();
    const idle = S.clients.filter(c => c.status === 'Cliente').map(c => ({ c, s: cs.get(c.id) })).filter(x => x.s && x.s.n >= 3 && daysAgo(x.s.last) > 21 && daysAgo(x.s.last) < 400).sort((a, b) => b.s.n - a.s.n).slice(0, 6);
    if (idle.length) html += `<div class="card"><h2>Da risentire</h2><ul class="list">${idle.map(({ c, s }) => `<li class="item" data-action="c-open" data-id="${c.id}"><div class="ico">${typeIcon(c)}</div>
      <div class="grow"><div class="t">${esc(c.name)}</div><div class="s">Ultimo ordine ${daysAgo(s.last)} giorni fa · ${s.n} ordini${c.notes ? ' · ' + esc(c.notes) : ''}</div></div></li>`).join('')}</ul>
      <div class="tiny muted" style="margin-top:6px">Clienti abituali che non ordinano da più di 3 settimane.</div></div>`;
    const recent = S.orders.slice().sort(byDate).reverse().slice(0, 8);
    if (recent.length) html += `<div class="card"><h2>Ultimi ordini</h2><ul class="list">${recent.map(o => orderItem(o, true)).join('')}</ul></div>`;
    html += renderYear();
    return html;
  }
  function renderYear() {
    const y = UI.hy; const rows = [];
    for (let mm = 1; mm <= 12; mm++) rows.push({ mm, ...monthStats(ymKey(y, mm)), stock: S.stockHistory[ymKey(y, mm)] });
    const tot = k => sumBy(rows, r => r[k]);
    const has = rows.filter(r => r.n || r.nBuy);
    UI.barRows = rows;
    let html = `<div class="card"><div class="row between"><h2 style="margin:0">Anno ${y}</h2><span class="hero num" style="font-size:22px">${eur(tot('total'))}</span></div>
      <div class="small muted">Guadagno vendite ${eur(tot('gain'))} + provvigioni ${eur(tot('commission'))}${has.length ? ` · media ${eur(tot('total') / has.length)} al mese` : ''}</div>
      <div class="row between" style="margin-top:8px"><button class="btn" data-action="hy-prev" aria-label="Anno precedente">‹ ${y - 1}</button><button class="btn" data-action="hy-next" aria-label="Anno successivo">${y + 1} ›</button></div>
      <div class="chart-box" id="bars-box" style="margin-top:6px">${barsSvg(rows.map(r => [Math.max(0, r.gain), r.commission]), ['var(--s1)', 'var(--s4)'], `Guadagno mensile ${y}`)}</div>
      <div class="legend-inline"><span style="--c:var(--s1)">Guadagno vendite</span><span style="--c:var(--s4)">Provvigioni</span></div></div>`;
    const cell = v => v ? num2(v) : '–';
    html += `<div class="table-wrap" style="margin-bottom:12px"><table class="grid"><thead><tr><th>Mese</th><th>Senza fattura</th><th>Con fattura</th><th>Provv.</th><th>Acquisti</th><th>Spesa/ omaggi</th><th>Vendita</th><th>Guadagno</th><th>Totale</th><th>Magazzino</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td>${MESI_B[r.mm - 1]}</td><td>${cell(r.cash)}</td><td>${cell(r.inv)}</td><td>${cell(r.commission)}</td><td>${cell(r.buy)}</td><td>${cell(r.personal)}</td><td>${cell(r.sold)}</td><td>${cell(r.gain)}</td><td class="tcol">${cell(r.total)}</td><td>${r.stock != null ? num2(r.stock) : '–'}</td></tr>`).join('')}
      <tr class="tot"><td>Totale</td><td>${num2(tot('cash'))}</td><td>${num2(tot('inv'))}</td><td>${num2(tot('commission'))}</td><td>${num2(tot('buy'))}</td><td>${num2(tot('personal'))}</td><td>${num2(tot('sold'))}</td><td>${num2(tot('gain'))}</td><td>${num2(tot('total'))}</td><td></td></tr></tbody></table></div>`;
    return html;
  }

  // ---------- grafico a barre ----------
  function niceMax(v) { if (v <= 0) return 100; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }
  function topRounded(x, y, w, h, r) { if (h <= 0) return ''; r = Math.min(r, h, w / 2); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; }
  function barsSvg(stacks, colors, label) {
    const W = 340, H = 180, L = 34, R = 6, T = 10, B = 22;
    const max = niceMax(Math.max(0, ...stacks.map(s => s.reduce((a, b) => a + b, 0))));
    const pw = W - L - R, ph = H - T - B, gw = pw / 12, bw = Math.min(16, gw - 6);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(label)}"><g class="axis">`;
    for (let k = 0; k <= 4; k++) { const yy = T + ph - ph * k / 4; s += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/><text x="${L - 4}" y="${yy + 3}" text-anchor="end">${compact(max * k / 4)}</text>`; }
    MESI_B.forEach((n, i) => { s += `<text x="${L + gw * i + gw / 2}" y="${H - 6}" text-anchor="middle">${n[0]}</text>`; });
    s += '</g>';
    stacks.forEach((st, i) => {
      const gx = L + gw * i; let base = T + ph;
      st.forEach((v, j) => {
        const h = v / max * ph; if (h <= 0) return;
        const top = j === st.length - 1 || !st.slice(j + 1).some(x => x > 0);
        s += top ? `<path d="${topRounded(gx + (gw - bw) / 2, base - h, bw, h, 3)}" fill="${colors[j]}"/>` : `<rect x="${gx + (gw - bw) / 2}" y="${base - h}" width="${bw}" height="${h}" fill="${colors[j]}"/>`;
        base -= h + (h > 2 ? 1 : 0);
      });
      s += `<rect class="hit" data-i="${i}" x="${gx}" y="${T}" width="${gw}" height="${ph}" fill="transparent"/>`;
    });
    return s + '</svg>';
  }
  function bindBars() {
    const box = $('#bars-box'); if (!box) return;
    const show = ev => {
      const r = ev.target.closest('rect.hit'); if (!r) return;
      const i = +r.dataset.i; const tip = box.querySelector('.tip') || box.appendChild(Object.assign(document.createElement('div'), { className: 'tip' }));
      tip.innerHTML = UI.tab === 'magazzino' ? `${MESI[i]}<br>Magazzino: <b>${UI.stockRows[i] != null ? eur(UI.stockRows[i]) : '–'}</b>`
        : (x => `${MESI[i]}<br>Guadagno: <b>${eur(x.gain)}</b><br>Provvigioni: <b>${eur(x.commission)}</b><br>Totale: <b>${eur(x.total)}</b>`)(UI.barRows[i]);
      const bb = box.getBoundingClientRect(), rb = r.getBoundingClientRect();
      tip.style.left = Math.max(70, Math.min(bb.width - 70, rb.left - bb.left + rb.width / 2)) + 'px'; tip.style.top = '30px';
      box.querySelectorAll('rect.hit').forEach(h => h.setAttribute('fill', h === r ? 'rgba(127,127,127,.12)' : 'transparent'));
    };
    box.addEventListener('pointermove', show); box.addEventListener('pointerdown', show);
    box.addEventListener('pointerleave', () => { box.querySelector('.tip')?.remove(); box.querySelectorAll('rect.hit').forEach(h => h.setAttribute('fill', 'transparent')); });
  }

  // ---------- ORDINI ----------
  function renderOrdini() {
    const ym = ymKey(UI.y, UI.m); const st = monthStats(ym);
    let list = ordersIn(ym).sort(byDate).reverse();
    if (UI.oF === 'no') list = list.filter(o => !o.invoiced); else if (UI.oF === 'si') list = list.filter(o => o.invoiced);
    let html = switcher(`${MESI[UI.m - 1]} ${UI.y}`, 'm-prev', 'm-next');
    html += `<div class="card"><div class="kpis">
      <div class="kpi"><div class="l">Senza fattura</div><div class="v">${eur(st.cash)}</div></div>
      <div class="kpi"><div class="l">Con fattura</div><div class="v">${eur(st.inv)}</div></div>
      <div class="kpi"><div class="l">Provvigioni</div><div class="v">${eur(st.commission)}</div></div></div>
      <div class="small muted" style="margin-top:8px">${st.n} ordini · totale ${eur(round2(st.cash + st.inv))}</div></div>`;
    html += `<div class="seg"><button class="${UI.oF === 'tutti' ? 'on' : ''}" data-action="o-f" data-v="tutti">Tutti</button><button class="${UI.oF === 'no' ? 'on' : ''}" data-action="o-f" data-v="no">Senza fattura</button><button class="${UI.oF === 'si' ? 'on' : ''}" data-action="o-f" data-v="si">Con fattura</button></div>`;
    if (!list.length) return html + '<div class="card"><div class="empty">Nessun ordine</div></div>';
    html += `<div class="tools tools-end"><span class="small muted">Ordina</span>${sortSel('orders')}</div>`;
    const om = S.settings.sort.orders;
    if (om !== 'date') {
      const sorted = list.slice().sort(om === 'ad' ? (a, b) => b.amount - a.amount : om === 'au' ? (a, b) => a.amount - b.amount : (a, b) => cmpTxt(clientName(a.client), clientName(b.client)) || cmpTxt(b.date, a.date));
      return html + `<div class="card" style="padding:4px 12px 8px"><ul class="list">${sorted.map(o => orderItem(o, true)).join('')}</ul></div>`;
    }
    html += '<div class="card" style="padding:4px 12px 8px">';
    let day = null, buf = [];
    const flush = () => { if (!buf.length) return; html += `<div class="group-h"><span>${fmtDay(day)}</span><span class="num">${eur(sumBy(buf, o => o.amount))}</span></div><ul class="list">${buf.map(o => orderItem(o)).join('')}</ul>`; buf = []; };
    for (const o of list) { if (o.date !== day) { flush(); day = o.date; } buf.push(o); }
    flush();
    return html + '</div>';
  }
  function openOrder(o, preset = {}) {
    const isNew = !o; const cs = clientStats();
    const d = o ? { ...o } : { id: uid(), date: preset.date || todayStr(), client: preset.client || '', amount: '', invoiced: false, note: '' };
    if (isNew && d.client) d.invoiced = !!cs.get(d.client)?.lastInv;
    if (d.rate == null) d.rate = (d.client && cs.get(d.client)?.rate) ?? defRate();
    const freq = topClients(10);
    const html = `<div class="sheet-h"><h2>${isNew ? 'Nuovo ordine' : 'Modifica ordine'}</h2><button class="icon-btn" data-action="close" aria-label="Chiudi">✕</button></div>
      <input class="amount-inp" id="o-amount" inputmode="decimal" autocomplete="off" placeholder="0,00 €" value="${d.amount !== '' ? num2(d.amount) : ''}" aria-label="Totale ordine">
      <label class="fld"><span>Cliente</span><input class="inp" id="o-client" list="o-clients" autocomplete="off" placeholder="Scrivi o scegli un cliente" value="${esc(d.client ? clientName(d.client) : '')}"></label>
      <datalist id="o-clients">${S.clients.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist>
      ${isNew && !d.client ? `<div class="suggest">${freq.map(c => `<button class="chip" data-action="o-pick" data-id="${c.id}">${typeIcon(c)} ${esc(c.name)}</button>`).join('')}</div>` : ''}
      <div class="sec-t">Fattura</div>
      <div class="seg" id="o-fat"><button class="${d.invoiced ? '' : 'on'}" data-action="o-fat" data-v="0">Senza fattura</button><button class="${d.invoiced ? 'on' : ''}" data-action="o-fat" data-v="1">Con fattura (provvigione)</button></div>
      <label class="fld" id="o-rate-f" ${d.invoiced ? '' : 'hidden'}><span>Provvigione (%) · <b id="o-comm"></b></span><input class="inp" id="o-rate" inputmode="decimal" value="${numQ(d.rate)}"></label>
      <label class="fld"><span>Data</span><input class="inp" type="date" id="o-date" value="${d.date}"></label>
      <label class="fld"><span>Nota</span><input class="inp" id="o-note" autocomplete="off" placeholder="Facoltativa" value="${esc(d.note)}"></label>
      <div class="sheet-actions">${isNew ? '' : '<button class="btn danger" data-action="o-del">Elimina</button>'}<button class="btn primary" data-action="o-save">Salva</button></div>`;
    openSheet(html, { kind: 'order', draft: d, isNew, fatTouched: !isNew || !!preset.client, rateTouched: !isNew });
    if (isNew) setTimeout(() => $('#o-amount')?.focus(), 60);
    $('#o-client').addEventListener('change', ev => { const c = clientByName(ev.target.value); if (c) clientPicked(c.id); });
    updComm();
  }
  function clientPicked(id) {
    const s = clientStats().get(id);
    if (!sheetCtx.fatTouched) setFat(!!s?.lastInv);
    if (!sheetCtx.rateTouched) { $('#o-rate').value = numQ(s?.rate ?? defRate()); updComm(); }
  }
  function updComm() {
    const el = $('#o-comm'); if (!el) return;
    const a = parseAmount($('#o-amount').value), r = parseAmount($('#o-rate').value);
    el.textContent = a > 0 && r >= 0 ? eur(round2(a * r / 100)) : '';
  }
  function setFat(v) { sheetCtx.draft.invoiced = v; document.querySelectorAll('#o-fat button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === v)); $('#o-rate-f').hidden = !v; }
  function saveOrder() {
    const ctx = sheetCtx, d = ctx.draft;
    const amount = parseAmount($('#o-amount').value);
    if (!(amount > 0)) { toast('Inserisci il totale dell\'ordine'); $('#o-amount').focus(); return; }
    const name = $('#o-client').value.trim();
    if (!name) { toast('Scegli il cliente'); $('#o-client').focus(); return; }
    const date = $('#o-date').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Data non valida'); return; }
    let c = clientByName(name); const notes = [];
    if (!c) { c = { id: 'c-' + uid(), name, type: '', place: '', address: '', contact: '', phone: '', status: 'Cliente', notes: '', lamps: '' }; S.clients.push(c); notes.push('nuovo cliente creato'); }
    else if (c.status !== 'Cliente') { c.status = 'Cliente'; notes.push(`${c.name} ora è cliente`); }
    const vals = { date, client: c.id, amount, invoiced: d.invoiced, note: $('#o-note').value.trim() };
    if (d.invoiced) { const r = parseAmount($('#o-rate').value); if (!(r >= 0 && r <= 100)) { toast('Percentuale di provvigione non valida'); $('#o-rate').focus(); return; } vals.rate = r; }
    if (ctx.isNew) {
      const o = { id: d.id, ...vals, ts: Date.now() }; S.orders.push(o); save(); closeSheet(); render();
      toast(`Ordine ${c.name} ${eur(amount)}${notes.length ? ' · ' + notes.join(', ') : ''}`, 'Annulla', () => { S.orders = S.orders.filter(x => x.id !== o.id); save(); render(); });
    } else {
      const o = S.orders.find(x => x.id === d.id); if (o) { delete o.rate; Object.assign(o, vals); } save(); closeSheet(); render(); toast('Ordine aggiornato');
    }
  }
  function deleteOrder(id) {
    const i = S.orders.findIndex(x => x.id === id); if (i < 0) return;
    const [o] = S.orders.splice(i, 1); save(); closeSheet(); render();
    toast('Ordine eliminato', 'Annulla', () => { S.orders.push(o); save(); render(); });
  }

  // ---------- CLIENTI ----------
  function renderClienti() {
    const cnt = st => st ? S.clients.filter(c => c.status === st).length : S.clients.length;
    const places = [...new Set(S.clients.map(c => c.place).filter(Boolean))].sort();
    return `<div class="filters">
        <input class="inp full" type="search" id="c-q" placeholder="Cerca nome, via, referente, note" value="${esc(UI.cQ)}">
        <select class="inp" id="c-pl"><option value="">Tutte le zone</option>${places.map(p => `<option ${UI.cPl === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>${sortSel('clients')}</div>
      <div class="chips" style="margin-bottom:10px">${['', ...STATI].map(s => `<button class="chip ${UI.cSt === s ? 'on' : ''}" data-action="c-st" data-v="${s}">${s || 'Tutti'} ${cnt(s)}</button>`).join('')}</div>
      <div class="card" style="padding:4px 12px 8px"><ul class="list" id="cli-list"></ul></div>`;
  }
  function renderClientList() {
    const el = $('#cli-list'); if (!el) return;
    const cs = clientStats(); const q = norm(UI.cQ);
    let list = S.clients.filter(c => (!UI.cSt || c.status === UI.cSt) && (!UI.cPl || c.place === UI.cPl) && (!q || norm([c.name, c.address, c.contact, c.notes, c.type].join(' ')).includes(q)));
    const st = c => cs.get(c.id) || {};
    const cmp = { az: (a, b) => cmpTxt(a.name, b.name), za: (a, b) => cmpTxt(b.name, a.name), last: (a, b) => cmpTxt(st(b).last, st(a).last) || cmpTxt(a.name, b.name),
      place: (a, b) => cmpTxt(a.place || '~', b.place || '~') || cmpTxt(a.name, b.name) }[S.settings.sort.clients] || ((a, b) => ((st(b).totY || 0) - (st(a).totY || 0)) || cmpTxt(a.name, b.name));
    list.sort(cmp);
    el.innerHTML = list.map(c => {
      const s = cs.get(c.id);
      return `<li class="item" data-action="c-open" data-id="${c.id}"><div class="ico">${typeIcon(c)}</div>
        <div class="grow"><div class="t">${esc(c.name)}${!UI.cSt ? `<span class="st st-${c.status}">${c.status}</span>` : ''}</div><div class="s">${esc([c.place, c.address, c.contact].filter(Boolean).join(' · ') || c.notes)}</div></div>
        ${s?.totY ? `<div class="a right">${eur(s.totY)}<span class="sub">ult. ${fmtDM(s.last)}</span></div>` : s?.last ? `<div class="a right"><span class="sub">ult. ${fmtDate(s.last)}</span></div>` : ''}</li>`;
    }).join('') || '<div class="empty">Nessun cliente</div>';
  }
  function openClient(id) {
    const c = clientOf(id); if (!c) return;
    const s = clientStats().get(id) || { n: 0, tot: 0, totY: 0, last: '' };
    const os = S.orders.filter(o => o.client === id).sort(byDate).reverse();
    const tel = c.phone.replace(/[^\d+]/g, ''); const wa = tel.replace(/^\+/, '').replace(/^(?!39)(3\d{8,9})$/, '39$1');
    const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([c.name, c.address, c.place].filter(Boolean).join(', '));
    const tgt = NATIVE ? '' : ' target="_blank" rel="noopener"';
    const row = (k, v) => v ? `<li><span class="k">${k}</span><span class="grow">${esc(v)}</span></li>` : '';
    const html = `<div class="sheet-h"><h2>${typeIcon(c)} ${esc(c.name)}</h2><button class="icon-btn" data-action="close" aria-label="Chiudi">✕</button></div>
      <div><span class="st st-${c.status}" style="margin-left:0">${c.status}</span>${c.type ? `<span class="badge">${esc(c.type)}</span>` : ''}</div>
      <div class="acts">
        <a class="${tel ? '' : 'off'}" href="tel:${esc(tel)}"><span class="i">📞</span>Chiama</a>
        <a class="${tel ? '' : 'off'}" href="https://wa.me/${esc(wa)}"${tgt}><span class="i">💬</span>WhatsApp</a>
        <a href="${maps}"${tgt}><span class="i">📍</span>Mappa</a>
        <button data-action="o-new-client" data-id="${c.id}"><span class="i">➕</span>Ordine</button></div>
      <div class="kpis"><div class="kpi"><div class="l">Ordini ${todayStr().slice(0, 4)}</div><div class="v">${eur(s.totY)}</div></div><div class="kpi"><div class="l">Media ordine</div><div class="v">${s.n ? eur(s.tot / s.n) : '–'}</div></div><div class="kpi"><div class="l">Ultimo</div><div class="v">${s.last ? fmtDM(s.last) : '–'}</div></div></div>
      <ul class="info" style="margin-top:10px">${row('Zona', c.place)}${row('Indirizzo', c.address)}${row('Referente', c.contact)}${row('Telefono', c.phone)}${row('Note', c.notes)}${row('Lampade', c.lamps)}</ul>
      ${!tel ? '<div class="tiny muted" style="margin-top:6px">Aggiungi il telefono con Modifica per chiamare o scrivere su WhatsApp.</div>' : ''}
      <div class="btn-row"><button class="btn" data-action="c-edit" data-id="${c.id}">Modifica</button><button class="btn" data-action="c-merge" data-id="${c.id}">Unisci con…</button></div>
      <h3 class="sec-t">Ordini (${s.n} · totale ${eur(s.tot)})</h3>
      ${os.length ? `<ul class="list">${os.slice(0, 40).map(o => orderItem(o, true, true)).join('')}</ul>` : '<div class="empty">Nessun ordine</div>'}`;
    openSheet(html, { kind: 'client', id }, true);
  }
  function editClient(id, preset = {}) {
    const c = id ? clientOf(id) : { name: preset.name || '', type: '', place: '', address: '', contact: '', phone: '', status: UI.cSt || 'Cliente', notes: '', lamps: '' };
    const used = id ? S.orders.some(o => o.client === id) : false;
    const types = [...new Set(['Bar', 'Ristorante', 'Pasticceria', 'Forno', 'Frutteria', 'Tabaccheria', ...S.clients.map(x => x.type).filter(Boolean)])];
    const places = [...new Set(S.clients.map(x => x.place).filter(Boolean))];
    formSheet(id ? 'Modifica cliente' : 'Nuovo cliente', `
      <label class="fld"><span>Nome</span><input class="inp" id="k-name" value="${esc(c.name)}"></label>
      <div class="sec-t">Risultato</div><div class="chips" id="k-st">${STATI.map(s => `<button class="chip ${c.status === s ? 'on' : ''}" data-action="k-st" data-id="${s}">${s}</button>`).join('')}</div>
      <label class="fld" style="margin-top:12px"><span>Tipologia</span><input class="inp" id="k-type" list="k-types" value="${esc(c.type)}"></label><datalist id="k-types">${types.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
      <label class="fld"><span>Zona</span><input class="inp" id="k-place" list="k-places" value="${esc(c.place)}"></label><datalist id="k-places">${places.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
      <label class="fld"><span>Indirizzo</span><input class="inp" id="k-address" value="${esc(c.address)}"></label>
      <label class="fld"><span>Referente</span><input class="inp" id="k-contact" value="${esc(c.contact)}"></label>
      <label class="fld"><span>Telefono</span><input class="inp" id="k-phone" type="tel" value="${esc(c.phone)}"></label>
      <label class="fld"><span>Note</span><input class="inp" id="k-notes" placeholder="Es. ordine martedì, ordine whatsapp" value="${esc(c.notes)}"></label>
      <label class="fld"><span>Lampade</span><input class="inp" id="k-lamps" value="${esc(c.lamps)}"></label>`,
    () => {
      const name = $('#k-name').value.trim(); if (!name) { toast('Scrivi il nome'); return false; }
      const dup = clientByName(name); if (dup && dup.id !== id) { toast('Esiste già un cliente con questo nome'); return false; }
      const st = $('#k-st .chip.on')?.dataset.id || 'Possibile';
      const vals = { name, status: st, type: $('#k-type').value.trim(), place: $('#k-place').value.trim(), address: $('#k-address').value.trim(), contact: $('#k-contact').value.trim(), phone: $('#k-phone').value.trim(), notes: $('#k-notes').value.trim(), lamps: $('#k-lamps').value.trim() };
      if (id) Object.assign(c, vals); else { const n = { id: 'c-' + uid(), ...vals }; S.clients.push(n); sheetCtx.newId = n.id; }
      return true;
    },
    id && !used ? () => { S.clients = S.clients.filter(x => x.id !== id); return 'deleted'; } : null,
    id ? () => openClient(id) : null);
  }
  function mergeClient(id) {
    const c = clientOf(id); const others = S.clients.filter(x => x.id !== id).sort((a, b) => a.name.localeCompare(b.name, 'it'));
    const n = S.orders.filter(o => o.client === id).length;
    formSheet('Unisci cliente', `<p class="small">Sposta i ${n} ordini di <b>${esc(c.name)}</b> su un altro cliente ed elimina questa scheda. Utile per i doppioni (es. "Barbara" e "Bar Officina Caffè").</p>
      <label class="fld"><span>Unisci in</span><select class="inp" id="mg-to">${others.map(x => `<option value="${x.id}">${esc(x.name)}${x.place ? ' · ' + esc(x.place) : ''}</option>`).join('')}</select></label>`,
    () => {
      const to = clientOf($('#mg-to').value); if (!to) return false;
      S.orders.forEach(o => { if (o.client === id) o.client = to.id; });
      for (const k of ['type', 'place', 'address', 'contact', 'phone', 'lamps']) if (!to[k] && c[k]) to[k] = c[k];
      if (c.notes && !to.notes.includes(c.notes)) to.notes = [to.notes, c.notes].filter(Boolean).join(' · ');
      S.clients = S.clients.filter(x => x.id !== id); sheetCtx.newId = to.id;
      toast(`${n} ordini spostati su ${to.name}`); return true;
    }, null, () => openClient(id));
  }

  // ---------- ACQUISTI ----------
  function renderAcquisti() {
    const ym = ymKey(UI.y, UI.m); const lk = linkMonth(ym); const st = monthStats(ym);
    let html = switcher(`${MESI[UI.m - 1]} ${UI.y}`, 'm-prev', 'm-next');
    html += `<div class="card"><div class="muted small">Guadagno sulle vendite</div><div class="hero num">${eur(st.gain)}</div>
      <div class="small muted" style="margin-top:4px">Vendita ${eur(st.sold)} − fatture ${eur(st.buy)}${st.personal ? ` (di cui spesa/omaggi ${eur(st.personal)})` : ''}</div>
      <div class="kpis"><div class="kpi"><div class="l">Fatture</div><div class="v">${eur(st.buy)}</div></div><div class="kpi"><div class="l">Costo merce</div><div class="v">${eur(st.cost)}</div></div><div class="kpi"><div class="l">Ricarico</div><div class="v">${pct(markup(st.sold, st.cost))}</div></div></div></div>`;
    if (lk.free.length) html += `<div class="banner"><b>Nessuna fattura d'acquisto questo mese</b>Le vendite senza fattura (${eur(sumBy(lk.free, o => o.amount))}) contano come merce presa dal magazzino.</div>`;
    if (!lk.ps.length) return html + '<div class="card"><div class="empty">Nessuna fattura d\'acquisto. Aggiungila con il tasto +.</div></div>';
    html += `<div class="card" style="padding:4px 12px 8px"><ul class="list">${lk.ps.slice().reverse().map(p => {
      const sold = soldOf(p, lk), cost = round2(p.value - p.personal);
      return `<li class="item" data-action="p-edit" data-id="${p.id}"><div class="ico">🧾</div>
        <div class="grow"><div class="t">Fattura ${fmtDM(p.date)} · ${eur(p.value)}</div><div class="s">${p.personal ? `spesa/omaggi ${eur(p.personal)} · ` : ''}vendita ${eur(sold)}${p.sold == null ? ' (auto)' : ''}${p.note ? ' · ' + esc(p.note) : ''}</div></div>
        <div class="a right">${eur(sold - cost)}<span class="sub">ricarico ${pct(markup(sold, cost))}</span></div></li>`;
    }).join('')}</ul></div>
    <div class="tiny muted" style="margin:0 4px 12px">Per ogni fattura: costo merce = valore − spesa/omaggi; margine = vendita − costo merce. Il guadagno del mese toglie l'intera fattura, come nel tuo Excel da marzo.</div>`;
    return html;
  }
  function openPurchase(p) {
    const isNew = !p;
    const d = p ? { ...p } : { id: uid(), date: todayStr(), value: '', personal: 0, sold: null, note: '' };
    const lk = p ? linkMonth(p.date.slice(0, 7)) : null; const linked = lk ? lk.map.get(p.id) || [] : [];
    const auto = lk ? sumBy(linked, o => o.amount) : 0;
    const html = `<div class="sheet-h"><h2>${isNew ? 'Nuova fattura d\'acquisto' : 'Fattura d\'acquisto'}</h2><button class="icon-btn" data-action="close" aria-label="Chiudi">✕</button></div>
      <input class="amount-inp" id="p-value" inputmode="decimal" autocomplete="off" placeholder="0,00 €" value="${d.value !== '' ? num2(d.value) : ''}" aria-label="Valore fattura">
      <label class="fld"><span>Spesa / omaggi (la parte che non rivendi)</span><input class="inp" id="p-personal" inputmode="decimal" value="${d.personal ? num2(d.personal) : ''}" placeholder="0,00"></label>
      <label class="fld"><span>Data</span><input class="inp" type="date" id="p-date" value="${d.date}"></label>
      <div class="sec-t">Vendita collegata</div>
      <div class="seg" id="p-mode"><button class="${d.sold == null ? 'on' : ''}" data-action="p-mode" data-v="auto">Dagli ordini</button><button class="${d.sold != null ? 'on' : ''}" data-action="p-mode" data-v="man">Scrivo io</button></div>
      <div id="p-auto" ${d.sold != null ? 'hidden' : ''} class="small muted">${isNew ? 'Si calcola da sola: somma gli ordini senza fattura dal giorno dell\'acquisto fino al successivo, nello stesso mese.' : `${eur(auto)} da ${linked.length} ordini: ${esc(linked.map(o => `${clientName(o.client)} ${num2(o.amount)}`).join(', ') || 'nessuno')}`}</div>
      <label class="fld" id="p-man" ${d.sold == null ? 'hidden' : ''}><span>Vendita (€)</span><input class="inp" id="p-sold" inputmode="decimal" value="${d.sold != null ? num2(d.sold) : num2(auto)}"></label>
      <label class="fld" style="margin-top:12px"><span>Nota</span><input class="inp" id="p-note" value="${esc(d.note)}"></label>
      <div class="sheet-actions">${isNew ? '' : '<button class="btn danger" data-action="p-del">Elimina</button>'}<button class="btn primary" data-action="p-save">Salva</button></div>`;
    openSheet(html, { kind: 'purchase', draft: d, isNew, manual: d.sold != null });
    if (isNew) setTimeout(() => $('#p-value')?.focus(), 60);
  }
  function savePurchase() {
    const ctx = sheetCtx, d = ctx.draft;
    const value = parseAmount($('#p-value').value); if (!(value > 0)) { toast('Inserisci il valore della fattura'); return; }
    const personal = parseAmount($('#p-personal').value || '0') || 0;
    if (personal < 0 || personal > value) { toast('Spesa/omaggi non può superare la fattura'); return; }
    const date = $('#p-date').value; if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Data non valida'); return; }
    let sold = null;
    if (ctx.manual) { sold = parseAmount($('#p-sold').value); if (!(sold >= 0)) { toast('Vendita non valida'); return; } }
    const vals = { date, value, personal, sold, note: $('#p-note').value.trim() };
    if (ctx.isNew) S.purchases.push({ id: d.id, ...vals, ts: Date.now() }); else Object.assign(S.purchases.find(x => x.id === d.id) || {}, vals);
    UI.y = +date.slice(0, 4); UI.m = +date.slice(5, 7);
    save(); closeSheet(); render(); toast(ctx.isNew ? 'Fattura aggiunta' : 'Fattura aggiornata');
  }

  // ---------- MAGAZZINO e LISTINI ----------
  function renderMagazzino() {
    let html = `<div class="seg"><button class="${UI.gView === 'magazzino' ? 'on' : ''}" data-action="g-view" data-v="magazzino">Magazzino</button><button class="${UI.gView === 'listini' ? 'on' : ''}" data-action="g-view" data-v="listini">Listini</button></div>`;
    if (UI.gView === 'listini') {
      html += `<div class="card" style="padding:4px 12px 8px"><ul class="list">${S.pricelists.map(l => `<li class="item" data-action="l-open" data-id="${l.id}"><div class="ico">${l.kind === 'fornitore' ? '🏭' : '📋'}</div>
        <div class="grow"><div class="t">${esc(l.name)}</div><div class="s">${l.items.length} voci · ${l.kind === 'fornitore' ? 'fornitore' : 'per cliente'}</div></div><span class="chev muted">›</span></li>`).join('') || '<div class="empty">Nessun listino</div>'}</ul></div>
        <div class="tiny muted" style="margin:0 4px 12px">Apri un listino per cercare un prezzo o mandarlo su WhatsApp. Con + ne crei uno nuovo.</div>`;
      return html;
    }
    const y = todayStr().slice(0, 4); UI.stockRows = MESI.map((_, i) => S.stockHistory[`${y}-${pad(i + 1)}`] ?? null);
    const pieces = sumBy(S.stock, s => s.qty);
    html += `<div class="card"><div class="muted small">Valore del magazzino (prezzi di vendita)</div><div class="hero num">${eur(stockValue())}</div>
      <div class="small muted" style="margin-top:4px">${S.stock.length} articoli · ${numQ(pieces)} pezzi</div>
      <div class="chart-box" id="bars-box" style="margin-top:8px">${barsSvg(UI.stockRows.map(v => [v || 0]), ['var(--s3)'], `Valore magazzino ${y}`)}</div>
      <div class="tiny muted">Valore a fine mese nel ${y}: si aggiorna da solo quando cambi le quantità.</div></div>
      <div class="tools"><input class="inp" type="search" id="s-q" placeholder="Cerca articolo" value="${esc(UI.sQ)}">${sortSel('stock')}</div>
      <div class="card" style="padding:4px 12px 8px"><ul class="list" id="stock-list"></ul></div>`;
    return html;
  }
  function renderStockList() {
    const el = $('#stock-list'); if (!el) return; const q = norm(UI.sQ);
    el.innerHTML = sortItems(S.stock.filter(s => !q || norm(s.name).includes(q)), S.settings.sort.stock, { name: s => s.name, price: s => s.price, qty: s => s.qty }).map(s => `<li class="item${s.qty ? '' : ' dim'}" data-action="s-edit" data-id="${s.id}">
      <div class="grow"><div class="t">${esc(s.name)}</div><div class="s">${num2(s.price)} € al pezzo · ${eur(s.qty * s.price)}</div></div>
      <div class="stepper"><button data-action="s-dec" data-id="${s.id}" aria-label="Togli un pezzo">−</button><span class="q">${numQ(s.qty)}</span><button data-action="s-inc" data-id="${s.id}" aria-label="Aggiungi un pezzo">+</button></div></li>`).join('') || '<div class="empty">Nessun articolo</div>';
  }
  function stepStock(id, k) {
    const s = S.stock.find(x => x.id === id); if (!s) return;
    s.qty = Math.max(0, round2(s.qty + k)); touchStock(); save();
    const li = document.querySelector(`#stock-list [data-id="${id}"]`);
    if (li) { li.querySelector('.q').textContent = numQ(s.qty); li.querySelector('.s').textContent = `${num2(s.price)} € al pezzo · ${eur(s.qty * s.price)}`; li.classList.toggle('dim', !s.qty); }
    const hero = $('.hero'); if (hero) hero.textContent = eur(stockValue());
  }
  function editStock(id) {
    const s = id ? S.stock.find(x => x.id === id) : { name: '', qty: 0, price: 0 };
    formSheet(id ? 'Articolo' : 'Nuovo articolo', `
      <label class="fld"><span>Prodotto</span><input class="inp" id="s-name" value="${esc(s.name)}"></label>
      <label class="fld"><span>Pezzi in magazzino</span><input class="inp" id="s-qty" inputmode="decimal" value="${numQ(s.qty)}"></label>
      <label class="fld"><span>Vendita a pezzo (€)</span><input class="inp" id="s-price" inputmode="decimal" value="${num2(s.price)}"></label>`,
    () => {
      const name = $('#s-name').value.trim(); if (!name) { toast('Scrivi il nome'); return false; }
      const qty = parseAmount($('#s-qty').value || '0') || 0, price = parseAmount($('#s-price').value || '0') || 0;
      if (id) Object.assign(s, { name, qty, price }); else S.stock.push({ id: 's-' + uid(), name, qty, price });
      touchStock(); return true;
    }, id ? () => { S.stock = S.stock.filter(x => x.id !== id); touchStock(); return true; } : null);
  }
  function openList(id) {
    const l = S.pricelists.find(x => x.id === id); if (!l) return;
    const html = `<div class="sheet-h"><h2>${esc(l.name)}</h2><button class="icon-btn" data-action="close" aria-label="Chiudi">✕</button></div>
      ${l.note ? `<div class="small muted" style="margin-bottom:8px">${esc(l.note)}</div>` : ''}
      <div class="btn-row" style="margin:0 0 10px"><button class="btn primary" data-action="l-share" data-id="${l.id}">Condividi</button><button class="btn" data-action="li-edit" data-id="">+ Voce</button><button class="btn" data-action="l-edit" data-id="${l.id}">Modifica</button></div>
      <div class="tools"><input class="inp" type="search" id="l-q" placeholder="Cerca nel listino" value="${esc(UI.lQ)}">${sortSel('list')}</div>
      <ul class="list" id="pl-items"></ul>`;
    openSheet(html, { kind: 'list', id }, true); renderListItems();
  }
  function renderListItems() {
    const el = $('#pl-items'); const l = S.pricelists.find(x => x.id === sheetCtx?.id); if (!el || !l) return;
    const q = norm(UI.lQ);
    el.innerHTML = sortItems(l.items.filter(i => !q || norm(i.name + ' ' + i.code).includes(q)), S.settings.sort.list, { name: i => i.name, price: i => i.price, code: i => i.code }).map(i => `<li class="item" data-action="li-edit" data-id="${i.id}">
      <div class="grow"><div class="t" style="white-space:normal">${esc(i.name)}</div><div class="s">${[i.code ? 'art. ' + i.code : '', i.unit, i.cost != null ? `costo ${num2(i.cost)} · ricarico ${pct(markup(i.price, i.cost))}` : ''].filter(Boolean).map(esc).join(' · ')}</div></div>
      <div class="a">${i.price != null ? eur(i.price) : '–'}</div></li>`).join('') || '<div class="empty">Nessuna voce</div>';
  }
  function editList(id) {
    const l = id ? S.pricelists.find(x => x.id === id) : { name: '', note: 'Prezzi ivati', kind: 'cliente' };
    formSheet(id ? 'Modifica listino' : 'Nuovo listino', `
      <label class="fld"><span>Nome (es. il cliente)</span><input class="inp" id="l-name" value="${esc(l.name)}"></label>
      <label class="fld"><span>Nota in fondo</span><input class="inp" id="l-note" value="${esc(l.note)}"></label>
      <label class="check"><input type="checkbox" id="l-forn" ${l.kind === 'fornitore' ? 'checked' : ''}> Listino del fornitore</label>`,
    () => {
      const name = $('#l-name').value.trim(); if (!name) { toast('Scrivi il nome'); return false; }
      const vals = { name, note: $('#l-note').value.trim(), kind: $('#l-forn').checked ? 'fornitore' : 'cliente' };
      if (id) Object.assign(l, vals); else { const n = { id: 'l-' + uid(), ...vals, items: [] }; S.pricelists.push(n); sheetCtx.newId = n.id; }
      return true;
    }, id ? () => { if (!confirm(`Eliminare il listino ${l.name}?`)) return false; S.pricelists = S.pricelists.filter(x => x.id !== id); return 'deleted'; } : null,
    id ? () => openList(id) : null);
  }
  function editItem(listId, itemId) {
    const l = S.pricelists.find(x => x.id === listId); const it = itemId ? l.items.find(x => x.id === itemId) : { code: '', name: '', unit: '', cost: null, price: null };
    formSheet(itemId ? 'Voce del listino' : 'Nuova voce', `
      <label class="fld"><span>Prodotto</span><input class="inp" id="i-name" value="${esc(it.name)}"></label>
      <label class="fld"><span>Prezzo (€)</span><input class="inp" id="i-price" inputmode="decimal" value="${it.price != null ? num2(it.price) : ''}"></label>
      <label class="fld"><span>Costo (€, facoltativo)</span><input class="inp" id="i-cost" inputmode="decimal" value="${it.cost != null ? num2(it.cost) : ''}"></label>
      <label class="fld"><span>Codice articolo</span><input class="inp" id="i-code" value="${esc(it.code)}"></label>
      <label class="fld"><span>Unità</span><input class="inp" id="i-unit" placeholder="Es. 1 CAR, 1 KG" value="${esc(it.unit)}"></label>`,
    () => {
      const name = $('#i-name').value.trim(); if (!name) { toast('Scrivi il prodotto'); return false; }
      const num = v => { const n = parseAmount(v); return isNaN(n) ? null : n; };
      const vals = { name, price: num($('#i-price').value), cost: num($('#i-cost').value), code: $('#i-code').value.trim(), unit: $('#i-unit').value.trim() };
      if (itemId) Object.assign(it, vals); else l.items.push({ id: 'i-' + uid(), ...vals });
      return true;
    }, itemId ? () => { l.items = l.items.filter(x => x.id !== itemId); return true; } : null, () => openList(listId));
  }
  function listText(l) {
    const lines = sortItems(l.items.filter(i => i.price != null), S.settings.sort.list, { name: i => i.name, price: i => i.price, code: i => i.code }).map(i => `• ${i.name} — ${num2(i.price)} €`);
    return [`*Listino prezzi${l.kind === 'cliente' ? ' per ' + l.name : ''}*`, '', ...lines, ...(l.note ? ['', l.note] : [])].join('\n');
  }
  async function shareText(text, title) {
    if (NATIVE && Shr) { try { await Shr.share({ title, text, dialogTitle: title }); return; } catch (e) { if (/cancel/i.test(e?.message || '')) return; } }
    if (navigator.share) { try { await navigator.share({ title, text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text); toast('Listino copiato: incollalo dove vuoi'); } catch (e) { toast('Condivisione non disponibile'); }
  }

  // ---------- sheet ----------
  function openSheet(html, ctx = {}, full = false) {
    sheetCtx = ctx; sheet.innerHTML = (full ? '' : '<div class="grab"></div>') + html;
    sheet.classList.toggle('full', full); sheet.hidden = false; backdrop.hidden = full; sheet.scrollTop = 0;
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() { sheet.hidden = true; backdrop.hidden = true; sheet.innerHTML = ''; sheetCtx = null; document.body.style.overflow = ''; }
  backdrop.addEventListener('click', closeSheet);
  function formSheet(title, body, onSave, onDelete, onBack) {
    openSheet(`<div class="sheet-h"><h2>${esc(title)}</h2><button class="icon-btn" data-action="f-back" aria-label="Chiudi">✕</button></div>${body}
      <div class="sheet-actions">${onDelete ? '<button class="btn danger" data-action="f-del">Elimina</button>' : ''}<button class="btn primary" data-action="f-save">Salva</button></div>`, { kind: 'form', onSave, onDelete, onBack });
  }
  function formDone(ctx, res) {
    save(); render();
    if (res === 'deleted' || !ctx.onBack) { if (ctx.newId && S.clients.some(c => c.id === ctx.newId)) return openClient(ctx.newId); if (ctx.newId && S.pricelists.some(l => l.id === ctx.newId)) return openList(ctx.newId); closeSheet(); return; }
    if (ctx.newId && S.clients.some(c => c.id === ctx.newId)) return openClient(ctx.newId);
    ctx.onBack();
  }
  const sheetBack = () => { const ctx = sheetCtx; if (ctx?.onBack) ctx.onBack(); else closeSheet(); };

  // ---------- impostazioni, backup, Excel ----------
  function openSettings() {
    const persisted = UI.persisted === true ? 'attiva' : UI.persisted === false ? 'non concessa dal browser' : 'verifica…';
    const html = `<div class="sheet-h"><h2>Impostazioni</h2><button class="icon-btn" data-action="close" aria-label="Chiudi">✕</button></div>
      <div class="card"><h2>Provvigione</h2>
        <div class="small muted" style="margin-bottom:8px">Ogni ordine con fattura tiene la sua percentuale, che puoi cambiare quando lo inserisci. Il nuovo ordine propone quella dell'ultimo ordine dello stesso cliente; per i clienti nuovi usa questa.</div>
        <label class="fld"><span>Percentuale predefinita (%)</span><input class="inp" id="set-comm" inputmode="decimal" value="${numQ(S.settings.commission)}"></label>
        <button class="btn primary" data-action="set-save">Salva</button></div>
      <div class="card"><h2>Salvataggio automatico</h2>
        ${NATIVE ? `<label class="check"><input type="checkbox" id="set-auto" ${S.settings.autoBackup !== false ? 'checked' : ''}> Salva da solo una copia dei dati a ogni modifica</label>
        <div class="small muted" style="margin-top:6px">Cartella <b>Documents › CartaSmart</b> nella memoria interna del telefono, un file al giorno, ultimi ${AUTO_KEEP} giorni. Le copie restano anche se disinstalli l'app. Per ripristinare tocca <b>Importa</b> e scegli il file da quella cartella.</div>
        <div class="small" style="margin-top:6px">${S.settings.autoErr ? `<span style="color:var(--danger)">Ultimo tentativo non riuscito: ${esc(S.settings.autoErr)}</span>` : S.settings.autoAt ? `Ultima copia: ${fmtDate(ymd(new Date(S.settings.autoAt)))} alle ${new Date(S.settings.autoAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}` : 'Nessuna copia ancora'}</div>
        ${S.settings.autoFile && !S.settings.autoErr ? `<div class="tiny muted" style="margin-top:4px">Percorso: Memoria interna/Documents/${esc(S.settings.autoFile)}</div>` : ''}
        <div class="tiny muted" id="auto-files" style="margin-top:4px"></div>
        <div class="btn-row"><button class="btn" data-action="auto-now">Salva una copia adesso</button></div>`
        : '<div class="small muted">Disponibile nell\'app installata sul telefono.</div>'}</div>
      <div class="card"><h2>Dati e backup</h2>
        <div class="small muted">${S.clients.length} clienti · ${S.orders.length} ordini · ${S.purchases.length} fatture d'acquisto · ${S.stock.length} articoli · ${S.pricelists.length} listini ${NATIVE ? '' : ` · memoria persistente: ${persisted}`}${S.settings.lastBackup ? ` · ultimo backup ${fmtDate(ymd(new Date(S.settings.lastBackup)))}` : ''}</div>
        <div class="btn-row"><button class="btn primary" data-action="backup">Backup (.json)</button><button class="btn" data-action="import">Importa</button></div>
        <label class="fld" style="margin-top:12px"><span>Esporta in Excel l'anno</span><select class="inp" id="set-xyear">${years().map(y => `<option ${y === UI.hy ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
        <button class="btn" data-action="excel">Esporta Excel (.xlsx)</button>
        <div class="btn-row" style="margin-top:18px"><button class="btn danger" data-action="wipe">Cancella tutti i dati</button></div></div>
      <div class="tiny muted" style="text-align:center;margin:10px 0 20px">${APP} ${VERSION}</div>`;
    openSheet(html, { kind: 'settings' }, true);
    if (NATIVE && Fs?.Filesystem) withTimeout(Fs.Filesystem.readdir({ path: AUTO_DIR, directory: Fs.Directory.Documents }), 8000).then(r => {
      const el = $('#auto-files'); if (!el) return;
      const files = (r.files || []).map(f => typeof f === 'string' ? { name: f } : f).filter(f => AUTO_RE.test(f.name)).sort((a, b) => a.name < b.name ? 1 : -1);
      el.textContent = files.length ? `Copie nella cartella: ${files.length} · la più recente ${files[0].name}${files[0].size ? ` (${Math.round(files[0].size / 1024)} KB)` : ''}` : 'La cartella non contiene ancora copie.';
    }).catch(e => { const el = $('#auto-files'); if (el) el.textContent = 'Cartella non ancora creata o non leggibile.'; });
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const blobToBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
  async function shareOrDownload(blob, name, title) {
    if (NATIVE && Fs && Shr) {
      try { const data = await blobToBase64(blob); const w = await Fs.Filesystem.writeFile({ path: name, data, directory: Fs.Directory.Cache }); await Shr.share({ title, files: [w.uri], dialogTitle: title }); return true; }
      catch (e) { if (/cancel/i.test(e?.message || '')) return false; toast('Condivisione non riuscita: ' + (e?.message || e)); return false; }
    }
    if (NATIVE) { toast('Condivisione non disponibile in questa versione dell\'app'); return false; }
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
    download(blob, name); return true;
  }
  async function exportBackup() {
    const data = JSON.stringify({ app: 'cartasmart', kind: 'backup', exportedAt: new Date().toISOString(), ...S });
    const ok = await shareOrDownload(new Blob([data], { type: 'application/json' }), `${APP}-backup-${todayStr()}.json`, `Backup ${APP}`);
    if (ok) { S.settings.lastBackup = Date.now(); save(); toast('Backup pronto'); if (UI.tab === 'home') render(); }
  }
  function loadXlsx() {
    return new Promise((res, rej) => {
      if (window.XLSX) return res(window.XLSX);
      const s = document.createElement('script'); s.src = 'vendor/xlsx.mini.min.js';
      s.onload = () => res(window.XLSX); s.onerror = () => rej(new Error('Libreria Excel non disponibile')); document.head.appendChild(s);
    });
  }
  async function exportExcel(y) {
    let X; try { X = await loadXlsx(); } catch (e) { toast(e.message); return; }
    const wb = X.utils.book_new(); const P = String(y);
    const add = (name, rows, widths) => { const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = widths.map(w => ({ wch: w })); X.utils.book_append_sheet(wb, ws, name); };
    const r2 = v => round2(v || 0);
    const sum = [['Mese', 'Senza fattura', 'Con fattura', 'Provvigioni', 'Fatture acquisto', 'Spesa-Omaggi', 'Vendita', 'Guadagno', 'Totale', 'Magazzino']];
    for (let mm = 1; mm <= 12; mm++) { const s = monthStats(ymKey(y, mm)); sum.push([MESI[mm - 1], s.cash, s.inv, s.commission, s.buy, s.personal, s.sold, s.gain, s.total, S.stockHistory[ymKey(y, mm)] ?? '']); }
    add(`Riepilogo ${y}`, sum, [12, 13, 12, 11, 15, 13, 10, 10, 10, 11]);
    const cs = new Map(); for (const o of S.orders) if (o.date.startsWith(P)) { const s = cs.get(o.client) || { n: 0, t: 0, last: '' }; s.n++; s.t += o.amount; if (o.date > s.last) s.last = o.date; cs.set(o.client, s); }
    add('Ordini', [['Data', 'Cliente', 'Luogo', 'Totale', 'Fattura', 'Provv. %', 'Provvigione', 'Nota'], ...S.orders.filter(o => o.date.startsWith(P)).sort(byDate).map(o => [fmtDate(o.date), clientName(o.client), clientOf(o.client)?.place || '', o.amount, o.invoiced ? 'Sì' : 'No', o.invoiced ? rateOf(o) : '', o.invoiced ? commOf(o) : '', o.note])], [11, 30, 12, 10, 8, 9, 11, 20]);
    add('Acquisti', [['Data', 'Valore', 'Spesa-Omaggi', 'Costo merce', 'Vendita', 'Gestione', 'Ricarico %', 'Note'], ...S.purchases.filter(p => p.date.startsWith(P)).sort(byDate).map(p => { const sold = soldOf(p), cost = r2(p.value - p.personal), mk = markup(sold, cost); return [fmtDate(p.date), p.value, p.personal, cost, sold, r2(sold - cost), isFinite(mk) ? Math.round(mk * 1000) / 10 : '', p.note]; })], [11, 10, 13, 12, 10, 10, 10, 20]);
    add('Clienti', [['Cliente', 'Tipologia', 'Luogo', 'Via', 'Responsabile', 'Telefono', 'Risultato', 'Note', 'Lampade', `Ordini ${y}`, `Totale ${y}`, 'Ultimo ordine'], ...S.clients.map(c => { const s = cs.get(c.id); return [c.name, c.type, c.place, c.address, c.contact, c.phone, c.status, c.notes, c.lamps, s?.n || 0, r2(s?.t), s ? fmtDate(s.last) : '']; })], [28, 12, 12, 30, 22, 14, 11, 30, 18, 10, 11, 13]);
    add('Magazzino', [['Prodotto', 'Pezzi', 'Vendita a pezzo', 'Totale'], ...S.stock.map(s => [s.name, s.qty, s.price, r2(s.qty * s.price)]), ['Totale', '', '', stockValue()]], [32, 8, 15, 10]);
    add('Listini', [['Listino', 'Codice', 'Prodotto', 'Unità', 'Costo', 'Prezzo'], ...S.pricelists.flatMap(l => l.items.map(i => [l.name, i.code, i.name, i.unit, i.cost ?? '', i.price ?? '']))], [26, 8, 50, 8, 8, 8]);
    const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
    const ok = await shareOrDownload(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${APP}-${y}.xlsx`, `${APP} ${y}`);
    if (ok) toast('Excel pronto');
  }
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0]; fileInput.value = ''; if (!f) return;
    let o;
    try { o = JSON.parse(await f.text()); if (!o || !Array.isArray(o.orders) || !Array.isArray(o.clients)) throw new Error(); }
    catch (e) { toast(`File non valido: serve un backup o il file dei dati iniziali di ${APP}`); return; }
    if (!S.orders.length && !S.clients.length) { doImport(o, 'replace'); return; }
    openSheet(`<div class="sheet-h"><h2>Importa dati</h2><button class="icon-btn" data-action="close" aria-label="Chiudi">✕</button></div>
      <p class="small">Il file contiene ${o.clients.length} clienti e ${o.orders.length} ordini. Sul telefono ce ne sono ${S.clients.length} e ${S.orders.length}.</p>
      <p class="small muted"><b>Unisci</b> aggiunge solo quello che manca. <b>Sostituisci</b> cancella tutto e rimette il contenuto del file.</p>
      <div class="sheet-actions"><button class="btn danger" data-action="imp-replace">Sostituisci</button><button class="btn primary" data-action="imp-merge">Unisci</button></div>`, { kind: 'import', data: o });
  });
  function doImport(o, mode) {
    if (mode === 'replace') S = normalize(o);
    else {
      const n = normalize(o); let k = 0;
      for (const key of ['clients', 'orders', 'purchases', 'stock', 'pricelists']) { const have = new Set(S[key].map(x => x.id)); for (const x of n[key]) if (!have.has(x.id)) { S[key].push(x); k++; } }
      for (const [ym, v] of Object.entries(n.stockHistory)) if (S.stockHistory[ym] == null) S.stockHistory[ym] = v;
      toast(`Aggiunti ${k} elementi`);
    }
    save(); closeSheet(); render();
    if (mode === 'replace') toast(`Importati ${S.clients.length} clienti e ${S.orders.length} ordini`);
  }

  // ---------- toast ----------
  let toastTimer;
  function toast(msg, actionLabel, fn, ms = 4500) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`; el.hidden = false;
    if (actionLabel) el.querySelector('button').onclick = () => { el.hidden = true; fn(); };
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  // ---------- eventi ----------
  const go = tab => { UI.tab = tab; render(); window.scrollTo(0, 0); };
  document.addEventListener('click', ev => {
    const el = ev.target.closest('[data-action],[data-tab]'); if (!el) return;
    const a = el.dataset.action, id = el.dataset.id;
    if (!a && el.dataset.tab) return go(el.dataset.tab);
    switch (a) {
      case 'tab': go(el.dataset.tab); break;
      case 'add':
        if (UI.tab === 'clienti') editClient(null);
        else if (UI.tab === 'acquisti') openPurchase(null);
        else if (UI.tab === 'magazzino') UI.gView === 'listini' ? editList(null) : editStock(null);
        else openOrder(null, UI.tab === 'ordini' && ymKey(UI.y, UI.m) !== todayStr().slice(0, 7) ? { date: `${ymKey(UI.y, UI.m)}-01` } : {});
        break;
      case 'settings': openSettings(); break;
      case 'close': closeSheet(); break;
      case 'm-prev': case 'm-next': [UI.y, UI.m] = addMonth(UI.y, UI.m, a === 'm-prev' ? -1 : 1); render(); break;
      case 'hy-prev': UI.hy--; render(); break;
      case 'hy-next': UI.hy++; render(); break;
      case 'o-f': UI.oF = el.dataset.v; render(); break;
      case 'o-edit': { const o = S.orders.find(x => x.id === id); if (o) openOrder(o); break; }
      case 'o-new-client': openOrder(null, { client: id }); break;
      case 'o-pick': { const c = clientOf(id); $('#o-client').value = c.name; clientPicked(id); el.parentElement.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', b === el)); break; }
      case 'o-fat': sheetCtx.fatTouched = true; setFat(el.dataset.v === '1'); break;
      case 'o-save': saveOrder(); break;
      case 'o-del': deleteOrder(sheetCtx.draft.id); break;
      case 'c-st': UI.cSt = el.dataset.v; render(); break;
      case 'c-open': openClient(id); break;
      case 'c-edit': editClient(id); break;
      case 'c-merge': mergeClient(id); break;
      case 'k-st': document.querySelectorAll('#k-st .chip').forEach(b => b.classList.toggle('on', b === el)); break;
      case 'p-edit': { const p = S.purchases.find(x => x.id === id); if (p) openPurchase(p); break; }
      case 'p-mode': sheetCtx.manual = el.dataset.v === 'man'; document.querySelectorAll('#p-mode button').forEach(b => b.classList.toggle('on', b === el)); $('#p-auto').hidden = sheetCtx.manual; $('#p-man').hidden = !sheetCtx.manual; break;
      case 'p-save': savePurchase(); break;
      case 'p-del': { const pid = sheetCtx.draft.id; const i = S.purchases.findIndex(x => x.id === pid); const [p] = S.purchases.splice(i, 1); save(); closeSheet(); render(); toast('Fattura eliminata', 'Annulla', () => { S.purchases.push(p); save(); render(); }); break; }
      case 'g-view': UI.gView = el.dataset.v; render(); break;
      case 's-inc': stepStock(id, 1); break;
      case 's-dec': stepStock(id, -1); break;
      case 's-edit': editStock(id); break;
      case 'l-open': UI.lQ = ''; openList(id); break;
      case 'l-edit': editList(id); break;
      case 'l-share': { const l = S.pricelists.find(x => x.id === id); if (l) shareText(listText(l), l.name); break; }
      case 'li-edit': editItem(sheetCtx.id, id); break;
      case 'f-save': { const ctx = sheetCtx; const r = ctx.onSave(); if (r) formDone(ctx, r); break; }
      case 'f-del': { const ctx = sheetCtx; const r = ctx.onDelete(); if (r) formDone(ctx, r); break; }
      case 'f-back': sheetBack(); break;
      case 'set-save': { const v = parseAmount($('#set-comm').value); if (!(v >= 0 && v <= 100)) { toast('Percentuale non valida'); break; } S.settings.commission = v; save(); render(); toast('Salvato'); break; }
      case 'backup': exportBackup(); break;
      case 'auto-now': autoBackup(true).then(() => { if (sheetCtx?.kind === 'settings') openSettings(); }); break;
      case 'import': fileInput.click(); break;
      case 'imp-replace': if (confirm('Sostituire tutti i dati del telefono con quelli del file?')) doImport(sheetCtx.data, 'replace'); break;
      case 'imp-merge': doImport(sheetCtx.data, 'merge'); break;
      case 'excel': exportExcel(+$('#set-xyear').value); break;
      case 'wipe': if (confirm('Cancellare tutti i dati? Fai prima un backup.') && confirm('Sicuro? Non si può annullare.')) { S = defaultState(); save(); closeSheet(); render(); toast('Dati cancellati'); } break;
    }
  });
  document.addEventListener('input', ev => {
    const id = ev.target.id;
    if (id === 'c-q') { UI.cQ = ev.target.value; renderClientList(); }
    if (id === 's-q') { UI.sQ = ev.target.value; renderStockList(); }
    if (id === 'l-q') { UI.lQ = ev.target.value; renderListItems(); }
    if (id === 'o-rate' || id === 'o-amount') { if (id === 'o-rate') sheetCtx.rateTouched = true; updComm(); }
  });
  document.addEventListener('change', ev => {
    if (ev.target.id === 'c-pl') { UI.cPl = ev.target.value; renderClientList(); }
    const sk = ev.target.id?.startsWith('sort-') && ev.target.id.slice(5);
    if (sk && SORTS[sk]) {
      S.settings.sort[sk] = ev.target.value; persist();
      if (sk === 'stock') renderStockList(); else if (sk === 'list') renderListItems(); else if (sk === 'clients') renderClientList(); else render();
    }
    if (ev.target.id === 'set-auto') { S.settings.autoBackup = ev.target.checked; persist(); if (ev.target.checked) autoBackup(true).then(() => sheetCtx?.kind === 'settings' && openSettings()); else toast('Salvataggio automatico disattivato'); }
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && !sheet.hidden) sheetBack();
    if (ev.key === 'Enter' && sheetCtx?.kind === 'order' && ev.target.id === 'o-amount') { ev.preventDefault(); $('#o-client').focus(); }
  });

  // ---------- avvio ----------
  load();
  render();
  if (navigator.storage?.persist) navigator.storage.persist().then(p => { UI.persisted = p; }).catch(() => {});
  if (autoOn() && (!S.settings.autoAt || ymd(new Date(S.settings.autoAt)) !== todayStr())) setTimeout(() => autoBackup(), 2500);
  if (NATIVE && AppP) {
    AppP.addListener('pause', () => { if (autoTimer) autoBackup(); });
    AppP.addListener('backButton', () => {
      if (!sheet.hidden) { sheetBack(); return; }
      if (!$('#toast').hidden) $('#toast').hidden = true;
      if (UI.tab !== 'home') { go('home'); return; }
      AppP.minimizeApp ? AppP.minimizeApp() : AppP.exitApp();
    });
  }
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:' && !/claudeusercontent|claude\.ai/.test(location.hostname)) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => { const nw = reg.installing; nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Nuova versione disponibile', 'Aggiorna', () => nw.postMessage('skip'), 15000); }); });
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
  }
  window.CartaSmart = { get state() { return S; }, render, UI, monthStats };
})();
