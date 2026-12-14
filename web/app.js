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

  let briefMarket = null;
  function renderMarket(m) {
    briefMarket = m || null;
    renderTemp();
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
      if ((e.up || []).length || (e.down || []).length) {
        const fc = el('div', 'event-fc');
        if (e.if) fc.append(el('p', 'event-if', e.if));
        [['up', '▲ 오를 수 있는 종목'], ['down', '▼ 내릴 수 있는 종목']].forEach(([k, label]) => {
          if (!(e[k] || []).length) return;
          const row = el('div', 'event-fc-row ' + k);
          row.append(el('span', 'event-k', label));
          e[k].forEach((n) => row.append(el('span', 'fc-chip ' + k, n)));
          fc.append(row);
        });
        fc.append(el('p', 'event-fc-note', 'Claude의 예상일 뿐이에요. 결과가 반대면 방향도 반대예요.'));
        item.append(fc);
      }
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

  // 검색용 이름 정리: 공백 제거, 소문자, 한글로 쓴 영문 회사 약칭을 영문으로.
  const NAME_ALIAS = [['엘지', 'lg'], ['에스케이', 'sk'], ['씨제이', 'cj'], ['케이티', 'kt'], ['지에스', 'gs'], ['에이치디', 'hd'], ['엘에스', 'ls']];
  function normName(s) { let n = String(s || '').trim().toLowerCase().replace(/\s+/g, ''); NAME_ALIAS.forEach(([k, v]) => { n = n.split(k).join(v); }); return n; }
  function grams(s) { const g = new Set(); for (let i = 0; i < s.length - 1; i += 1) g.add(s.slice(i, i + 2)); if (!g.size) g.add(s); return g; }

  // 종목 검색창을 붙여요. onPick(code, name) 이 고른 종목을 받아요.
  function bindSearch(inputId, ulId, onPick, mark) {
    const input = $(inputId); const ul = $(ulId);
    const close = () => { ul.hidden = true; ul.replaceChildren(); };
    input.addEventListener('focus', ensureStockList);
    input.addEventListener('input', async () => {
      const q = normName(input.value);
      if (!q) { close(); return; }
      const list = await ensureStockList();
      let hits = [];
      for (const [name, code] of list) {
        const n = normName(name);
        if (code.startsWith(q) || n.includes(q)) hits.push([name, code, n.startsWith(q) || code === q ? 0 : 1]);
      }
      // 오타(예: 솔류션)나 띄어쓰기가 달라도 찾도록 비슷한 이름을 골라요.
      if (!hits.length && q.length >= 3) {
        const qg = grams(q);
        for (const [name, code] of list) {
          const ng = grams(normName(name)); let same = 0; qg.forEach((g) => { if (ng.has(g)) same += 1; });
          const sc = same / qg.size; if (sc >= 0.5) hits.push([name, code, 2 - sc]);
        }
      }
      hits.sort((a, b) => a[2] - b[2] || a[0].length - b[0].length);
      ul.replaceChildren();
      if (!hits.length) { ul.append(el('li', 'muted', list.length ? '검색 결과가 없어요.' : '종목 목록을 불러오지 못했어요.')); ul.hidden = false; return; }
      hits.slice(0, 8).forEach(([name, code]) => {
        const li = el('li'); const btn = el('button', 'result'); btn.type = 'button';
        btn.append(el('span', 'stock-name', name), el('span', 'stock-code', code), el('span', 'star', mark || '☆'));
        btn.addEventListener('click', () => { onPick(code, name, input); close(); });
        li.append(btn); ul.append(li);
      });
      ul.hidden = false;
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    document.addEventListener('click', (e) => { if (!input.closest('.search').contains(e.target)) close(); });
  }
  function setupSearch() {
    bindSearch('stock-search', 'search-results', (code, name, input) => { addFav(code, name); input.value = ''; });
  }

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
    const has = !!(t && ((t.picks || []).length || (t.glance || []).length));
    $('danta-empty').hidden = has;
    if (!has) { sec.hidden = true; return; }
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
    renderHoldings();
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
    latestPrices = n.prices || {};
    renderHoldings();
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


  // ---------- 내 종목 (이 기기에만 저장) ----------
  const HOLD_KEY = 'rto.holdings';
  let latestPrices = {};
  let holdPick = null;
  function loadHolds() {
    try { const v = JSON.parse(localStorage.getItem(HOLD_KEY) || '[]'); return Array.isArray(v) ? v.filter((h) => h && validCode(h.code) && h.qty > 0 && h.avg > 0) : []; }
    catch (e) { return []; }
  }
  function saveHolds(list) { try { localStorage.setItem(HOLD_KEY, JSON.stringify(list)); } catch (e) { /* 저장 공간 없음 */ } }
  function holdMsg(t) { $('hold-msg').textContent = t || ''; }
  // 가장 최근 종가: 최신 뉴스(주말 갱신) 가격이 브리핑 날짜보다 새로우면 그걸 써요.
  function priceOf(code, manual) {
    const p = latestPrices[code]; const st = ((current && current.stocks) || []).find((x) => x.code === code);
    const cands = [];
    if (p && isNum(p.close)) cands.push({ price: p.close, date: p.date || '', src: '최신 뉴스' });
    if (st && isNum(st.close)) cands.push({ price: st.close, date: (current && current.date) || '', src: '브리핑의 전일 종가' });
    cands.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    if (cands.length) return cands[0];
    if (isNum(manual) && manual > 0) return { price: manual, date: '', src: '직접 입력' };
    return null;
  }
  const won = (n) => fmt.format(Math.round(n)) + '원';
  const pct = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + '%';
  const tick = (p) => { const t = p < 2000 ? 1 : p < 5000 ? 5 : p < 20000 ? 10 : p < 50000 ? 50 : p < 200000 ? 100 : p < 500000 ? 500 : 1000; return Math.round(p / t) * t; };

  function renderHoldings() {
    const list = loadHolds();
    const box = $('hold-list'); box.replaceChildren();
    const sum = $('hold-summary');
    let cost = 0, value = 0, priced = 0;
    const rows = list.map((h) => { const pr = priceOf(h.code, h.manual); const v = pr ? pr.price * h.qty : null; cost += h.avg * h.qty; if (v != null) { value += v; priced++; } return { h, pr, v }; });
    rows.forEach(({ h, pr, v }) => {
      const card = el('article', 'hold-card');
      const head = el('div', 'hold-head');
      head.append(el('span', 'stock-name', h.name), el('span', 'stock-code', h.code));
      if (h.short) head.append(el('span', 'tag hot', '단기'));
      const rm = el('button', 'icon-btn', '삭제'); rm.type = 'button'; rm.setAttribute('aria-label', h.name + ' 삭제');
      rm.addEventListener('click', () => { saveHolds(loadHolds().filter((x) => x.code !== h.code)); holdMsg(h.name + '을(를) 지웠어요.'); renderHoldings(); });
      head.append(rm); card.append(head);
      const g = el('dl', 'hold-grid');
      const add = (k, val, cls) => { g.append(el('dt', null, k), el('dd', cls, val)); };
      add('수량', fmt.format(h.qty) + '주'); add('평단', won(h.avg)); add('매수 금액', won(h.avg * h.qty));
      if (pr) {
        const r = (pr.price - h.avg) / h.avg * 100;
        add('현재가', won(pr.price) + (pr.date ? ` (${pr.date} ${pr.src})` : ` (${pr.src})`));
        add('평가 금액', won(v)); add('수익률', pct(r), tone(r)); add('평가 손익', signed(Math.round(v - h.avg * h.qty)) + '원', tone(v - h.avg * h.qty));
        if (value > 0 && priced === rows.length) add('비중', (v / value * 100).toFixed(1) + '%', v / value > 0.3 ? 'warn' : '');
      } else {
        add('현재가', '가격 정보 없음', 'muted');
      }
      card.append(g);
      if (!latestPrices[h.code] && !((current && current.stocks) || []).some((x) => x.code === h.code)) {
        const f = el('form', 'manual-price'); const inp = el('input'); inp.type = 'number'; inp.min = '1'; inp.placeholder = '현재가 직접 입력(원)'; if (h.manual) inp.value = h.manual;
        const sb = el('button', 'btn small', '적용'); sb.type = 'submit'; f.append(inp, sb);
        f.addEventListener('submit', (e) => { e.preventDefault(); const val = Number(inp.value); const all = loadHolds(); const x = all.find((y) => y.code === h.code); if (x) { x.manual = val > 0 ? val : undefined; saveHolds(all); renderHoldings(); } });
        card.append(f);
      }
      box.append(card);
    });
    sum.hidden = !rows.length; sum.replaceChildren();
    if (rows.length) {
      const items = [['보유 종목', rows.length + '개'], ['매수 금액 합계', won(cost)]];
      if (priced === rows.length) { const r = (value - cost) / cost * 100; items.push(['평가 금액 합계', won(value)], ['전체 수익률', pct(r), tone(r)]); }
      items.forEach(([k, v, c]) => { const d = el('div', 'stat'); d.append(el('span', 'stat-label', k), el('span', 'stat-value ' + (c || ''), v)); sum.append(d); });
    }
    $('hold-price-note').textContent = rows.length ? '현재가는 가장 최근 종가예요. 키움 연결 후에는 모든 종목 가격이 자동으로 채워져요. 아침 브리핑에 없는 종목은 현재가를 직접 넣을 수 있어요.' : '';
    renderExitGuide(rows, value, priced === rows.length);
    renderAlerts();
  }

  function setupHoldings() {
    bindSearch('hold-search', 'hold-results', (code, name, input) => { holdPick = { code, name }; input.value = name + ' (' + code + ')'; $('hold-qty').focus(); }, '＋');
    $('hold-search').addEventListener('input', () => { holdPick = null; });
    $('hold-form').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!holdPick) { holdMsg('먼저 종목을 검색해서 골라 주세요.'); return; }
      const qty = Math.floor(Number($('hold-qty').value)); const avg = Number($('hold-avg').value);
      if (!(qty > 0) || !(avg > 0)) { holdMsg('수량과 평단을 숫자로 넣어 주세요.'); return; }
      const all = loadHolds(); const ex = all.find((x) => x.code === holdPick.code);
      if (ex) { const nq = ex.qty + qty; ex.avg = Math.round((ex.avg * ex.qty + avg * qty) / nq); ex.qty = nq; holdMsg(holdPick.name + ' 수량을 합치고 평단을 다시 계산했어요.'); }
      else { if (all.length >= 30) { holdMsg('최대 30종목까지 넣을 수 있어요.'); return; } all.push({ code: holdPick.code, name: holdPick.name, qty, avg, short: $('hold-short').checked || undefined }); holdMsg(holdPick.name + '을(를) 추가했어요. 이 기기에만 저장돼요.'); }
      saveHolds(all); holdPick = null; $('hold-form').reset(); renderHoldings();
    });
  }

  // ---------- 익절 · 추가 매수 · 추가 매도 ----------
  function renderExitGuide(rows, total, allPriced) {
    const box = $('exit-list'); box.replaceChildren();
    if (!rows.length) { box.append(el('p', 'muted', '위에서 종목을 추가하면 여기에 나와요.')); return; }
    const guides = (current && current.positions_guide) || {};
    rows.forEach(({ h, pr, v }) => {
      const g = guides[h.code] || {};
      const w = ((current && current.watchlist) || []).find((x) => x.code === h.code);
      const st = ((current && current.stocks) || []).find((x) => x.code === h.code);
      const card = el('article', 'exit-card');
      const head = el('div', 'hold-head'); head.append(el('span', 'stock-name', h.name), el('span', 'stock-code', h.code));
      const verdict = g.verdict || (w && w.entry);
      if (h.short) {
        const r0 = pr ? (pr.price - h.avg) / h.avg * 100 : null;
        head.append(el('span', 'tag hot', '단기매매'));
        card.append(head);
        card.append(el('p', 'exit-now ' + (r0 != null && r0 <= -5 ? 'down' : ''), r0 == null ? '현재가를 알 수 없어요.' : r0 <= -7 ? `손절 구간이에요(${pct(r0)}). 정리해요.` : r0 <= -5 ? `손절 주의(${pct(r0)}).` : `지금 수익률 ${pct(r0)}.`));
        box.append(card); return;
      }
      const sg0 = signals && (signals.items || []).find((x) => x.code === h.code);
      if (sg0) head.append(el('span', 'tag', '오늘의 신호: ' + sg0.action));
      else if (verdict) head.append(el('span', 'tag' + (verdict === '회피' ? ' hot' : ''), '운용부: ' + verdict));
      card.append(head);
      const r = pr ? (pr.price - h.avg) / h.avg * 100 : null;
      const sg = sg0;
      if (sg) {
        // 버핏 원칙 신호가 있는 종목: 평단 대신 내재가치 기준으로 판단해요.
        const act = sg.action === '매수' ? '추가 매수' : sg.action === '매수 대기' ? '추가 매수 대기' : sg.action;
        card.append(el('p', 'exit-now ' + (ACT_CLS[sg.action] === 'sell' ? 'up' : ACT_CLS[sg.action] === 'buy' ? 'down' : ''), `${act}: ${sg.why}` + (r != null ? ` (내 수익률 ${pct(r)})` : '')));
        const ul2 = el('ul', 'exit-rules');
        const li2 = (label, text, cls) => { const x = el('li', cls); x.append(el('b', null, label + ' '), text); ul2.append(x); };
        if (allPriced && total > 0 && v / total > 0.2) li2('비중', '이 종목이 전체의 ' + (v / total * 100).toFixed(0) + '%예요. 20%가 넘어서 신호와 상관없이 일부 줄여요.', 'tr');
        if (ul2.childNodes.length) card.append(ul2);
        box.append(card); return;
      }
      // 지금 어느 단계인지 한 줄로
      let now = '현재가를 알 수 없어 단계를 판단하지 못했어요.';
      if (r != null) {
        if (r >= 30) now = '익절 2차 구간이에요(+30% 이상). 남은 물량은 5일선 이탈 때 정리하는 걸 고려해요.';
        else if (r >= 15) now = '익절 1차 구간이에요(+15% 이상). 1/3 익절을 고려해요.';
        else if (r <= -15) now = '비중 축소 검토 구간이에요(−15% 이하). 운용부 판단과 200일선을 확인해요.';
        else if (r <= -10) now = verdict === '회피' ? '−10% 아래지만 운용부가 회피라서 추가 매수는 하지 않아요.' : '추가 매수 검토 구간이에요(−10% 이하). 버핏 기준 통과와 운용부 판단을 확인해요.';
        else now = '지금은 기다리는 구간이에요(' + pct(r) + ').';
      }
      card.append(el('p', 'exit-now ' + (r == null ? 'muted' : r >= 15 ? 'up' : r <= -10 ? 'down' : ''), now));
      const ul = el('ul', 'exit-rules');
      const li = (label, text, cls) => { const x = el('li', cls); x.append(el('b', null, label + ' '), text); ul.append(x); };
      if (r != null && r >= 30) li('익절 2차', '+30%를 넘었어요. 1/3을 팔고, 나머지는 5일선 이탈 때 정리해요.', 'tp');
      else if (r != null && r >= 15) li('익절 1차', '+15%를 넘었어요. 1/3 익절을 고려해요.', 'tp');
      if (r != null && r <= -15) li('추가 매도', '−15% 아래예요. 일부 축소를 검토해요.', 'tr');
      else if (r != null && r <= -10 && verdict !== '회피') li('추가 매수', '−10% 아래예요. 버핏 기준을 통과하면 처음 금액의 1/3 이내로 더 살 수 있어요.', 'ab');
      if (allPriced && total > 0 && v / total > 0.3) li('비중', '이 종목이 전체의 ' + (v / total * 100).toFixed(0) + '%예요. 30%가 넘어 일부 줄이는 걸 고려해요.', 'tr');
      if (ul.childNodes.length) card.append(ul);
      const ai = [['익절', g.take_profit], ['추가 매수', g.add_buy], ['추가 매도', g.trim]].filter(([, t]) => asList(t).length);
      if (ai.length || g.note) {
        const box2 = el('div', 'exit-ai'); box2.append(el('p', 'pick-label', 'AI팀 종목별 조건' + (current && current.date ? ` (${current.date})` : '')));
        ai.forEach(([k, t]) => { const p2 = el('p', 'small'); p2.append(el('b', null, k + ': '), asList(t).join(' · ')); box2.append(p2); });
        if (g.note) box2.append(el('p', 'muted small', g.note));
        card.append(box2);
      }
      box.append(card);
    });
  }

  // ---------- 레퍼런스팀 ----------
  async function loadReference() {
    let r;
    try { const res = await fetch('data/reference.json', { cache: 'no-store' }); if (!res.ok) return; r = await res.json(); }
    catch (e) { return; }
    const box = $('ref-list'); box.replaceChildren();
    const items = r.items || [];
    if (!items.length) box.append(el('p', 'muted', '아직 비교한 글이 없어요. 새 유료 글을 전달받으면 여기에 비교 결과가 올라와요.'));
    items.forEach((it) => {
      const card = el('article', 'ref-card');
      const h = el('div', 'ref-head');
      h.append(el('span', 'date-badge', it.date || '날짜 미확인'), el('span', 'tag', it.source || '출처'), el('h3', null, it.title || ''));
      card.append(h);
      const cols = el('div', 'ref-cols');
      const c1 = el('div', 'ref-col theirs'); c1.append(el('p', 'pick-label', '이효석아카데미 관점')); asList(it.their_view).forEach((t) => c1.append(el('p', null, t)));
      const c2 = el('div', 'ref-col ours'); c2.append(el('p', 'pick-label', '우리 AI팀 분석')); asList(it.our_view).forEach((t) => c2.append(el('p', null, t)));
      cols.append(c1, c2); card.append(cols);
      if (asList(it.agree).length) block(card, '같은 점', it.agree, 'ref-agree');
      if (asList(it.differ).length) block(card, '다른 점', it.differ, 'ref-differ');
      if (it.takeaway) { const p2 = el('p', 'ref-take'); p2.append(el('b', null, '운용부 한 줄: '), it.takeaway); card.append(p2); }
      const u = safeUrl(it.url); if (u) { const p3 = el('p', 'muted small'); p3.append(linkA('원문 보기', u)); card.append(p3); }
      box.append(card);
    });
    $('ref-note').textContent = r.note || '';
  }

  // ---------- 미국장 · 밤 단타 ----------
  async function loadUS() {
    let u;
    try { const res = await fetch('data/us_latest.json', { cache: 'no-store' }); if (!res.ok) return; u = await res.json(); }
    catch (e) { return; }
    const usd = (n) => isNum(n) ? '$' + n.toFixed(2) : '—';
    const pct = (n) => isNum(n) ? (n > 0 ? '+' : '') + n.toFixed(2) + '%' : '';
    $('us-basis').textContent = `기준: ${u.as_of || '미국 장 마감'} · 관심 종목 ${(u.watchlist || []).length}개`;
    const sm = $('us-summary'); sm.replaceChildren(); (u.summary || []).forEach((t) => sm.append(el('li', null, t))); sm.hidden = !(u.summary || []).length;
    const mv = $('us-moves'); mv.replaceChildren();
    (u.moves || []).forEach((m) => {
      const b = el('span', 'us-move' + (m.moving ? ' moving' : ''));
      b.append(el('b', null, m.symbol), el('span', null, usd(m.price) + ' '), el('span', m.pct > 0 ? 'us-up' : m.pct < 0 ? 'us-down' : null, pct(m.pct)));
      mv.append(b);
    });
    const sc = $('us-scan'); sc.replaceChildren();
    const hits = (u.scan && u.scan.hits) || [];
    if (!hits.length) { const tr = el('tr'); const td = el('td', 'muted', '오늘은 조건에 맞는 종목이 없어요.'); td.colSpan = 4; tr.append(td); sc.append(tr); }
    hits.forEach((h) => { const tr = el('tr'); tr.append(el('td', null, h.symbol), el('td', null, (h.setups || []).join(', ')), el('td', 'num', usd(h.price)), el('td', 'num', isNum(h.rsi) ? String(h.rsi) : '—')); sc.append(tr); });
    const nw = $('us-news'); nw.replaceChildren();
    (u.news || []).forEach((n) => {
      const li = el('li'); li.append(el('span', 'tag', n.ticker || ''), ' ');
      const url = safeUrl(n.link); li.append(url ? linkA(n.title || '', url) : el('span', null, n.title || ''));
      if (n.ko) li.append(el('span', 'ko', n.ko));
      nw.append(li);
    });
    const cg = u.congress || {};
    $('us-congress-since').textContent = cg.since ? `(${cg.since} 이후 신고)` : '';
    $('us-pelosi').textContent = (cg.pelosi || []).length ? `펠로시 의원 신고 ${cg.pelosi.length}건이 있어요.` : '최근 30일 동안 펠로시 의원의 새 신고는 없어요.';
    const cl = $('us-congress'); cl.replaceChildren();
    (cg.filings || []).forEach((f) => { const li = el('li'); li.append(`${f.filed || ''} · ${f.name || ''} (${f.district || ''}) `); const url = safeUrl(f.url); if (url) li.append(linkA('신고서', url)); cl.append(li); });
    const an = $('us-analyst'); an.replaceChildren();
    if (!(u.analyst || []).length) an.append(el('p', 'muted', 'SEC 연락처 설정 후 채워져요.'));
    const nt = $('us-notes'); nt.replaceChildren(); (u.notes || []).forEach((t) => nt.append(el('li', null, t)));
    $('us-disclaimer').textContent = u.disclaimer || '';
    const night = u.night || {};
    const nc = $('night-cands'); nc.replaceChildren();
    const cands = night.candidates || [];
    if (!cands.length) { const tr = el('tr'); const td = el('td', 'muted', '아직 후보가 없어요. 평일 아침 브리핑 때 채워져요.'); td.colSpan = 5; tr.append(td); nc.append(tr); }
    cands.forEach((c) => {
      const tr = el('tr');
      const c5 = isNum(c.close) ? c.close * 0.95 : null, c7 = isNum(c.close) ? c.close * 0.93 : null;
      tr.append(el('td', null, c.symbol), el('td', null, c.reason || ''), el('td', 'num', usd(c.close)), el('td', 'num', usd(c5)), el('td', 'num', usd(c7)));
      nc.append(tr);
    });
    const nr = $('night-rules'); nr.replaceChildren(); (night.rules || []).forEach((t) => nr.append(el('li', null, t)));
    $('night-note').textContent = night.note || '';
  }

  // ---------- 단타 스캐너 (PC trader 스킬 결과) ----------
  const SCAN_STEPS = [
    ['scan', '일봉 스캔: 미국 전 종목에서 조건에 맞는 차트 찾기'],
    ['orb', '시가 범위 돌파 스캔 (장 시작 20분 뒤)'],
    ['news', '후보 뉴스·공시 확인 (호재/악재, 출처)'],
    ['entry', '고른 종목의 매수 타점 확인'],
    ['exit', '손절가·익절가 정하기'],
    ['sim', '1만 번 시뮬레이션 + 과거 같은 규칙 결과'],
    ['budget', '예산에 맞는 수량 계산 + 손실 한도 확인'],
  ];
  async function loadScan() {
    let d;
    try { const res = await fetch('data/us_scan.json', { cache: 'no-store' }); if (!res.ok) return; d = await res.json(); }
    catch (e) { return; }
    const usd = (n) => isNum(n) ? '$' + n.toFixed(2) : '—';
    const n0 = (n) => isNum(n) ? fmt.format(n) : '—';
    const t = d.tonight || {};
    $('scan-basis').textContent = `종가 기준: ${(d.as_of || '—').replace(' close', '')} · 스캔 시각: ${d.scanned_at ? new Date(d.scanned_at).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '—'} · 데이터: ${d.source || '—'} (무료 데이터라 늦을 수 있어요)`;
    const st = $('scan-stats'); st.replaceChildren();
    [['전체 종목', d.universe], ['실제 스캔', d.scanned], ['실패', d.failed], ['조건 통과', d.matched]].forEach(([k, v]) => {
      const b = el('div', 'scan-stat'); b.append(el('b', null, n0(v)), el('span', null, k)); st.append(b);
    });
    const done = new Set(t.steps_done || []); if (d.scanned) done.add('scan');
    const ol = $('scan-steps'); ol.replaceChildren();
    SCAN_STEPS.forEach(([k, label]) => { const li = el('li', done.has(k) ? 'done' : null, label); li.append(el('span', 'st', done.has(k) ? '완료' : '대기')); ol.append(li); });

    $('scan-night-date').textContent = t.date || '';
    const nb = $('scan-night-body');
    if (t.status && t.status !== 'pending') {
      nb.replaceChildren();
      if (t.summary) nb.append(el('p', null, t.summary));
      if ((t.orb || []).length) {
        nb.append(el('p', 'pick-label', '시가 범위 돌파'));
        const w = el('div', 'table-wrap'); const tb = el('table', 'table');
        const th = el('thead'); const hr = el('tr'); ['종목', '현재가', '시가 범위 고가', '메모'].forEach((x, i) => hr.append(el('th', i && i < 3 ? 'num' : null, x))); th.append(hr);
        const bd = el('tbody'); t.orb.forEach((o) => { const tr = el('tr'); tr.append(el('td', null, o.symbol), el('td', 'num', usd(o.price)), el('td', 'num', usd(o.or_high)), el('td', null, o.note || '')); bd.append(tr); });
        tb.append(th, bd); w.append(tb); nb.append(w);
      }
      (t.news || []).forEach((nw) => {
        nb.append(el('p', 'pick-label', `${nw.symbol} 뉴스`));
        const ul = el('ul', 'small');
        [['good', '호재', 'scan-good'], ['bad', '악재', 'scan-bad']].forEach(([k, lab, cls]) => (nw[k] || []).forEach((x) => {
          const li = el('li'); li.append(el('b', cls, lab + ' '), x.t || ''); const u = safeUrl(x.url); if (u) { li.append(' '); li.append(linkA('출처', u)); } ul.append(li);
        }));
        nb.append(ul);
      });
      const pl = t.plan;
      if (pl && pl.symbol) {
        nb.append(el('p', 'pick-label', `계획: ${pl.symbol}`));
        const g = el('div', 'scan-plan');
        [['매수 타점', usd(pl.entry)], ['손절가', usd(pl.stop)], ['익절가', usd(pl.target)], ['수량', isNum(pl.qty) ? pl.qty + '주' : '—'], ['최대 손실', usd(pl.risk_usd)], ['손실 한도', pl.risk_ok === true ? '통과' : pl.risk_ok === false ? '초과' : '—']]
          .forEach(([k, v]) => { const b = el('div', 'scan-stat'); b.append(el('b', null, v), el('span', null, k)); g.append(b); });
        nb.append(g);
        const sm = pl.sims;
        if (sm) nb.append(el('p', 'small', `${n0(sm.n)}번 시뮬레이션: 익절가 먼저 ${sm.target_first}% · 손절가 먼저 ${sm.stop_first}% · 둘 다 안 닿음 ${sm.neither}%`));
        if (pl.history) nb.append(el('p', 'small', '과거 같은 규칙: ' + pl.history));
        if (pl.note) nb.append(el('p', 'muted small', pl.note));
      }
      if (t.note) nb.append(el('p', 'muted small', t.note));
    }

    const box = $('scan-groups'); box.replaceChildren();
    (d.groups || []).forEach((g) => {
      const det = el('details', 'scan-group'); const sm = el('summary', null, g.name); sm.append(el('small', null, `${g.count}개 · ${g.desc}`)); det.append(sm);
      const w = el('div', 'table-wrap'); const tb = el('table', 'table');
      const th = el('thead'); const hr = el('tr'); ['종목', '종가', 'RSI', '거래대금(백만$)'].forEach((x, i) => hr.append(el('th', i ? 'num' : null, x))); th.append(hr);
      const bd = el('tbody'); (g.top || []).forEach((r) => { const tr = el('tr'); tr.append(el('td', null, r.symbol), el('td', 'num', usd(r.price)), el('td', 'num', isNum(r.rsi) ? String(r.rsi) : '—'), el('td', 'num', isNum(r.value_musd) ? fmt.format(r.value_musd) : '—')); bd.append(tr); });
      tb.append(th, bd); w.append(tb); det.append(w); box.append(det);
    });
  }

  // ---------- 투자 보고서 ----------
  const manwon = (n) => fmt.format(Math.round(n / 10000)) + '만원';
  const rpct = (n, t) => (n / t * 100).toFixed(1) + '%';
  const SECTOR_COLORS = ['#5b8def', '#e0607e', '#36a36c', '#e39b2f', '#8a6be0', '#2fb3c4', '#c9a227', '#7d8799', '#b0b7c4'];
  function stack(barId, legId, parts, total) {
    const bar = $(barId), leg = $(legId); bar.replaceChildren(); leg.replaceChildren();
    parts.forEach((pt, i) => {
      const c = SECTOR_COLORS[i % SECTOR_COLORS.length];
      const seg = el('span', 'seg'); seg.style.width = (pt.v / total * 100) + '%'; seg.style.background = c; seg.title = `${pt.k} ${rpct(pt.v, total)}`;
      bar.append(seg);
      const li = el('li'); const dot = el('i'); dot.style.background = c;
      li.append(dot, el('span', null, pt.k), el('b', null, `${manwon(pt.v)} · ${rpct(pt.v, total)}`)); leg.append(li);
    });
  }
  async function loadReport() {
    let r;
    try { const res = await fetch('data/portfolio_report.json', { cache: 'no-store' }); if (!res.ok) return; r = await res.json(); }
    catch (e) { return; }
    const items = r.items || [], total = r.total || 0;
    $('rp-title').textContent = r.title || '투자 보고서';
    $('rp-basis').textContent = r.price_basis || '';
    fillList('rp-summary', r.summary);
    const sec = new Map();
    items.forEach((it) => sec.set(it.sector, (sec.get(it.sector) || 0) + it.amount));
    if (r.short) sec.set('단기매매(따로 운용)', r.short);
    if (r.cash) sec.set('예비금', r.cash);
    stack('rp-sector-bar', 'rp-sector-legend', [...sec].map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v), total);
    const acc = { ISA: 0, '일반': 0 };
    items.forEach((it) => { acc[it.account] = (acc[it.account] || 0) + it.amount; });
    acc['일반'] += (r.short || 0) + (r.cash || 0);
    stack('rp-acct-bar', 'rp-acct-legend', [{ k: 'ISA 계좌', v: acc.ISA }, { k: '일반 계좌(키움, 단기매매·예비금 포함)', v: acc['일반'] }], total);

    const box = $('rp-items'); box.replaceChildren();
    ['ISA', '일반'].forEach((acct) => {
      box.append(el('p', 'pick-label', acct === 'ISA' ? 'ISA 계좌' : '일반 계좌 (키움)'));
      items.filter((it) => it.account === acct).forEach((it) => {
        const d = el('details', 'rp-item'); const sm = el('summary');
        const nm = el('span', 'rp-name'); nm.append(el('span', 'stock-name', it.name), el('span', 'stock-code', it.code));
        sm.append(nm, el('span', 'tag', it.kind === 'ETF' ? 'ETF' : it.sector), el('span', 'rp-amt', `${fmt.format(it.shares)}주 · ${manwon(it.amount)} (${rpct(it.amount, total)})`));
        d.append(sm);
        line(d, '버핏 기준', it.buffett, it.buffett && it.buffett.startsWith('통과') ? 'rp-pass' : null);
        line(d, '고른 이유', it.why);
        line(d, '위험', it.risk, 'rp-risk');
        line(d, '기준 가격 · 1회분', `${fmt.format(it.price)}원 · 1회분 ${it.unit || 1}주`);
        box.append(d);
      });
    });
    if (r.short) { const p = el('p', 'muted small'); p.textContent = `단기매매 ${manwon(r.short)}은 일반 계좌에 따로 두고 "단타" 탭을 참고해요. 예비금 ${manwon(r.cash || 0)}은 수수료·가격 변동 대비용이에요.`; box.append(p); }

    if (r.short) SHORT_BUDGET = r.short;
    renderSignals(items);

    const tg = $('rp-teams'); tg.replaceChildren();
    (r.teams || []).forEach((t) => {
      const c = el('article', 'team rp-team ' + (t.cls || ''));
      c.append(el('h3', null, t.team), el('p', 'rp-team-verdict', t.verdict || ''));
      const ul = el('ul'); asList(t.points).forEach((x) => ul.append(el('li', null, x))); c.append(ul); tg.append(c);
    });
    const f = r.final || {};
    $('rp-final-verdict').textContent = f.verdict || '';
    fillList('rp-final', f.points);
    $('rp-disclaimer').textContent = r.disclaimer || '';
    const src = $('rp-sources'); src.replaceChildren();
    (r.sources || []).forEach((s, i) => { const u = safeUrl(s.u); if (!u) return; if (i) src.append(', '); src.append(linkA(s.t, u)); });
  }

  // ---------- 시장 온도 (버핏 지수 + VIX + 하이일드) ----------
  const TEMP_ZONE = { '공포': 'cheap', '서늘': 'fair', '적정': 'fair', '더움': 'hot', '과열': 'hot' };
  function renderTemp() {
    const T = signals && signals.market && signals.market.temperature;
    const rk = signals && signals.market && signals.market.risk;
    const bi = T && isNum(T.buffett_pct) ? T.buffett_pct : (briefMarket && isNum(briefMarket.buffett_indicator_pct) ? briefMarket.buffett_indicator_pct : null);
    const parts = $('temp-parts'); if (!parts) return; parts.replaceChildren();
    const z = $('bi-zone'); z.className = 'zone'; z.textContent = '';
    $('bi-value').textContent = T ? String(T.score) : '확인 중';
    if (T) { z.classList.add(TEMP_ZONE[T.label]); z.textContent = T.label; }
    $('gauge-dot').style.left = (T ? T.score : 50) + '%';
    $('gauge').setAttribute('aria-label', T ? `시장 온도 ${T.score}, ${T.label}` : '시장 온도 확인 중');
    const P = (T && T.parts) || {};
    const eff = (k) => (isNum(P[k]) ? (P[k] > 0 ? '온도 +' : P[k] < 0 ? '온도 −' : '온도 ±') + Math.abs(P[k]).toFixed(1) : '');
    const row = (k, v, note, key) => { const li = el('li'); li.append(el('span', 'mkt-label', k), el('span', 'mkt-value', v), el('span', 'muted small', note), el('span', 'temp-eff ' + (P[key] > 0 ? 'up' : P[key] < 0 ? 'down' : 'muted'), eff(key))); parts.append(li); };
    const sg = (n, d = 2) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(d);
    if (bi != null) { const [, lb] = zoneOf(bi); row('버핏 지수', bi.toFixed(1) + '%', lb, 'buffett'); } else row('버핏 지수', '확인 못 함', '계산에서 빠짐', 'buffett');
    if (rk) {
      row('VIX', String(rk.vix), rk.vix >= 40 ? '위기' : rk.vix >= 30 ? '공포' : rk.vix >= 20 ? '주의' : '안정', 'vix');
      row('하이일드', sg(rk.credit_pct) + '%', '1년 고점 대비', 'credit');
    }
    const M = T && T.macro;
    if (M) {
      if (M.fed) {
        const hk = M.fed.chg / 0.25;
        row('금리 예상 (FedWatch)', M.fed.near.toFixed(2) + '% → ' + M.fed.far.toFixed(2) + '%', '6개월 뒤 ' + (Math.abs(hk) < 0.5 ? '동결 예상' : (hk > 0 ? '인상 ' : '인하 ') + Math.abs(hk).toFixed(1) + '번 예상'), 'short_rate');
      } else row('미 3개월 금리', M.short_rate.toFixed(2) + '%', '3개월 ' + sg(M.short_rate_chg) + '%p', 'short_rate');
      row('미 10년 국채', M.long_rate.toFixed(2) + '%', '3개월 ' + sg(M.long_rate_chg) + '%p', 'long_rate');
      row('원·달러 환율', fmt.format(M.usdkrw) + '원', '1년 평균 대비 ' + sg(M.usdkrw_vs_avg, 1) + '%', 'usdkrw');
      row('유가 (WTI)', '$' + M.oil.toFixed(2), '3개월 ' + sg(M.oil_chg, 1) + '%', 'oil');
    }
    if (rk && rk.halt_buys) parts.append(el('li', 'alert bad', '위기 단계: 모든 새 매수를 멈춰요.'));
  }

  // ---------- 생존 규칙 알림 (이 기기에 저장된 보유 종목으로 계산) ----------
  let SHORT_BUDGET = 1800000;
  const LOG_KEY = 'rto.shortlog';
  const thisMonth = () => { const d = new Date(Date.now() + 9 * 3600 * 1000); return d.toISOString().slice(0, 7); };
  function loadLog() { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) { return []; } }
  function saveLog(l) { try { localStorage.setItem(LOG_KEY, JSON.stringify(l)); } catch (e) { /* 저장 공간 없음 */ } }
  function computeAlerts() {
    const out = []; const list = loadHolds();
    let cost = 0, value = 0, missing = 0, shortUnreal = 0;
    list.forEach((h) => {
      const pr = priceOf(h.code, h.manual);
      if (h.short) {
        if (!pr) return;
        const r = (pr.price - h.avg) / h.avg * 100; shortUnreal += (pr.price - h.avg) * h.qty;
        if (r <= -7) out.push({ lv: 'bad', t: `손절 알림: ${h.name} ${pct(r)}. 손절가 ${won(tick(h.avg * 0.93))}(−7%)를 넘었어요. 오늘 정리하세요.` });
        else if (r <= -5) out.push({ lv: 'warn', t: `손절 주의: ${h.name} ${pct(r)}. 손절가 ${won(tick(h.avg * 0.93))}에 가까워요.` });
        return;
      }
      cost += h.avg * h.qty; if (pr) value += pr.price * h.qty; else missing++;
    });
    const mon = thisMonth();
    const realized = loadLog().filter((x) => x.month === mon).reduce((a, x) => a + x.pnl, 0);
    const monthPnl = realized + shortUnreal; const limit = -SHORT_BUDGET * 0.15;
    if (monthPnl <= limit) out.push({ lv: 'bad', t: `단기매매 중단: 이번 달 단기 손익 ${signed(Math.round(monthPnl))}원으로 한도(${signed(Math.round(limit))}원)를 넘었어요. 다음 달 1일까지 단기매매를 쉬어요.` });
    else if (monthPnl <= limit * 0.7) out.push({ lv: 'warn', t: `단기매매 주의: 이번 달 단기 손익 ${signed(Math.round(monthPnl))}원. 한도 ${signed(Math.round(limit))}원에 가까워요.` });
    if (cost > 0 && !missing) {
      const dd = (value - cost) / cost * 100;
      if (dd <= -30) out.push({ lv: 'bad', t: `계좌 ${pct(dd)}: 비중 재검토 단계예요. 운용부가 종목별로 들고 갈지, ETF·현금을 늘릴지 다시 정해요. 한 번에 다 팔지는 않아요.` });
      else if (dd <= -20) out.push({ lv: 'bad', t: `계좌 ${pct(dd)}: 새 매수 중단이에요. 오늘의 신호가 '매수'여도 사지 않고 원인을 점검해요. −15% 위로 회복하면 다시 시작해요.` });
      else if (dd <= -10) out.push({ lv: 'warn', t: `계좌 ${pct(dd)}: 점검 알림이에요. 각 종목이 버핏 기준을 계속 통과하는지 확인해요.` });
    }
    return out;
  }
  function renderAlerts() {
    const a = computeAlerts();
    ['hold-alerts', 'sig-alerts'].forEach((id) => {
      const box = $(id); if (!box) return; box.replaceChildren(); box.hidden = !a.length;
      a.forEach((x) => box.append(el('p', 'alert ' + x.lv, x.t)));
    });
  }
  function renderShortLog() {
    const ul = $('short-log-list'); if (!ul) return; ul.replaceChildren();
    const mon = thisMonth(); const l = loadLog().filter((x) => x.month === mon);
    l.forEach((x) => ul.append(el('li', null, `${x.date} ${x.name} ${signed(x.pnl)}원`)));
    const sum = l.reduce((a, x) => a + x.pnl, 0);
    if (l.length) ul.append(el('li', 'muted', `이번 달 판 것 합계 ${signed(sum)}원`));
  }
  function setupShortLog() {
    const f = $('short-log-form'); if (!f) return;
    f.addEventListener('submit', (e) => {
      e.preventDefault(); const name = $('sl-name').value.trim(); const pnl = Math.round(Number($('sl-pnl').value));
      if (!name || !isFinite(pnl)) return;
      const l = loadLog(); l.push({ month: thisMonth(), date: new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10), name, pnl }); saveLog(l);
      f.reset(); renderShortLog(); renderAlerts();
    });
    renderShortLog();
  }

  // ---------- 오늘의 신호 ----------
  let signals = null;
  async function loadSignals() {
    if (signals) return signals;
    try { const res = await fetch('data/signals.json', { cache: 'no-store' }); if (res.ok) signals = await res.json(); } catch (e) { /* 없음 */ }
    return signals;
  }
  const ACT_CLS = { '매수': 'buy', '매수 대기': 'wait', '정기 매수': 'wait', '보유': 'hold', '익절 대기': 'wait', '익절': 'sell' };
  async function renderSignals(plan) {
    const s = await loadSignals(); const box = $('sig-list'); box.replaceChildren();
    if (!s) { box.append(el('p', 'muted', '아직 신호 데이터가 없어요.')); return; }
    $('sig-date').textContent = `${s.price_date} 종가 기준`;
    const m = s.market || {};
    $('sig-market').textContent = `시장: 코스피 ${fmt.format(m.close)} (${m.change_pct > 0 ? '+' : ''}${m.change_pct}%), 고점 대비 ${m.from_high_pct}%, ${m.trend}` + (m.fear ? ' · 공포 상태: 반등 신호가 나오기 전에는 사지 않아요' : '');
    renderAlerts();
    (s.items || []).forEach((it) => {
      const p = (plan || []).find((x) => x.code === it.code);
      const c = el('article', 'sig-card ' + (ACT_CLS[it.action] || ''));
      const h = el('div', 'hold-head');
      h.append(el('span', 'sig-act', it.action), el('span', 'stock-name', it.name), el('span', 'stock-code', it.code), el('span', 'tag', it.zone));
      c.append(h);
      c.append(el('p', null, it.why));
      const ch = it.chart || {};
      const g = el('dl', 'hold-grid');
      const add = (k, v) => { if (v != null) g.append(el('dt', null, k), el('dd', null, v)); };
      add('종가', isNum(ch.close) ? won(ch.close) : null);
      if (it.type === 'stock') {
        add('내재가치', won(it.intrinsic) + ` (지금 가격은 ${Math.round(it.ratio * 100)}%)`);
        add('매수 가격', `${won(it.levels.buy)} 이하 · 강한 매수 ${won(it.levels.strong_buy)} 이하`);
        add('익절 가격', `1차 ${won(it.levels.trim1)} · 2차 ${won(it.levels.trim2)}`);
      } else {
        add('52주 고점 대비', isNum(ch.from_high_pct) ? ch.from_high_pct.toFixed(1) + '%' : null);
      }
      add('5일선 · 200일선', isNum(ch.ma5) ? `${won(ch.ma5)} · ${isNum(ch.ma200) ? won(ch.ma200) : '–'} (${ch.trend})` : null);
      if (p) add('1회분', `${p.unit || 1}주 (계획 ${p.shares}주)`);
      c.append(g);
      if (it.iv_note || it.eps_basis) c.append(el('p', 'muted small', `내재가치 계산: ${it.iv_note || it.eps_basis + ' × PER 15'} (${it.as_of})`));
      box.append(c);
    });
  }

  // ---------- 카테고리 탭 ----------
  const OLD = { 'latest-news': 'home', market: 'home', events: 'market-news', compare: 'market-news', themes: 'market-news', news: 'market-news', picks: 'recommend', danta: 'danta-tab', watch: 'watch-tab', team: 'about', top: 'home' };
  function route() {
    const raw = location.hash.replace(/^#/, '');
    const pages = [...new Set([...document.querySelectorAll('.page')].map((p) => p.dataset.page))];
    let name = raw.split('&')[0];
    if (raw.startsWith('d=')) name = 'home';
    if (!pages.includes(name)) name = OLD[name] || 'home';
    document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.dataset.page === name));
    document.querySelectorAll('.nav a').forEach((a) => { const on = a.dataset.tab === name; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    const navA = document.querySelector(`.nav a[data-tab="${name}"]`); if (navA && navA.scrollIntoView) navA.scrollIntoView({ block: 'nearest', inline: 'center' });
    if (OLD[raw] && $(raw)) $(raw).scrollIntoView(); else window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  async function init() {
    let idx;
    try { idx = await (await fetch('data/index.json', { cache: 'no-store' })).json(); }
    catch (e) { $('hero-date').textContent = '브리핑 목록을 불러오지 못했어요.'; return; }
    const sel = $('date-select');
    const dates = [...idx.dates].sort().reverse();
    dates.forEach((d) => sel.append(new Option(d, d)));
    const m = location.hash.match(/d=(\d{4}-\d{2}-\d{2})/); const fromHash = m ? m[1] : null;
    const start = dates.includes(fromHash) ? fromHash : idx.latest;
    sel.value = start;
    sel.addEventListener('change', () => { load(sel.value); });
    load(start);
    loadLatestNews();
    loadReference();
    loadUS();
    loadScan();
    loadReport();
    loadSignals().then(() => { renderHoldings(); renderTemp(); });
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
  setupHoldings();
  setupShortLog();
  route();
  init();
})();
