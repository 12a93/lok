import { dateLabel, empty, esc, icon, link, readJson, sourceTag, types } from './ui.js';
import { stockView, aiView } from './research.js';
import { strategyView } from './strategy.js';

export const pages = {
  news: ['国内新闻中心', '查看国内要闻、政策发布、科技进展和社会事件。'],
  disasters: ['灾害监测', '查看近期地震、台风路径与气象预警。预警效力以原发布机构通报为准。'],
  traffic: ['交通观察', '查找机场、铁路站点和主要高铁枢纽，查看交通要闻及公路气象。'],
  economy: ['经济观察', '比较各地生产总值、增长、工业增加值与居民消费支出。'],
  stocks: ['A 股分析', '查询个股行情、财报与技术指标，查看热门策略的历史表现。'],
  ai: ['AI 智能分析', '结合本站取得的新闻、灾害、经济和 A 股资料，生成带来源的分析。']
};
const disasterChannels = [
  ['earthquake', '地震'], ['typhoon', '台风预警'], ['tracks', '台风路径'], ['rain', '暴雨'],
  ['flood', '洪水'], ['heat', '高温'], ['weather', '其他预警']
];
const newsFilters = [['all', '全部'], ['domestic', '国内要闻'], ['policy', '政策'], ['technology', '科技'], ['society', '社会']];
const numberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
const placeNames = new Map();

const panel = (title, body) => '<section class="panel section-card"><h2>' + esc(title) + '</h2>' + body + '</section>';
const grid = (columns, rows) => '<div class="table-wrap"><table><thead><tr>' + columns.map(label => '<th scope="col">' + esc(label) + '</th>').join('') +
  '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(value => '<td>' + value + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
const pills = (items, selected) => '<div class="page-tools">' + items.map(([key, label]) => '<button class="button" type="button" data-filter="' + key +
  '" aria-pressed="' + (selected === key) + '">' + esc(label) + '</button>').join('') + '</div>';
const progress = () => empty('正在查询来源记录…');
const unique = items => [...new Map(items.map(item => [item.id, item])).values()];
const newest = (a, b) => (b.time ?? '').localeCompare(a.time ?? '');

async function fetchFeed(channel) {
  try {
    return await readJson('/api/feed/' + channel);
  } catch {
    return { items: [], status: 'unavailable', source: disasterChannels.find(item => item[0] === channel)?.[1] ??
      ({ news: '中国新闻网', policy: '中国政府网', technology: '中国日报网', economy: '国家统计局', traffic: '交通运输部', road: '中央气象台' })[channel] };
  }
}

function records(entries, fallback = '暂无数据') {
  return entries.length ? '<div class="record-list">' + entries.map(item =>
    '<article class="panel record ' + item.kind + '"><div class="event-meta"><strong>' + esc(item.category === 'policy' ? '政策' :
      item.category === 'technology' ? '科技' : item.typhoonId ? '台风路径' : types[item.kind] ?? '') + '</strong><time>' + dateLabel(item.time) +
    '</time><span>' + esc(item.source) + (item.cached ? ' · 历史缓存' : '') + '</span></div><h2>' + link(item.url, item.title) + '</h2>' +
    (item.description ? '<p>' + esc(item.description) + '</p>' : '') + (item.location ? '<p>' + esc(item.location) + '</p>' : '') +
    (item.coordinates || item.typhoonId ? '<button class="text-link" data-map-record="' + esc(item.id) + '" type="button">' +
    icon('target') + (item.typhoonId ? ' 在地图上查看路径' : ' 在地图上查看位置') + '</button><p class="muted record-status" role="status" hidden></p>' : '') + '</article>'
  ).join('') + '</div>' : '<div class="panel">' + empty(fallback) + '</div>';
}

