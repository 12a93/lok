import { change, empty, esc, icon, link, readJson, sourceTag } from './ui.js';

const reviewDate = '2026-12-20';
const reading = [
  ['中国银河证券跨年策略 · 12 月 20 日', 'https://finance.sina.com.cn/stock/hkstock/ggscyd/2026-12-20/doc-inkeumtw3538673.shtml'],
  ['多家券商年度策略综述 · 12 月 17 日', 'https://finance.sina.com.cn/jjxw/2026-12-17/doc-inkemixp1616722.shtml']
];

let closeChart;
export function disposeStrategy() {
  closeChart?.();
  closeChart = undefined;
}

function chart(container, points) {
  const svg = container.querySelector('svg');
  const slider = container.querySelector('input');
  const lineLabel = container.querySelector('output');
  const series = [['portfolio', '哑铃策略', '#51e0c9'], ['benchmark', '沪深 300', '#8eacfb']];
  const values = points.flatMap(item => [item.portfolio, item.benchmark]);
  const bottom = Math.min(0, ...values);
  const top = Math.max(0, ...values);
  const step = (top - bottom || 4) / 4;
  const low = bottom === top ? -2 : bottom;
  let selected = points.length - 1;

  function draw() {
    const width = Math.round(svg.clientWidth);
    if (width < 100) return;
    const left = 55, right = width - 16, yTop = 15, yBottom = 179;
    svg.setAttribute('viewBox', '0 0 ' + width + ' 211');
    const x = index => left + index / (points.length - 1) * (right - left);
    const y = value => yBottom - (value - low) / (step * 4) * (yBottom - yTop);
    const selectedPoint = points[selected];
    svg.innerHTML = Array.from({ length: 5 }, (_, index) => {
      const value = low + index * step;
      return '<line x1="' + left + '" x2="' + right + '" y1="' + y(value) + '" y2="' + y(value) +
        '" stroke="#2c4259"/><text x="' + (left - 6) + '" y="' + (y(value) + 4) + '" text-anchor="end">' +
        value.toFixed(1) + '%</text>';
    }).join('') + series.map(([field, , color]) => {
      const coordinates = points.map((item, index) => x(index).toFixed(1) + ',' + y(item[field]).toFixed(1)).join(' ');
      return '<polyline points="' + coordinates + '" stroke="' + color +
        '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none"/>';
    }).join('') +
      '<line x1="' + x(selected) + '" x2="' + x(selected) + '" y1="' + yTop + '" y2="' + yBottom + '" stroke="#9bb1c8" stroke-dasharray="4 3"/>' +
      series.map(([field, , color]) => '<circle cx="' + x(selected) + '" cy="' + y(selectedPoint[field]) + '" r="4" fill="' + color + '"/>').join('') +
      '<text x="' + left + '" y="199">' + points[0].date + '</text><text x="' + right + '" y="199" text-anchor="end">' + points.at(-1).date + '</text>';
    slider.setAttribute('aria-valuetext', selectedPoint.date);
    lineLabel.innerHTML = '<time datetime="' + selectedPoint.date + '">' + selectedPoint.date + '</time>' +
      series.map(([field, title]) => '<span>' + title + ' ' + change(selectedPoint[field]) + '</span>').join('');
  }

  slider.addEventListener('input', () => {
    selected = Number(slider.value);
    draw();
  });
  svg.addEventListener('pointerdown', event => {
    const box = svg.getBoundingClientRect();
    const fraction = (event.clientX - box.left - 55) / (box.width - 71);
    selected = Math.min(points.length - 1, Math.max(0, Math.round(fraction * (points.length - 1))));
    slider.value = selected;
    draw();
  });
  const observer = new ResizeObserver(draw);
  observer.observe(svg);
  draw();
  return () => observer.disconnect();
}

function simulation(data) {
  const { result, sources } = data;
  const common = '<div class="sources">' + Object.values(sources).map(source => sourceTag({
    ...source, source: source.name + ' · ' + source.source
  })).join('') + '</div>';
  if (!result) return common + empty('暂无足够的共同交易日日线，无法计算模拟结果。');
  const { points, growthWeight, drawdown } = result;
  const first = points[0];
  const last = points.at(-1);
  const lagging = Object.values(sources).filter(source => source.latest && source.latest > last.date).map(source => source.name);
  const stats = [
    ['组合累计涨跌', change(last.portfolio)], ['沪深 300 同期涨跌', change(last.benchmark)],
    ['组合最大回撤', drawdown.toFixed(2) + '%']
  ];
  return common +
    '<p class="muted">模拟区间 ' + first.date + ' 至 ' + last.date + ' · ' + points.length + ' 个共同交易日</p>' +
    (lagging.length ? '<p class="muted">' + esc(lagging.join('、')) + '已有更晚日线，图表截止到最后一个共同交易日。</p>' : '') +
    '<dl class="stat-grid">' + stats.map(([name, value]) => '<div><dt>' + name + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>' +
    '<div class="strategy-chart"><div class="strategy-legend"><span>哑铃策略</span><span>沪深 300</span></div>' +
    '<svg role="img" aria-label="哑铃策略与沪深 300 的累计涨跌对比图"></svg><output for="strategy-date"></output>' +
    '<label for="strategy-date" class="muted">查看交易日</label><input id="strategy-date" type="range" min="0" max="' +
    (points.length - 1) + '" value="' + (points.length - 1) + '"></div>' +
    '<div class="table-wrap"><table><thead><tr><th scope="col">组合成分</th><th scope="col">目标权重</th>' +
    '<th scope="col">期末权重</th><th scope="col">同期涨跌</th></tr></thead><tbody>' +
    [['growth', growthWeight], ['dividend', 100 - growthWeight]].map(([field, weight]) => '<tr><td>' +
    link(sources[field].indexUrl, sources[field].name) + '</td><td>50%</td><td>' + weight.toFixed(1) + '%</td><td>' +
    change(last[field]) + '</td></tr>').join('') + '</tbody></table></div>';
}

export function strategyView(element) {
  element.innerHTML = '<section class="panel section-card"><div class="panel-title"><span class="icon-box">' + icon('trend') +
    '</span><h2>科技成长＋高股息哑铃策略</h2></div><p>用科创 50 观察科技成长，用中证红利观察高股息，两端各配 50%，以沪深 300 为对照。</p>' +
    '<p class="muted">近期报道参考 · 检索于 ' + reviewDate + '</p><div class="sources">' +
    reading.map(([title, url]) => '<span class="source-tag">' + link(url, title) + '</span>').join('') + '</div></section>' +
    '<section class="panel section-card"><h2>历史模拟</h2><div class="strategy-data" aria-live="polite">' + empty('正在查询指数日线…') +
    '</div><p class="muted">按最近最多 120 个共同交易日的收盘价计算，每月首个共同交易日收盘后恢复 50/50。采用价格指数口径，未计分红、交易成本和滑点。</p></section>';
  const target = element.querySelector('.strategy-data');
  readJson('/api/strategy/barbell').then(data => {
    if (!element.isConnected) return;
    target.innerHTML = simulation(data);
    if (data.result) closeChart = chart(target.querySelector('.strategy-chart'), data.result.points);
  }).catch(() => {
    if (element.isConnected) target.innerHTML = empty('暂无策略数据，请稍后重新打开。');
  });
}

