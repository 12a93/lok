import { change, dateLabel, empty, esc, icon, link, readJson, sourceTag } from './ui.js';

const decimal = (value, places = 2) => Number.isFinite(value) ? value.toFixed(places) : '—';
const asBillion = value => value == null ? '暂无数据' : (value / 100_000_000).toFixed(2);
const card = (title, body) => '<section class="panel section-card"><h2>' + esc(title) + '</h2>' + body + '</section>';

function drawCandles(chart, tooltip, candles) {
  const pen = chart.getContext('2d');
  let active = -1;
  let dimensions;
  const last = candles.at(-1);
  function description(candle) {
    return candle.date + ' · 开 ' + decimal(candle.open) + ' · 收 ' + decimal(candle.close) +
      ' · 高 ' + decimal(candle.high) + ' · 低 ' + decimal(candle.low);
  }
  tooltip.textContent = description(last);
  function draw() {
    const width = chart.clientWidth;
    const height = chart.clientHeight;
    if (!width || !height) return;
    const ratio = window.devicePixelRatio || 1;
    chart.width = width * ratio;
    chart.height = height * ratio;
    pen.scale(ratio, ratio);
    const left = 57, right = width - 7, top = 14, bottom = height - 33;
    const step = (right - left) / candles.length;
    dimensions = { left, step };
    const max = Math.max(...candles.map(candle => candle.high));
    const min = Math.min(...candles.map(candle => candle.low));
    const padding = (max - min) * 0.06 || max * 0.01;
    const upper = max + padding, lower = min - padding;
    const y = value => bottom - (value - lower) / (upper - lower) * (bottom - top);
    pen.font = '11px Consolas, monospace';
    for (let line = 0; line <= 4; line++) {
      const value = lower + (upper - lower) * line / 4;
      pen.fillStyle = '#9eb2c8';
      pen.textAlign = 'right';
      pen.fillText(decimal(value), left - 6, y(value) + 3);
      pen.beginPath();
      pen.strokeStyle = '#294057';
      pen.moveTo(left, y(value));
      pen.lineTo(right, y(value));
      pen.stroke();
    }
    candles.forEach((candle, index) => {
      const x = left + (index + 0.5) * step;
      const size = Math.max(1, Math.min(step * 0.65, 8));
      pen.fillStyle = pen.strokeStyle = candle.close >= candle.open ? '#ff8393' : '#5ee2b1';
      pen.beginPath();
      pen.moveTo(x, y(candle.high));
      pen.lineTo(x, y(candle.low));
      pen.stroke();
      pen.fillRect(x - size / 2, Math.min(y(candle.open), y(candle.close)), size, Math.max(1, Math.abs(y(candle.open) - y(candle.close))));
      if (index === 0 || index === candles.length - 1 || (width > 530 && index % 20 === 0 && index < candles.length - 9)) {
        pen.fillStyle = '#9eb2c8';
        pen.textAlign = index === 0 ? 'left' : index === candles.length - 1 ? 'right' : 'center';
        pen.fillText(candle.date.slice(5), x, bottom + 19);
      }
    });
    if (active >= 0) {
      const x = left + (active + 0.5) * step;
      pen.strokeStyle = '#c5d7e8';
      pen.setLineDash([3, 4]);
      pen.beginPath();
      pen.moveTo(x, top);
      pen.lineTo(x, bottom);
      pen.stroke();
      pen.setLineDash([]);
    }
  }
  function choose(index) {
    if (index < 0 || index >= candles.length) return;
    active = index;
    tooltip.textContent = description(candles[index]);
    draw();
  }
  chart.addEventListener('pointermove', event => {
    if (dimensions) choose(Math.floor((event.clientX - chart.getBoundingClientRect().left - dimensions.left) / dimensions.step));
  });
  chart.addEventListener('pointerleave', () => {
    active = -1;
    tooltip.textContent = description(last);
    draw();
  });
  chart.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? -1 : 1;
    choose(Math.min(candles.length - 1, Math.max(0, (active < 0 ? candles.length - 1 : active) + delta)));
  });
  const observer = new ResizeObserver(draw);
  observer.observe(chart);
  return () => observer.disconnect();
}

let stopChart;
export function disposeStock() {
  stopChart?.();
  stopChart = null;
}

