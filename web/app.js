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
    const ml = $('mkt-list'); ml.replaceChildren();
    ((m && m.summary) || []).forEach((r) => {
      const li = el('li'); li.append(el('span', 'mkt-label', r.label), el('span', 'mkt-value', r.value || ''));
      if (r.change) li.append(el('span', 'mkt-chg ' + (/^[+▲]/.test(r.change) ? 'up' : /^[−-]/.test(r.change) ? 'down' : 'muted'), r.change));
      ml.append(li);
    });
    const ms = $('mkt-src'); ms.replaceChildren();
    if (m && m.basis) ms.append(m.basis + ' · ');
    ((m && m.sources) || []).forEach((x, i) => { if (i) ms.append(', '); const u = safeUrl(x.url); ms.append(u ? linkA(x.name, u) : el('span', null, x.name)); });
  }

  function renderEvents(events, boxId) {
    const box = $(boxId || 'events-list'); box.replaceChildren();
    if (!events.length) { box.append(el('p', 'empty', '다가올 주요 이벤트가 없어요.')); return; }
    events.forEach((e) => {
      const item = el('article', 'event');
      const head = el('div', 'event-head');
      head.append(el('span', 'event-date', e.date || ''));
      if (e.stock) head.append(el('span', 'event-stock' + (e.stock === '전체 시장' ? ' all' : ''), e.stock));
      item.append(head, el('p', 'event-title', e.event || ''));
      if (e.impact) { const p = el('p', 'event-impact'); p.append(el('span', 'event-k', '예상 영향'), el('span', null, e.impact)); item.append(p); }
      if (e.source) item.append(el('p', 'event-src', '출처 · ' + e.source));
      box.append(item);
    });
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

  // ---------- 관심 종목 ----------
  const REPO = 'https://github.com/mahomes2-afk/AI-Trading';
  const FAV_KEY = 'rto.favorites';
  const MAX_FAV = 10;
  const validCode = (c) => /^[0-9A-Z]{6}$/.test(String(c || ''));
  let current = null;
  let stockList = null;

  function loadFavs() {
    try { const v = JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); return Array.isArray(v) ? v.filter((f) => f && validCode(f.code)) : []; }
    catch (e) { return []; }
  }
  function saveFavs(list) { try { localStorage.setItem(FAV_KEY, JSON.stringify(list)); } catch (e) { /* 저장 공간 없음 */ } }
  function syncedList() { return ((current && current.watchlist) || []).filter((w) => validCode(w.code)); }

  // 화면에 보일 관심 종목 = AI팀이 분석 중인 종목 + 이 기기에서 즐겨찾기한 종목
  function allFavs() {
    const map = new Map();
    syncedList().forEach((w) => map.set(w.code, { code: w.code, name: w.name, synced: true }));
    loadFavs().forEach((f) => { if (!map.has(f.code)) map.set(f.code, { code: f.code, name: f.name, synced: false }); });
    return [...map.values()];
  }
  const removedKey = 'rto.removed';
  function removedSet() { try { return new Set(JSON.parse(localStorage.getItem(removedKey) || '[]')); } catch (e) { return new Set(); } }

  function issueUrl(action, f) {
    const title = `관심종목 ${action}: ${f.name} (${f.code})`;
    const body = `Road To Omaha 사이트에서 보낸 요청이에요.\n\n- 요청: ${action}\n- 종목: ${f.name}\n- 코드: ${f.code}\n\n다음 아침 브리핑에서 처리돼요.`;
    return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
  }

  function msg(text) { $('watch-msg').textContent = text || ''; }

  function addFav(code, name) {
    const favs = loadFavs();
    const shown = allFavs().filter((f) => !removedSet().has(f.code));
    if (shown.some((f) => f.code === code)) { msg(`${name}은(는) 이미 관심 종목에 있어요.`); return; }
    if (shown.length >= MAX_FAV) { msg(`관심 종목은 최대 ${MAX_FAV}개까지예요. 하나를 빼고 추가해 주세요.`); return; }
    favs.push({ code, name }); saveFavs(favs);
    const rm = removedSet(); rm.delete(code); localStorage.setItem(removedKey, JSON.stringify([...rm]));
    msg(`${name}을(를) 추가했어요. AI팀 분석을 받으려면 카드의 "AI팀에 분석 요청"을 눌러 주세요.`);
    renderWatch(); renderNews();
  }
  function removeFav(f) {
    saveFavs(loadFavs().filter((x) => x.code !== f.code));
    if (f.synced) { const rm = removedSet(); rm.add(f.code); localStorage.setItem(removedKey, JSON.stringify([...rm])); }
    msg(f.synced ? `${f.name}을(를) 화면에서 뺐어요. AI 분석도 멈추려면 아래 "분석 중단 요청"을 눌러 주세요.` : `${f.name}을(를) 뺐어요.`);
    renderWatch(f.synced ? f : null); renderNews();
  }

  function linkA(text, href, cls) { const a = el('a', cls, text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
  const safeUrl = (u) => /^https?:\/\//i.test(String(u || '')) ? u : null;

  const ENTRY_CLS = { '진입': 'go', '분할 진입': 'go', '관망': 'wait', '회피': 'stop' };

  function newsFor(code) {
    const nd = (current && current.news_digest) || {};
    return [...(nd.watchlist || []), ...(nd.volatile || []), ...(nd.hot || [])].find((n) => n.code === code);
  }

  function renderWatch(undoSynced) {
    const box = $('watch-list'); box.replaceChildren();
    const rm = removedSet();
    const favs = allFavs().filter((f) => !rm.has(f.code));
    if (undoSynced) {
      const tip = el('p', 'notice-inline');
      tip.append(`${undoSynced.name}의 AI 분석을 멈추려면 `, linkA('분석 중단 요청', issueUrl('삭제', undoSynced)), '을 눌러 주세요.');
      box.append(tip);
    }
    if (!favs.length) { box.append(el('p', 'empty', '아직 관심 종목이 없어요. 위에서 검색해서 추가해 보세요.')); return; }
    const data = new Map(syncedList().map((w) => [w.code, w]));
    favs.forEach((f) => {
      const w = data.get(f.code);
      const card = el('article', 'watch');
      const head = el('div', 'watch-head');
      const nm = el('span', 'pick-name', f.name); nm.append(el('span', 'stock-code', f.code)); head.append(nm);
      if (w && w.entry) head.append(el('span', 'entry ' + (ENTRY_CLS[w.entry] || 'wait'), w.entry));
      const star = el('button', 'star on', '★'); star.type = 'button'; star.title = '관심 종목에서 빼기'; star.setAttribute('aria-label', `${f.name} 관심 종목에서 빼기`);
      star.addEventListener('click', () => removeFav(f)); head.append(star);
      card.append(head);

      const fig = el('figure', 'chart');
      const periods = [['day', '일봉 (약 3개월)'], ['week', '주봉 (약 1년)'], ['month', '월봉 (약 5년)']];
      const tabs = el('div', 'chart-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', `${f.name} 차트 기간`);
      const img = el('img'); img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      const setPeriod = (key, label) => {
        img.src = chartUrl(f.code, key); img.alt = `${f.name} ${label} 차트`; img.dataset.label = label;
        tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === key)));
      };
      periods.forEach(([key, label]) => {
        const b = el('button', 'chart-tab', label.split(' ')[0]); b.type = 'button'; b.dataset.k = key; b.title = label;
        b.addEventListener('click', () => setPeriod(key, label)); tabs.append(b);
      });
      const zoomBtn = el('button', 'chart-zoom', '🔍 크게 보기'); zoomBtn.type = 'button';
      zoomBtn.setAttribute('aria-label', `${f.name} 차트 크게 보기 (확대·축소)`);
      const open = () => openViewer(img.src, `${f.name} · ${img.dataset.label || ''}`);
      zoomBtn.addEventListener('click', open); img.addEventListener('click', open);
      const bar = el('div', 'chart-bar'); bar.append(tabs, zoomBtn);
      img.addEventListener('error', () => { fig.replaceChildren(el('p', 'empty', '차트 이미지를 불러오지 못했어요. 아래 링크로 확인해 주세요.')); });
      setPeriod('day', periods[0][1]);
      card.append(bar); fig.append(img); card.append(fig);
      const links = el('div', 'chart-links');
      links.append(linkA('트레이딩뷰에서 크게 보기', `https://www.tradingview.com/chart/?symbol=KRX%3A${f.code}`), linkA('네이버 증권', `https://finance.naver.com/item/main.naver?code=${f.code}`));
      card.append(links);

      if (w) {
        if (w.chart) {
          const c = w.chart; const row = el('div', 'price-row');
          if (isNum(c.close)) row.append(el('span', 'price', '종가 ' + fmt.format(c.close) + '원'));
          if (isNum(c.ma5)) row.append(el('span', 'price', '5일선 ' + fmt.format(c.ma5)));
          if (isNum(c.ma200)) row.append(el('span', 'price', '200일선 ' + fmt.format(c.ma200)));
          if (c.trend) row.append(el('span', 'price', '추세 ' + c.trend));
          card.append(row);
          line(card, '차트 분석팀', c.note);
        }
        line(card, '외국인 매매', w.foreign);
        line(card, 'AI팀 토론 결과', w.entry_reason, 'ops');
        block(card, '리스크팀 반박', w.rebuttal, 'risk');
        if (w.entry_price || w.exit_price) {
          const row = el('div', 'price-row');
          if (w.entry_price) row.append(el('span', 'price', '진입 참고 · ' + w.entry_price));
          if (w.exit_price) row.append(el('span', 'price', '이탈 참고 · ' + w.exit_price));
          card.append(row);
        }
        const n = newsFor(f.code);
        if (n) { const wrap = el('div'); wrap.append(el('p', 'pick-label', '뉴스 3줄 요약')); wrap.append(newsBody(n)); card.append(wrap); }
      } else {
        const wait = el('div', 'pending');
        wait.append(el('p', null, 'AI팀 분석 전이에요. 분석을 요청하면 다음 아침 브리핑부터 차트·뉴스·진입 여부가 여기에 나와요.'));
        wait.append(linkA('AI팀에 분석 요청', issueUrl('추가', f), 'btn'));
        card.append(wait);
      }
      box.append(card);
    });
  }

  async function ensureStockList() {
    if (stockList) return stockList;
    try { stockList = (await (await fetch('data/stock_list.json')).json()).stocks || []; }
    catch (e) { stockList = []; }
    return stockList;
  }

  function setupSearch() {
    const input = $('stock-search'); const ul = $('search-results');
    const close = () => { ul.hidden = true; ul.replaceChildren(); };
    input.addEventListener('focus', ensureStockList);
    input.addEventListener('input', async () => {
      const q = input.value.trim().toLowerCase().replace(/\s+/g, '');
      if (!q) { close(); return; }
      const list = await ensureStockList();
      const hits = [];
      for (const [name, code] of list) {
        const n = name.toLowerCase().replace(/\s+/g, '');
        if (code.startsWith(q) || n.includes(q)) hits.push([name, code, n.startsWith(q) || code === q ? 0 : 1]);
        if (hits.length > 60) break;
      }
      hits.sort((a, b) => a[2] - b[2] || a[0].length - b[0].length);
      ul.replaceChildren();
      if (!hits.length) { ul.append(el('li', 'muted', list.length ? '검색 결과가 없어요.' : '종목 목록을 불러오지 못했어요.')); ul.hidden = false; return; }
      hits.slice(0, 8).forEach(([name, code]) => {
        const li = el('li'); const b = el('button', 'result'); b.type = 'button';
        b.append(el('span', 'stock-name', name), el('span', 'stock-code', code), el('span', 'star', '☆'));
        b.addEventListener('click', () => { addFav(code, name); input.value = ''; close(); });
        li.append(b); ul.append(li);
      });
      ul.hidden = false;
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    document.addEventListener('click', (e) => { if (!e.target.closest('.search')) close(); });
  }

  // ---------- 뉴스 3줄 요약 ----------
  function newsBody(n) {
    const wrap = el('div', 'news-body');
    const ol = el('ol', 'news-lines'); asList(n.lines).slice(0, 3).forEach((t) => ol.append(el('li', null, t))); wrap.append(ol);
    const src = el('p', 'news-src'); src.append(el('span', null, '출처 '));
    (n.sources || []).forEach((s, i) => {
      if (i) src.append(' · ');
      const u = safeUrl(s.url); const label = `${s.name || '기사'}${s.date ? ' ' + s.date : ''}`;
      src.append(u ? linkA(label, u) : el('span', null, label));
    });
    if (!(n.sources || []).length) src.append(el('span', null, '없음'));
    wrap.append(src);
    return wrap;
  }
  function renderNewsCol(id, items, emptyText) {
    const box = $(id); box.replaceChildren();
    if (!items || !items.length) { box.append(el('p', 'empty', emptyText)); return; }
    items.forEach((n) => {
      const card = el('article', 'news-item');
      const h = el('p', 'news-name', n.name || ''); if (n.code) h.append(el('span', 'stock-code', n.code));
      card.append(h, newsBody(n)); box.append(card);
    });
  }
  function renderNews() {
    const nd = (current && current.news_digest) || {};
    renderNewsCol('news-volatile', nd.volatile, '오늘은 없음');
    renderNewsCol('news-hot', nd.hot, '오늘은 없음');
    const rm = removedSet();
    const mine = new Set(allFavs().filter((f) => !rm.has(f.code)).map((f) => f.code));
    renderNewsCol('news-watch', (nd.watchlist || []).filter((n) => mine.has(n.code)), '관심 종목 뉴스가 아직 없어요. 관심 종목의 분석을 요청하면 다음 브리핑부터 나와요.');
  }

  // ---------- 단타 브리핑 ----------
  function fillList(id, items) { const ul = $(id); ul.replaceChildren(); asList(items).forEach((t) => ul.append(el('li', null, t))); return asList(items).length; }
  function renderDanta(t) {
    const sec = $('danta');
    if (!t || !((t.picks || []).length || (t.glance || []).length)) { sec.hidden = true; return; }
    sec.hidden = false;
    $('danta-basis').textContent = (t.basis || '') + ' · 시장 숫자는 위 "시장 온도"에 있어요.';
    fillList('danta-glance', t.glance); fillList('danta-easy', t.easy);
    const watch = new Set(syncedList().map((w) => w.code));
    const body = $('danta-picks'); body.replaceChildren();
    (t.picks || []).forEach((p) => {
      const tr = el('tr'); const nm = el('td'); nm.append(el('span', 'stock-name', p.name), el('span', 'stock-code', p.code || '')); tr.append(nm);
      if (watch.has(p.code)) { const c = td('관심 종목 카드에서 자세히 볼 수 있어요.', 'muted'); c.colSpan = 6; tr.append(c); body.append(tr); return; }
      tr.append(td(isNum(p.close) ? fmt.format(p.close) + '원' : '확인 못 함', 'num'));
      tr.append(td(isNum(p.change_pct) ? (p.change_pct > 0 ? '+' : '') + p.change_pct.toFixed(2) + '%' : '–', 'num ' + tone(p.change_pct)));
      tr.append(td(isNum(p.range_pct) ? p.range_pct.toFixed(1) + '%' : '확인 못 함', 'num' + (isNum(p.range_pct) ? '' : ' muted')));
      tr.append(td(isNum(p.volume_ratio) ? p.volume_ratio.toFixed(1) + '배' : '확인 못 함', 'num' + (isNum(p.volume_ratio) ? '' : ' muted')));
      tr.append(td(isNum(p.value_eok) ? fmt.format(p.value_eok) + '억원' : '확인 못 함', 'num' + (isNum(p.value_eok) ? '' : ' muted')));
      tr.append(td(p.note || ''));
      body.append(tr);
    });
    const f = t.foreign || {};
    $('danta-buy').textContent = asList(f.buy).join(', ') || '확인 못 함';
    $('danta-sell').textContent = asList(f.sell).join(', ') || '확인 못 함';
    const st = $('danta-streak'); st.replaceChildren(f.streak || '');
    if (f.source) { const u = safeUrl(f.source.url); st.append(' 출처: '); st.append(u ? linkA(f.source.name, u) : el('span', null, f.source.name)); }
    fillList('danta-signals', f.signals);
    const nu = $('danta-news'); nu.replaceChildren();
    (t.news || []).forEach((n) => { const li = el('li'); const u = safeUrl(n.url); li.append(u ? linkA(n.title, u) : el('span', null, n.title), el('span', 'muted small', ` · ${n.source || ''} ${n.date || ''}`)); nu.append(li); });
    $('danta-news-wrap').hidden = !(t.news || []).length;
    fillList('danta-direction', t.direction);
    $('danta-unc-wrap').hidden = !fillList('danta-unc', t.unconfirmed);
    $('danta-disclaimer').textContent = t.disclaimer || '참고용 정보이며 투자 권유가 아니에요. 자동 주문은 하지 않아요.';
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
    current = d;
    renderWatch();
    renderNews();
    renderDanta(d.danta);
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

  // ---------- 최신 뉴스 (주말·휴일에도 갱신) ----------
  async function loadLatestNews() {
    let n;
    try { const r = await fetch('data/news_latest.json', { cache: 'no-store' }); if (!r.ok) return; n = await r.json(); }
    catch (e) { return; }
    const items = n.items || [];
    if (!items.length && !(n.events || []).length) return;
    $('latest-news').hidden = false;
    const t = new Date(n.updated_at);
    $('latest-label').textContent = (n.label || '') + (isNaN(t) ? '' : ' · ' + t.toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' }) + ' 갱신');
    $('latest-basis').textContent = n.basis || '';
    const box = $('latest-items'); box.replaceChildren();
    items.forEach((it) => {
      const card = el('article', 'news-item');
      const h = el('p', 'news-name'); h.append(el('span', 'tag', it.group || '뉴스'), ' ', it.title || ''); card.append(h, newsBody(it)); box.append(card);
    });
    $('latest-events-wrap').hidden = !(n.events || []).length;
    if ((n.events || []).length) renderEvents(n.events, 'latest-events');
    $('latest-note').textContent = n.note || '';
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
    loadLatestNews();
  }

  // ===== 차트 확대·축소 보기 (마우스 휠, 드래그, 폰 두 손가락 핀치, 두 번 탭) =====
  const chartUrl = (code, k) => `https://ssl.pstatic.net/imgfinance/chart/item/candle/${k}/${code}.png`;
  let viewer = null;
  function openViewer(src, title) {
    if (!viewer) viewer = buildViewer();
    viewer.open(src, title);
  }
  function buildViewer() {
    const MIN = 1, MAX = 8;
    const root = el('div', 'zv'); root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    const top = el('div', 'zv-top'); const ttl = el('p', 'zv-title');
    const close = el('button', 'zv-btn zv-close', '✕'); close.type = 'button'; close.setAttribute('aria-label', '닫기');
    top.append(ttl, close);
    const stage = el('div', 'zv-stage'); const img = el('img', 'zv-img'); img.referrerPolicy = 'no-referrer'; img.draggable = false; stage.append(img);
    const ctr = el('div', 'zv-ctrl');
    const mk = (t, lab) => { const b = el('button', 'zv-btn', t); b.type = 'button'; b.setAttribute('aria-label', lab); ctr.append(b); return b; };
    const out = mk('−', '축소'); const lvl = el('span', 'zv-level', '100%'); ctr.append(lvl); const inn = mk('+', '확대'); const reset = mk('↺', '원래 크기로');
    const hint = el('p', 'zv-hint', '두 손가락으로 벌리거나 두 번 탭하면 확대, 끌어서 이동해요.');
    root.append(top, stage, ctr, hint); document.body.append(root);

    let s = 1, x = 0, y = 0; let lastFocus = null;
    const apply = (anim) => {
      const r = stage.getBoundingClientRect();
      const mx = Math.max(0, (img.offsetWidth * s - r.width) / 2), my = Math.max(0, (img.offsetHeight * s - r.height) / 2);
      x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
      img.style.transition = anim ? 'transform .2s ease' : 'none';
      img.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
      lvl.textContent = Math.round(s * 100) + '%';
      out.disabled = s <= MIN; inn.disabled = s >= MAX;
    };
    // (cx, cy): 화면에서 확대 중심점. 그 점이 손가락/마우스 아래 그대로 있게 계산해요.
    const zoomTo = (ns, cx, cy, anim) => {
      ns = Math.max(MIN, Math.min(MAX, ns));
      const r = stage.getBoundingClientRect();
      const px = (cx == null ? r.width / 2 : cx - r.left) - r.width / 2;
      const py = (cy == null ? r.height / 2 : cy - r.top) - r.height / 2;
      x = px - (px - x) * (ns / s); y = py - (py - y) * (ns / s); s = ns;
      if (s === MIN) { x = 0; y = 0; }
      apply(anim);
    };
    inn.addEventListener('click', () => zoomTo(s * 1.6, null, null, true));
    out.addEventListener('click', () => zoomTo(s / 1.6, null, null, true));
    reset.addEventListener('click', () => { s = 1; x = 0; y = 0; apply(true); });
    stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomTo(s * Math.exp(-e.deltaY * 0.0025), e.clientX, e.clientY, false); }, { passive: false });

    const pts = new Map(); let pinch = null; let drag = null; let lastTap = 0;
    stage.addEventListener('pointerdown', (e) => {
      stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s }; drag = null;
      } else if (pts.size === 1) {
        drag = { sx: e.clientX, sy: e.clientY, x, y };
        const now = Date.now();
        if (now - lastTap < 300) { zoomTo(s > 1.5 ? 1 : 3, e.clientX, e.clientY, true); lastTap = 0; drag = null; } else lastTap = now;
      }
    });
    stage.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        zoomTo(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2, false);
      } else if (drag) { x = drag.x + e.clientX - drag.sx; y = drag.y + e.clientY - drag.sy; apply(false); }
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pts.size === 1) { const [p] = [...pts.values()]; drag = { sx: p.x, sy: p.y, x, y }; } if (!pts.size) drag = null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);

    const hide = () => { root.hidden = true; document.body.classList.remove('zv-lock'); if (lastFocus) lastFocus.focus(); };
    close.addEventListener('click', hide);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hide();
      else if (e.key === '+' || e.key === '=') zoomTo(s * 1.6, null, null, true);
      else if (e.key === '-') zoomTo(s / 1.6, null, null, true);
    });
    window.addEventListener('resize', () => { if (!root.hidden) apply(false); });
    return {
      open(src, title) {
        lastFocus = document.activeElement; ttl.textContent = title; img.alt = title + ' 차트';
        s = 1; x = 0; y = 0; img.onload = () => apply(false); img.src = src;
        root.hidden = false; document.body.classList.add('zv-lock'); apply(false); close.focus();
      },
    };
  }

  setupSearch();
  init();
})();