function bindRecords(element, getEntries, context) {
  element.addEventListener('click', async event => {
    const button = event.target.closest('[data-map-record]');
    if (!button) return;
    const entry = getEntries().find(item => item.id === button.dataset.mapRecord);
    if (!entry) return;
    if (!entry.typhoonId) return context.showOnMap(entry);
    button.disabled = true;
    const status = button.parentElement.querySelector('.record-status');
    status.hidden = false;
    status.textContent = '正在查询路径…';
    try {
      const result = await readJson('/api/typhoon/' + entry.typhoonId);
      if (!result.items.length) throw new Error('暂无路径坐标');
      status.hidden = true;
      if (element.isConnected) context.showTrack(entry, result);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

function feedView(element, page, context) {
  const disaster = page === 'disasters';
  const channels = disaster ? disasterChannels.map(([name]) => name) : ['news', 'policy', 'technology'];
  const choices = disaster ? [['all', '全部'], ...disasterChannels] : newsFilters;
  let received = null;
  let selected = 'all';
  let entries = [];
  function render() {
    const active = disaster && selected !== 'all' ? [selected] : channels;
    entries = unique(active.flatMap(channel => (received?.[channel]?.items ?? []).map(item =>
      ({ ...item, cached: received[channel].status === 'stale' })))).sort(newest);
    if (!disaster && selected !== 'all') entries = entries.filter(item => item.category === selected);
    const tags = (disaster ? disasterChannels : [['news', '中国新闻网'], ['policy', '中国政府网'], ['technology', '中国日报网']]).map(([key, title]) => {
      const source = received?.[key];
      return sourceTag(disaster && source ? { ...source, source: title + ' · ' + source.source } : source, title + '查询中');
    }).join('');
    element.innerHTML = '<div class="sources" aria-label="数据来源及更新时间">' + tags + '</div>' + pills(choices, selected) +
      (received ? records(entries, active.every(key => received[key].status === 'ok') ? '该类别暂无来源记录' : '暂无数据，请查看来源状态') :
        '<div class="panel">' + progress() + '</div>');
  }
  bindRecords(element, () => entries, context);
  element.addEventListener('click', event => {
    const filter = event.target.closest('[data-filter]');
    if (!filter) return;
    selected = filter.dataset.filter;
    render();
    element.querySelector('[data-filter="' + selected + '"]').focus();
  });
  render();
  Promise.all(channels.map(async key => [key, await fetchFeed(key)])).then(group => {
    if (!element.isConnected) return;
    received = Object.fromEntries(group);
    render();
  });
}

function trafficView(element, context) {
  element.innerHTML = '<section class="panel section-card"><h2>交通枢纽查询</h2><form class="search-form" role="search">' +
    '<select name="kind" aria-label="交通类型"><option value="air">机场</option><option value="rail">铁路站点</option><option value="highspeed">主要高铁枢纽</option></select>' +
    '<select name="province" aria-label="省份"><option value="">全国范围</option></select>' +
    '<input name="q" maxlength="70" aria-label="站名、城市或代码" placeholder="站名、城市或代码"><button class="button primary" type="submit">查询</button>' +
    '</form><div class="transport-results">' + progress() + '</div></section><div class="traffic-news">' + progress() + '</div>';
  const form = element.querySelector('form');
  const results = element.querySelector('.transport-results');
  const updates = element.querySelector('.traffic-news');
  let sequence = 0;
  let airports = [];
  readJson('/api/provinces').then(data => {
    for (const item of data.items) {
      placeNames.set(item.code, item.name);
      form.elements.province.add(new Option(item.name, item.code));
    }
  }).catch(() => {});
  async function query() {
    const token = ++sequence;
    const params = new URLSearchParams(new FormData(form));
    const kind = params.get('kind');
    const air = kind === 'air';
    results.innerHTML = progress();
    try {
      const data = await readJson('/api/transport?' + params);
      if (!element.isConnected || token !== sequence) return;
      airports = air ? data.items : [];
      const rows = data.items.map((item, index) => [link(item.url, item.name), esc(item.code),
        esc(placeNames.get(item.province) ?? item.city ?? '—'),
        air ? esc(item.icao ?? '—') : esc(item.city ?? '—'),
        ...(air ? [dateLabel(item.time), '<button type="button" class="button" data-airport="' + index + '">查看地图</button>'] : [])]);
      results.innerHTML = '<div class="sources">' + sourceTag(data) + '</div>' +
        '<p class="muted">' + (data.total > 50 ? '找到 ' + data.total + ' 项，显示前 50 项。' : '找到 ' + data.total + ' 项。') +
        (kind === 'highspeed' ? ' 本页列出 12306 目录中的部分主要高铁枢纽。' : '') + '</p>' +
        (rows.length ? grid(air ? ['机场', 'IATA', '地区', 'ICAO', '目录更新时间', '位置'] : ['车站', '电报码', '地区', '城市'], rows) :
          empty(data.status === 'ok' ? '暂无匹配站点' : '暂无数据，请查看来源状态'));
    } catch (error) {
      if (token === sequence) results.innerHTML = empty(error.message);
    }
  }
  results.onclick = event => {
    const control = event.target.closest('[data-airport]');
    if (!control) return;
    const airport = airports[Number(control.dataset.airport)];
    if (airport) context.showOnMap({ id: 'airport-' + airport.code, kind: 'traffic', title: airport.name, time: airport.time,
      source: 'OurAirports 机场公开目录', url: airport.url, precision: '机场目录坐标', coordinates: [airport.longitude, airport.latitude] });
  };
  form.addEventListener('submit', event => { event.preventDefault(); query(); });
  form.elements.kind.addEventListener('change', query);
  form.elements.province.addEventListener('change', query);
  query();
  Promise.all([fetchFeed('traffic'), fetchFeed('road')]).then(data => {
    if (!element.isConnected) return;
    const news = data.flatMap(feed => feed.items.map(item => ({ ...item, cached: feed.status === 'stale' }))).sort(newest);
    updates.innerHTML = panel('交通要闻与公路气象', '<div class="sources">' + data.map(feed => sourceTag(feed)).join('') + '</div>') + records(news);
    bindRecords(updates, () => news, context);
  });
}

function economyView(element) {
  element.innerHTML = '<section class="panel section-card"><h2>省级经济数据</h2><div class="province-economy">' +
    progress() + '</div></section><div class="stats-news">' + progress() + '</div>';
  const provinceElement = element.querySelector('.province-economy');
  const newsElement = element.querySelector('.stats-news');
  readJson('/api/provinces').then(data => {
    if (!element.isConnected) return;
    const sortOptions = [['gdp', '地区生产总值'], ['growth', '经济增速'], ['industry', '工业增加值'], ['consumption', '人均消费支出']];
    provinceElement.innerHTML = '<div class="sources"><span class="source-tag">统计期 ' + data.year + ' 年 · ' +
      link(data.url, '国家统计局《中国统计年鉴 2025》') + '</span><span class="source-tag">' + link(data.gdpTable, 'GDP 与工业原表') +
      '</span><span class="source-tag">' + link(data.consumptionTable, '消费原表') + '</span></div><div class="page-tools"><select aria-label="排序指标">' +
      sortOptions.map(([key, title]) => '<option value="' + key + '">按' + title + '排序</option>').join('') +
      '</select><input aria-label="筛选地区" placeholder="筛选地区"></div><div class="data-table"></div>';
    const sort = provinceElement.querySelector('select');
    const search = provinceElement.querySelector('input');
    const output = provinceElement.querySelector('.data-table');
    const fmt = value => value == null ? '暂无数据' : numberFormat.format(value);
    function render() {
      const rows = data.items.filter(item => item.name.includes(search.value.trim())).sort((a, b) =>
        (b[sort.value] ?? -Infinity) - (a[sort.value] ?? -Infinity)).map(item =>
        [esc(item.name), fmt(item.gdp), item.growth == null ? '暂无数据' : item.growth.toFixed(1) + '%', fmt(item.industry), fmt(item.consumption)]);
      output.innerHTML = rows.length ? grid(['地区', 'GDP（亿元）', '实际增长', '工业增加值（亿元）', '居民人均消费（元）'], rows) : empty('暂无匹配地区');
    }
    sort.addEventListener('change', render);
    search.addEventListener('input', render);
    render();
  }).catch(() => { provinceElement.innerHTML = empty(); });
  fetchFeed('economy').then(data => {
    if (!element.isConnected) return;
    newsElement.innerHTML = panel('国家统计局最新发布', '<div class="sources">' + sourceTag(data) + '</div>') +
      records(data.items.map(item => ({ ...item, cached: data.status === 'stale' })));
  });
}

export function renderPage(element, page, params, context) {
  const [title, description] = pages[page];
  element.innerHTML = '<div class="intro detail-intro"><div><a class="text-link" href="#home">' + icon('back') +
    '返回总览</a><h1>' + esc(title) + '</h1><p>' + esc(description) + '</p></div></div><div class="detail-content"></div>';
  const content = element.querySelector('.detail-content');
  if (page === 'stocks') {
    const strategy = params.get('view') === 'strategy';
    content.innerHTML = '<nav class="page-tools stock-tabs" aria-label="A 股分析导航">' +
      [['个股分析', '#stocks', !strategy], ['热门策略', '#stocks?view=strategy', strategy]].map(([label, href, active]) =>
        '<a class="button" href="' + href + '"' + (active ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + '</nav><div></div>';
    if (strategy) strategyView(content.lastElementChild);
    else stockView(content.lastElementChild, params);
  }
  else if (page === 'ai') aiView(content, params);
  else if (page === 'traffic') trafficView(content, context);
  else if (page === 'economy') economyView(content);
  else feedView(content, page, context);
}