function renderStock(container, data) {
  const quote = data.quote.items[0];
  const history = data.history.items[0];
  const financials = data.financials.items;
  const stats = quote ? [['今开', quote.open], ['前收', quote.previous], ['最高', quote.high], ['最低', quote.low],
    ['市盈率', quote.pe], ['换手率', quote.turnover, '%']] : [];
  const moves = history?.indicators ?? {};
  const signal = [['MA5', moves.ma5], ['MA10', moves.ma10], ['MA20', moves.ma20], ['RSI14', moves.rsi14], ['近五交易日涨跌', moves.change, '%']];
  const statList = items => '<dl class="stat-grid">' + items.map(([name, value, unit]) =>
    '<div><dt>' + name + '</dt><dd>' + decimal(value) + (Number.isFinite(value) ? unit ?? '' : '') + '</dd></div>').join('') + '</dl>';
  const topicLink = '<a class="button primary" href="#ai?topic=stock&symbol=' + esc(data.symbol) + '">' + icon('spark') + '分析这只股票</a>';
  const heading = '<div class="quote-head"><div><div class="eyebrow">' + esc(data.symbol.toUpperCase()) + '</div><div class="quote-name">' +
    esc(quote?.name ?? '证券行情') + '</div>' + (quote ? '<div class="quote">' + decimal(quote.price) + ' ' + change(quote.percent) +
      '</div><p class="muted">行情时间 ' + dateLabel(quote.time) + '（北京时间）</p>' : '<p class="muted">暂无行情数据</p>') +
    '</div>' + ((quote || history || financials.length) ? topicLink : '') + '</div>';
  const chartTitle = history ? (history.adjusted ? '前复权' : '未复权') + ' · 截至 ' + history.rows.at(-1).date : '';
  const rows = financials.map(item => '<tr><td>' + item.time + '</td><td>' + esc(item.announced ?? '—') + '</td><td>' + asBillion(item.revenue) +
    '</td><td>' + asBillion(item.profit) + '</td><td>' + decimal(item.eps) + '</td><td>' + decimal(item.roe) + '</td></tr>').join('');
  container.innerHTML = '<section class="panel section-card">' + heading + '<div class="sources">' + sourceTag(data.quote) +
    '</div>' + (stats.length ? statList(stats) : '') + '</section>' +
    card('日 K 线与技术指标', '<div class="sources">' + sourceTag(data.history) + (chartTitle ? '<span class="source-tag">' + chartTitle + '</span>' : '') + '</div>' +
      (history ? '<canvas class="chart" tabindex="0" role="img" aria-label="日 K 线。可用左右方向键查看每根 K 线。"></canvas><p class="chart-note"></p>' + statList(signal) :
        empty('暂无历史日线数据'))) +
    card('近期财务披露', '<div class="sources">' + sourceTag(data.financials) + '</div>' +
      (rows ? '<div class="table-wrap"><table><thead><tr><th scope="col">报告期</th><th scope="col">公告日</th><th scope="col">营收（亿元）</th>' +
        '<th scope="col">归母净利润（亿元）</th><th scope="col">每股收益（元）</th><th scope="col">加权 ROE（%）</th></tr></thead><tbody>' + rows +
        '</tbody></table></div><p class="muted">财务数据采用对应报告期的累计值。</p>' : empty('暂无该证券的财务数据'))) +
    '<p class="muted">行情、财务和分析仅供研究参考。</p>';
  disposeStock();
  if (history) stopChart = drawCandles(container.querySelector('canvas'), container.querySelector('.chart-note'), history.rows);
}

export function stockView(element, params) {
  const selected = params.get('symbol') ?? '600519';
  element.innerHTML = '<form class="panel section-card search-form" role="search"><label for="stock-symbol">股票代码</label>' +
    '<input id="stock-symbol" name="symbol" maxlength="8" placeholder="例如 600519" value="' + esc(selected) +
    '" required><button class="button primary" type="submit">查询行情</button></form><div class="stock-data" aria-live="polite"></div>';
  const form = element.querySelector('form');
  const target = element.querySelector('.stock-data');
  let serial = 0;
  async function run() {
    const id = ++serial;
    const symbol = form.elements.symbol.value.trim();
    disposeStock();
    target.innerHTML = '<div class="panel">' + empty('正在查询行情与财报…') + '</div>';
    try {
      const result = await readJson('/api/stock?symbol=' + encodeURIComponent(symbol));
      if (id === serial && element.isConnected) renderStock(target, result);
    } catch (error) {
      if (id === serial && element.isConnected) target.innerHTML = '<div class="panel">' + empty(error.message) + '</div>';
    }
  }
  form.addEventListener('submit', event => { event.preventDefault(); run(); });
  run();
}

