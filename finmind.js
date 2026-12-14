// FinMind 真實資料外掛：覆蓋原本的模擬資料
(() => {
  const TOKEN = ''; // 選填：FinMind 登入後取得的 token
  const draw = renderApp;
  const $ = id => document.getElementById(id);
  const cards = document.querySelectorAll('.card');
  const show = v => cards.forEach(c => c.style.visibility = v ? '' : 'hidden');
  let seq = 0;

  const ymd = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const ago = n => ymd(new Date(Date.now() - n * 86400000));

  async function get(dataset, id, start) {
    const q = new URLSearchParams({ dataset, data_id: id });
    if (start) q.set('start_date', start);
    const res = await fetch('https://api.finmindtrade.com/api/v4/data?' + q,
      TOKEN ? { headers: { Authorization: 'Bearer ' + TOKEN } } : {});
    const json = await res.json();
    if (!res.ok) throw new Error(json.msg || res.status);
    return json.data || [];
  }

  async function news(id) {
    for (let i = 0; i < 4; i++) { // 新聞一次只能查一天
      const list = await get('TaiwanStockNews', id, ago(i));
      if (list.length) return list.sort((a, b) => b.date.localeCompare(a.date))[0];
    }
  }

  renderApp = async function (id) {
    const mine = ++seq;
    show(false);
    document.title = '載入中…';
    try {
      const prices = await get('TaiwanStockPrice', id, ago(260));
      const rows = prices.filter(p => p.open > 0 && p.close > 0).map(p => ({
        date: p.date.slice(5).replace('-', '/'), fullDate: p.date.replace(/-/g, '/'),
        open: p.open, high: p.max, low: p.min, close: p.close
      }));
      if (rows.length < 61) throw new Error('查無此代號，或交易資料不足');

      // 次要資料失敗時不影響股價圖表
      const [info, divs, item] = await Promise.all([
        get('TaiwanStockInfo', id).catch(() => []),
        get('TaiwanStockDividend', id, ago(800)).catch(() => null),
        news(id).catch(() => null)
      ]);
      if (mine !== seq) return;

      generateMockSeries = () => rows;
      draw(id);

      $('stockTitle').textContent = `${id} ${info[0]?.stock_name || ''}`;

      const today = ago(0);
      const ex = (divs || [])
        .map(d => ({ date: d.CashExDividendTradingDate,
          cash: +(d.CashEarningsDistribution + d.CashStatutorySurplus).toFixed(4) }))
        .filter(d => d.date && d.cash > 0)
        .sort((a, b) => a.date.localeCompare(b.date));
      const next = ex.find(d => d.date >= today);
      const last = ex.filter(d => d.date < today).pop();
      $('nextDiv').textContent = divs === null ? '📅 除息資料讀取失敗'
        : next ? `📅 下次除息 ${next.date}，現金股利 ${next.cash} 元` : '📅 尚無下次除息公告';
      $('prevDiv').textContent = last ? `前次除息 ${last.date}，現金股利 ${last.cash} 元` : '';

      $('newsHeadline').textContent = item ? `📰 ${item.title}` : '📰 查無近期新聞';
      $('newsHeadline').nextElementSibling.textContent = item ? item.date.slice(5, 16) : '';
      if (item && /^https?:\/\//.test(item.link)) {
        const a = document.createElement('a');
        a.href = item.link;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = $('newsHeadline').textContent + ' ↗';
        a.style.color = '#1e88e5';
        $('newsHeadline').replaceChildren(a);
      }

      const badge = document.querySelector('.badge-gold');
      if (next) badge.textContent = '除息 ' + next.date.slice(5).replace('-', '/');
      else badge.remove();
      const first = $('badgeContainer').firstElementChild;
      first.textContent = first.classList.contains('badge-up') ? '收盤上漲/平盤' : '收盤下跌';

      document.title = `${id} 看盤APP`;
      show(true);
    } catch (e) {
      if (mine !== seq) return;
      document.title = '看盤APP';
      alert('讀取失敗：' + e.message);
    }
  };

  const tabs = document.querySelectorAll('.quick-tab');
  tabs[0].textContent = '2330 台積電';
  tabs[1].textContent = '2409 友達';
  renderApp($('stockInput').value);
})();
