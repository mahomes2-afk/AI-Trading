// 브리핑 데이터(data/날짜.json)를 읽어 화면을 그려요. 모든 글자는 textContent 로 넣어 안전하게 보여줘요.
(function () {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = new Intl.NumberFormat('ko-KR');
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt.format(Math.abs(n));
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const tone = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : '');
  const asList = (v) => Array.isArray(v) ? v : String(v || '').split(';').map((s) => s.trim()).filter(Boolean);

  function zoneOf(v) {
    if (v < 80) return ['cheap', '저평가'];
    if (v <= 100) return ['fair', '적정'];
    return ['hot', v > 120 ? '과열' : '고평가'];
  }

  function td(text, cls) { return el('td', cls, text); }

  function renderMarket(m) {
    const v = m && isNum(m.buffett_indicator_pct) ? m.buffett_indicator_pct : null;
    $('bi-value').textContent = v == null ? '확인 못 함' : v.toFixed(1) + '%';
    const z = $('bi-zone'); z.className = 'zone'; z.textContent = '';
    if (v != null) { const [cls, label] = zoneOf(v); z.classList.add(cls); z.textContent = label; }
    const pos = v == null ? 50 : (Math.max(60, Math.min(120, v)) - 60) / 60 * 100;
    $('gauge-dot').style.left = pos + '%';
    $('gauge').setAttribute('aria-label', v == null ? '버핏 지수 확인 못 함' : `버핏 지수 ${v.toFixed(1)}%`);
    $('bi-source').textContent = (m && m.source) || '–';
  }

  function renderEvents(events) {
    const body = $('events-body'); body.replaceChildren();
    if (!events.length) { const tr = el('tr'); const c = td('다가올 주요 이벤트가 없어요.', 'muted'); c.colSpan = 5; tr.append(c); body.append(tr); return; }
    events.forEach((e) => { const tr = el('tr'); [e.date, e.stock, e.event, e.impact, e.source].forEach((t) => tr.append(td(t || ''))); body.append(tr); });
  }

  function metric(v, ok, suffix) {
    if (!isNum(v)) return td('–', 'num muted');
    const r = ok(v);
    return td(v.toFixed(1) + suffix, 'num ' + (typeof r === 'string' ? r : (r ? 'pass' : 'fail')));
  }

  function renderStocks(stocks) {
    const body = $('stocks-body'); body.replaceChildren();
    stocks.forEach((s) => {
      const tr = el('tr');
      const name = el('td'); name.append(el('span', 'stock-name', s.name), el('span', 'stock-code', s.code)); tr.append(name);
      tr.append(td(isNum(s.close) ? fmt.format(s.close) + '원' : '확인 못 함', 'num'));
      tr.append(td(isNum(s.change_pct) ? (s.change_pct > 0 ? '+' : '') + s.change_pct.toFixed(2) + '%' : '–', 'num ' + tone(s.change_pct)));
      [s.foreign_last, s.foreign_prev].forEach((v) => tr.append(td(isNum(v) ? signed(v) + '주' : '확인 못 함', 'num ' + tone(v))));
      tr.append(metric(s.roe, (v) => v >= 15, '%'));
      tr.append(metric(s.per, (v) => v <= 15, '배'));
      tr.append(metric(s.pbr, (v) => (v >= 3 ? 'fail' : v >= 1.5 ? 'pass' : 'muted'), '배'));
      const cat = el('td'); cat.append(el('span', 'tag' + (String(s.category).includes('변동') ? ' hot' : ''), s.category || '')); tr.append(cat);
      body.append(tr);
    });
  }

  function block(parent, label, items, cls) {
    const list = asList(items); if (!list.length) return;
    const wrap = el('div', cls); wrap.append(el('p', 'pick-label', label));
    const ul = el('ul'); list.forEach((t) => ul.append(el('li', null, t))); wrap.append(ul); parent.append(wrap);
  }
  function line(parent, label, text, cls) {
    if (!text) return; const wrap = el('div', cls); wrap.append(el('p', 'pick-label', label), el('p', null, text)); parent.append(wrap);
  }

  function renderPicks(picks, bucket, target) {
    const box = $(target); box.replaceChildren();
    const rows = picks.filter((p) => p.bucket === bucket);
    if (!rows.length) { box.append(el('p', 'empty', '오늘은 없음')); return; }
    rows.forEach((p) => {
      const card = el('article', 'pick');
      const head = el('div', 'pick-head');
      const nm = el('span', 'pick-name', p.name); nm.append(el('span', 'stock-code', p.code)); head.append(nm);
      if (isNum(p.score)) head.append(el('span', 'score', `운용부 ${p.score}/10`));
      card.append(head, el('p', 'pick-conc', p.conclusion || ''));
      block(card, '추천 이유', p.reasons);
      if (p.entry || p.exit) {
        const row = el('div', 'price-row');
        if (p.entry) row.append(el('span', 'price', '진입 참고 · ' + p.entry));
        if (p.exit) row.append(el('span', 'price', '이탈 참고 · ' + p.exit));
        card.append(row);
      }
      block(card, '리스크팀 반박', p.rebuttal, 'risk');
      block(card, '리스크팀 아이디어', p.ideas, 'risk');
      line(card, '운용부의 답', p.answer, 'ops');
      box.append(card);
    });
  }

  function renderExcluded(list) {
    const ul = $('excluded-list'); ul.replaceChildren();
    $('excluded-wrap').hidden = !list.length;
    list.forEach((x) => ul.append(el('li', null, `${x.name}: ${x.reason}`)));
  }

  function renderThemes(themes) {
    const box = $('theme-list'); box.replaceChildren();
    $('themes').hidden = !themes.length;
    themes.forEach((t) => {
      const card = el('article', 'theme');
      card.append(el('h3', null, t.theme), el('p', 'theme-trigger', `${t.trigger || ''}${t.date ? ' · ' + t.date : ''}${t.source ? ' · ' + t.source : ''}`));
      const row = el('div', 'theme-stocks');
      (t.stocks || []).slice(0, 3).forEach((s) => row.append(el('span', 'tag', `${s.name} ${s.code || ''}`.trim())));
      card.append(row);
      box.append(card);
    });
  }

  function render(d) {
    const date = new Date(d.date + 'T00:00:00+09:00');
    $('hero-date').textContent = date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Seoul' }) + ' 기준';
    $('hero-summary').textContent = d.summary || '';
    $('sample-notice').hidden = !d.sample;
    const picks = d.picks || [];
    $('stat-short').textContent = picks.filter((p) => p.bucket === '단기').length;
    $('stat-long').textContent = picks.filter((p) => p.bucket === '장기').length;
    $('stat-events').textContent = (d.events || []).length;
    renderMarket(d.market);
    renderEvents(d.events || []);
    renderStocks(d.stocks || []);
    renderPicks(picks, '단기', 'short-list');
    renderPicks(picks, '장기', 'long-list');
    renderThemes(d.themes || []);
    renderExcluded(d.excluded || []);
    document.title = `Road To Omaha · ${d.date} 아침 브리핑`;
  }

  async function load(date) {
    try {
      const res = await fetch(`data/${date}.json`, { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      render(await res.json());
    } catch (e) {
      $('hero-date').textContent = '브리핑을 불러오지 못했어요.';
    }
  }

  async function init() {
    let idx;
    try { idx = await (await fetch('data/index.json', { cache: 'no-store' })).json(); }
    catch (e) { $('hero-date').textContent = '브리핑 목록을 불러오지 못했어요.'; return; }
    const sel = $('date-select');
    const dates = [...idx.dates].sort().reverse();
    dates.forEach((d) => sel.append(new Option(d, d)));
    const fromHash = location.hash.startsWith('#d=') ? location.hash.slice(3) : null;
    const start = dates.includes(fromHash) ? fromHash : idx.latest;
    sel.value = start;
    sel.addEventListener('change', () => { history.replaceState(null, '', '#d=' + sel.value); load(sel.value); });
    load(start);
  }
  init();
})();