export function aiView(element, params) {
  const topics = { news: '新闻', disasters: '灾害', economy: '经济', stock: 'A 股' };
  const topic = Object.hasOwn(topics, params.get('topic')) ? params.get('topic') : 'news';
  element.innerHTML = '<div class="analysis-grid"><form class="panel section-card"><h2>向 AI 提问</h2>' +
    '<p class="muted" role="status" id="ai-state">正在检查模型配置…</p><label for="ai-topic">分析主题</label>' +
    '<select name="topic" id="ai-topic">' + Object.entries(topics).map(([key, label]) =>
      '<option value="' + key + '"' + (key === topic ? ' selected' : '') + '>' + label + '</option>').join('') +
    '</select><div><label for="ai-symbol">股票代码</label><input id="ai-symbol" name="symbol" maxlength="8" placeholder="例如 600519" value="' +
    esc(params.get('symbol') ?? '') + '"></div><div id="ai-question-group"><label for="ai-question">你的问题</label><textarea id="ai-question" name="question" rows="5" maxlength="800" ' +
    'placeholder="例如：最近的灾害预警集中在哪些地区？请给出来源。"></textarea></div><button class="button primary" type="submit" disabled>' +
    icon('spark') + '开始分析</button></form><section class="panel section-card"><h2>分析与引用</h2>' +
    '<div class="ai-result" aria-live="polite">' + empty('提交问题后，在这里查看结果。') + '</div></section></div>';
  const form = element.querySelector('form');
  const button = form.querySelector('button');
  const status = form.querySelector('#ai-state');
  const answer = element.querySelector('.ai-result');
  const questionGroup = form.querySelector('#ai-question-group');
  let config = null;
  let configFailed = false;
  let submitting = false;
  const updateTopic = () => {
    const stock = form.elements.topic.value === 'stock';
    const local = stock && config?.localStock && !config.ai;
    form.elements.symbol.parentElement.hidden = !stock;
    form.elements.symbol.required = stock;
    questionGroup.hidden = Boolean(local);
    form.elements.question.disabled = Boolean(local);
    form.elements.question.required = !stock;
    questionGroup.querySelector('label').textContent = stock ? '你的问题（可留空）' : '你的问题';
    form.elements.question.placeholder = stock ? '例如：这只股票的财务和技术面有哪些变化？' : '输入要分析的问题';
    status.textContent = config?.ai ? '当前模型 ' + config.model :
      local ? '本地股票分析 · 根据行情、日线和财报生成概览。' :
      config ? '此主题需要配置模型。请在项目的 .env 中设置 AI_API_KEY 后重启。' :
      configFailed ? '无法读取分析配置，请刷新页面。' : '正在检查分析配置…';
    button.disabled = submitting || !(config?.ai || local);
  };
  form.elements.topic.addEventListener('change', updateTopic);
  updateTopic();
  readJson('/api/config').then(value => {
    config = value;
    updateTopic();
  }).catch(() => {
    configFailed = true;
    updateTopic();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submitting = true;
    updateTopic();
    answer.innerHTML = empty('正在分析已取得的资料…');
    try {
      const result = await readJson('/api/analyze', { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      const investment = Array.isArray(result.investment) ? '<section class="investment-notes"><h3>投资参考</h3>' +
        (result.investment.length ? '<ul>' + result.investment.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul>' :
          '<p>现有数据不足以给出具体的投资观察要点。</p>') +
        '<p class="muted">以上为基于可用数据的观察要点，供研究参考。</p></section>' : '';
      answer.innerHTML = '<p class="analysis-text">' + esc(result.text) + '</p>' + investment + '<h3>引用来源</h3><ol>' +
        result.references.map(item => '<li>' + link(item.url, item.title) + ' <small class="muted">' + esc(item.source) + ' · ' +
          esc(dateLabel(item.time) === '时间暂无' ? item.time ?? '时间暂无' : dateLabel(item.time)) + '</small></li>').join('') +
        '</ol><p class="muted">' + esc(result.mode === 'local' ? '本地股票分析' : result.model) + ' · 生成于 ' + dateLabel(result.generatedAt) + '</p>';
    } catch (error) {
      answer.innerHTML = empty(error.message);
    } finally {
      submitting = false;
      updateTopic();
    }
  });
}
