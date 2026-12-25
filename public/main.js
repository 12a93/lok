import { disposeStock } from './research.js';
import { disposeStrategy } from './strategy.js';
import { byId as $, change, dateLabel, empty, esc, icon, link, mapTypes, readJson, types } from './ui.js';
import { setupMap } from './map.js';
import { renderPage, pages } from './pages.js';

const state = {
  tab: 'all', layers: new Set(mapTypes.filter(type => type !== 'weather')), feeds: null, region: null
};
const indices = [['sh000001','上证指数'], ['sz399001','深证成指'], ['sz399006','创业板指']];
const topics = [
  ['news', 'news', '新闻中心', '国内要闻、政策与科技'],
  ['disasters', 'activity', '灾害监测', '地震、台风与气象预警'],
  ['traffic', 'route', '交通观察', '机场、铁路与高铁枢纽'],
  ['economy', 'chart', '经济观察', '各省 GDP、消费与工业']
];
const overviewTabs = [['all', '全部'], ...mapTypes.map(type => [type, types[type]])];
const focusId = element => document.activeElement?.dataset[element];
let map;
let currentPage = '';
let refreshing;

document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });
const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function tick() { $('clock').textContent = clock.format(new Date()); }
tick();
setInterval(tick, 1000);

const mapReady = setupMap(region => {
  state.region = region;
  renderOverview();
}).then(value => {
  map = value;
  updatePins();
}).catch(error => {
  $('map-message').hidden = false;
  $('map-message').textContent = error.message || '地图暂不可用';
});

function renderButtonList(container, attribute, keys, getLabel, active, dots = false) {
  const focus = Array.from(container.children).find(child => child === document.activeElement)?.getAttribute(attribute);
  container.innerHTML = keys.map(type => '<button type="button" ' + attribute + '="' + type + '" aria-pressed="' + active(type) + '">' +
    (dots ? '<span class="dot ' + type + '"></span>' : '') + getLabel(type) + '</button>').join('');
  if (focus) [...container.children].find(child => child.getAttribute(attribute) === focus)?.focus();
}

function events() {
  const all = new Map();
  for (const [channel, feed] of Object.entries(state.feeds ?? {})) {
    if (channel === 'markets') continue;
    for (const item of feed.items) all.set(item.id, { ...item, stale: feed.status === 'stale' });
  }
  return [...all.values()].sort((a, b) => b.time.localeCompare(a.time));
}

function updatePins() {
  map?.setEvents(events().filter(item => state.layers.has(item.kind)));
}

function renderOverview() {
  const activity = events();
  const visible = activity.filter(item => (state.tab === 'all' || item.kind === state.tab) && (!state.region ||
    (state.region.code === state.region.province ? item.province === state.region.province :
      item.region === state.region.code || item.location?.includes(state.region.name))));
  const statuses = Object.entries(state.feeds ?? {}).filter(([key]) => key !== 'markets').map(([, source]) => source.status);
  const ready = statuses.length && statuses.every(status => status === 'ok');
  const online = statuses.some(status => ['ok', 'partial'].includes(status));
  const stale = statuses.includes('stale');
  const summary = ready ? '来源已连接' : online ? '部分来源可用' : stale ? '历史缓存' : state.feeds ? '来源暂不可用' : '查询中';
  $('feed-state').classList.toggle('ready', Boolean(ready || online));
  $('feed-state').innerHTML = '<span></span>' + summary;
  $('feed-state').title = Object.entries(state.feeds ?? {}).filter(([, feed]) => feed.status !== 'ok')
    .map(([channel, feed]) => (types[channel] ?? ({tracks:'台风路径',policy:'政策',technology:'科技'})[channel] ?? feed.source) + ' · ' + feed.source).join('\n');
  renderButtonList($('event-tabs'), 'data-event-tab', overviewTabs.map(([key]) => key), key =>
    overviewTabs.find(tab => tab[0] === key)[1], key => key === state.tab);
  renderButtonList($('layers'), 'data-layer', mapTypes, key => types[key], key => state.layers.has(key), true);

  const focused = focusId('locate');
  $('events').innerHTML = visible.length ? visible.slice(0, 60).map(item =>
    '<div class="event ' + item.kind + '"><span class="dot ' + item.kind + '"></span><div><div class="event-meta"><strong>' + types[item.kind] +
    '</strong><time datetime="' + esc(item.time) + '">' + dateLabel(item.time, true) + '</time></div>' +
    link(item.url, item.title, 'event-title') + '<div class="event-source">' + esc([item.location, item.source, item.stale && '历史缓存'].filter(Boolean).join(' · ')) +
    '</div></div>' + (item.coordinates ? '<button class="locate" type="button" data-locate="' + esc(item.id) + '" aria-label="查看地图位置" title="查看地图位置">' +
      icon('target') + '</button>' : '') + '</div>').join('') :
    empty(!state.feeds ? '正在查询来源记录…' : state.region ? state.region.name + '暂无相关来源记录' : '暂无相关来源记录');
  if (focused) [...$('events').querySelectorAll('[data-locate]')].find(control => control.dataset.locate === focused)?.focus();

  $('event-count').textContent = state.feeds ? (visible.length > 60 ? '显示 60 / ' + visible.length : visible.length) + ' 条记录' : '正在获取';
  $('market-cards').innerHTML = indices.map(([symbol, name]) => {
    const feed = state.feeds?.markets;
    const item = feed?.items.find(quote => quote.symbol === symbol);
    const foot = !feed ? '正在查询' : !item ? '暂无数据' :
      dateLabel(item.time, true) + (feed.status === 'stale' ? ' · 历史缓存' : ' · 腾讯证券');
    return '<div class="panel market-card"><div><div class="market-label">' + name + '</div><div class="market-value">' +
      (item ? item.price.toFixed(2) : '—') + '</div></div><div>' + (item ? change(item.percent) : '') +
      '<div class="market-time">' + esc(foot) + '</div></div></div>';
  }).join('');
}

