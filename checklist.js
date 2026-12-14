// 進場檢查表外掛：需放在 finmind.js 之後
(() => {
  const prevRender = renderApp;
  const card = document.createElement('div');
  card.className = 'card';
  document.querySelector('.app-container').appendChild(card);
  let seq = 0;

  async function check(id) {
    const mine = ++seq;
    card.textContent = '進場檢查計算中…';
    try {
      const start = new Date(Date.now() - 260 * 86400000).toISOString().slice(0, 10);
      const res = await fetch('https://api.finmindtrade.com/api/v4/data?' +
        new URLSearchParams({ dataset: 'TaiwanStockPrice', data_id: id, start_date: start }));
      const json = await res.json();
      if (!res.ok) throw new Error(json.msg || res.status);
      const rows = (json.data || []).filter(p => p.open > 0 && p.close > 0).map(p => ({
        date: p.date, open: p.open, high: p.max, low: p.min, close: p.close, vol: p.Trading_Volume
      }));
      if (rows.length < 61) throw new Error('查無此代號，或資料不足');
      if (mine !== seq) return;

      const data = calcIndicators(rows);
      const c = data.at(-1);
      const ago5 = data.at(-6);
      const avgVol = data.slice(-21, -1).reduce((s, d) => s + d.vol, 0) / 20;
      const stop = Math.min(...data.slice(-10).map(d => d.low));
      const resist = Math.max(...data.slice(-60, -1).map(d => d.high));
      const bias = c.close / c.ma20 - 1;
      const rr = c.close > stop && resist > c.close ? (resist - c.close) / (c.close - stop) : null;

      const items = [
        ['趨勢', c.close > c.ma20 && c.ma20 > ago5.ma20, `收盤 ${c.close}／MA20 ${c.ma20}（5天前 ${ago5.ma20}）`],
        ['動能', c.dif > c.macd && c.k > c.d, `DIF ${c.dif}／訊號 ${c.macd}，K ${c.k}／D ${c.d}`],
        ['不追高', c.k < 80 && bias <= 0.08, `K ${c.k}，乖離 ${(bias * 100).toFixed(1)}%`],
        ['量能', c.vol > avgVol, `量比 ${(c.vol / avgVol).toFixed(2)}`],
        ['風險報酬', rr === null ? null : rr >= 2,
          rr === null ? '創新高或收在停損價，無法評估' : `${rr.toFixed(2)} 倍（壓力 ${resist}）`]
      ];
      const passed = items.filter(i => i[1] === true).length;
      const verdict = !items[0][1] ? '先觀望（趨勢未過）'
        : items[4][1] !== true ? '風險報酬未過，暫緩'
        : passed === 5 ? '五項符合，再看基本面' : '部分符合，查看未過項目';

      card.innerHTML = `<div class="section-title">進場檢查：符合 ${passed}／5</div>
        <div class="section-sub">${id}・資料日 ${c.date}</div>
        <div style="font-weight:700;margin-bottom:8px">${verdict}</div>` +
        items.map(([name, ok, note]) =>
          `<div style="font-size:13px;line-height:1.8">${ok === null ? '➖' : ok ? '✅' : '❌'} <b>${name}</b>　${note}</div>`
        ).join('') +
        `<div class="disclaimer">參考停損價 ${stop}（近10日低點）。門檻未經回測，不是買賣建議。</div>`;
    } catch (e) {
      if (mine === seq) card.textContent = '進場檢查失敗：' + e.message;
    }
  }

  renderApp = id => { check(id); return prevRender(id); };
  check(document.getElementById('stockInput').value.trim());
})();