$('topic-cards').innerHTML = topics.map(([route, glyph, name, subtitle]) =>
  '<a class="panel topic" href="#' + route + '"><span class="icon-box">' + icon(glyph) + '</span><span><strong>' + name +
  '</strong><small>' + subtitle + '</small></span></a>').join('');

$('event-tabs').onclick = event => {
  const tab = event.target.closest('[data-event-tab]')?.dataset.eventTab;
  if (!tab) return;
  state.tab = tab;
  renderOverview();
  $('events').scrollTop = 0;
};
$('layers').onclick = event => {
  const type = event.target.closest('[data-layer]')?.dataset.layer;
  if (!type) return;
  if (state.layers.has(type)) state.layers.delete(type);
  else state.layers.add(type);
  renderOverview();
  updatePins();
};
$('events').onclick = event => {
  const id = event.target.closest('[data-locate]')?.dataset.locate;
  const item = events().find(record => record.id === id);
  if (item) showOnMap(item);
};

async function showOnMap(item) {
  if (location.hash !== '#home') location.hash = 'home';
  await mapReady;
  requestAnimationFrame(() => {
    if (mapTypes.includes(item.kind)) state.layers.add(item.kind);
    if (!events().some(event => event.id === item.id)) map?.setEvents([...events().filter(event => state.layers.has(event.kind)), item]);
    else updatePins();
    renderOverview();
    map?.resize();
    map?.showEvent(item);
  });
}
async function showTrack(item, track) {
  if (location.hash !== '#home') location.hash = 'home';
  await mapReady;
  requestAnimationFrame(() => {
    map?.resize();
    map?.showTrack(item, track);
  });
}

async function refresh() {
  if (refreshing) return refreshing;
  $('refresh').disabled = true;
  refreshing = readJson('/api/dashboard').then(response => {
    state.feeds = response.feeds;
    const last = Object.values(state.feeds).map(feed => feed.fetchedAt).filter(Boolean).sort().at(-1);
    $('last-sync').textContent = last ? '最近成功获取 ' + dateLabel(last) : '暂无成功获取的数据';
  }).catch(() => {
    state.feeds = Object.fromEntries(Object.entries(state.feeds ?? {}).map(([name, feed]) =>
      [name, { ...feed, status: feed.fetchedAt ? 'stale' : 'unavailable' }]));
    $('last-sync').textContent = '本机数据服务暂不可用';
  }).finally(() => {
    renderOverview();
    updatePins();
    $('refresh').disabled = false;
    refreshing = null;
  });
  return refreshing;
}
$('refresh').onclick = refresh;

function navigate() {
  const [requested, query] = location.hash.slice(1).split('?');
  const next = Object.hasOwn(pages, requested) ? requested : 'home';
  const home = next === 'home';
  for (const control of document.querySelectorAll('[data-nav]')) {
    if (control.dataset.nav === next) control.setAttribute('aria-current', 'page');
    else control.removeAttribute('aria-current');
  }
  const didChange = currentPage !== next;
  if (!home || didChange) {
    disposeStock();
    disposeStrategy();
  }
  currentPage = next;
  $('home-view').hidden = !home;
  $('page').hidden = home;
  if (didChange) window.scrollTo(0, 0);
  document.title = (home ? '中国观察者' : pages[next][0] + ' · 中国观察者') + ' · CHINA OBSERVER';
  if (home) {
    $('page').replaceChildren();
    requestAnimationFrame(() => map?.resize());
  } else renderPage($('page'), next, new URLSearchParams(query), { showOnMap, showTrack });
}
window.addEventListener('hashchange', navigate);
renderOverview();
navigate();
refresh();
