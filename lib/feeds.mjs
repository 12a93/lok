import { location, regionForCode, regionForName } from './regions.mjs';

export const urls = {
  news: 'https://www.chinanews.com.cn/rss/',
  policy: 'https://www.gov.cn/zhengce/zuixin/',
  technology: 'https://tech.chinadaily.com.cn/',
  earthquake: 'https://www.cenc.ac.cn/earthquake-manage-publish-web/search',
  warning: 'https://www.nmc.cn/publish/alarm.html',
  flood: 'https://www.nmc.cn/publish/mountainflood.html',
  typhoon: 'https://typhoon.slt.zj.gov.cn/',
  traffic: 'https://www.mot.gov.cn/xinwen/jiaotongyaowen/index.html',
  road: 'https://www.nmc.cn/publish/traffic.html',
  rail: 'https://www.12306.cn/',
  stationData: 'https://kyfw.12306.cn/otn/resources/js/framework/station_name.js',
  airport: 'https://ourairports.com/countries/CN/',
  economy: 'https://www.stats.gov.cn/sj/zxfb/',
  quote: 'https://qt.gtimg.cn/q=',
  market: 'https://gu.qq.com/'
};
const daysAgo = days => Date.now() - days * 86_400_000;
export const chinaYear = () => new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format();
export const combine = items => [...new Map(items.map(item => [item.id, item])).values()];
export const recent = (a, b) => (b.time ?? '').localeCompare(a.time ?? '');

export async function upstream(url, { json = false, encoding = 'utf-8', fetcher = fetch } = {}) {
  const response = await fetcher(url, { headers: { 'user-agent': 'ChinaObserver/1.0', accept: '*/*' }, signal: AbortSignal.timeout(8500) });
  if (!response.ok) throw new Error('Upstream ' + response.status);
  const text = new TextDecoder(encoding).decode(await response.arrayBuffer());
  return json ? JSON.parse(text) : text;
}

export function clean(value) {
  return String(value ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-f]{1,6});/gi, (whole, entity) => {
      if (!entity.startsWith('#')) return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[entity.toLowerCase()];
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }).replace(/\s+/g, ' ').trim();
}

function safeUrl(value, base) {
  try {
    const url = new URL(clean(value), base);
    return url.protocol === 'https:' && url.origin === new URL(base).origin ? url.href : null;
  } catch {
    return null;
  }
}

function iso(value) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? null : parsed.toISOString();
}

export function chinaTime(value) {
  const match = /^(\d{4})[-/]?(\d{2})[-/]?(\d{2})[ T]?(\d{2}):?(\d{2})(?::?(\d{2}))?$/.exec(String(value ?? ''));
  if (!match) return null;
  const [, y, m, d, h, min, s = '00'] = match;
  return iso(y + '-' + m + '-' + d + 'T' + h + ':' + min + ':' + s + '+08:00');
}

const field = (markup, name) => clean(markup.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i'))?.[1]);
const tech = /科技|人工智能|航天|机器人|半导体|芯片|大模型|卫星|量子|科研|实验室/;

export function parseNews(xml, category) {
  if (!/<rss[\s>]/i.test(xml)) throw new Error('新闻来源格式变化');
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].flatMap(([, item]) => {
    const title = field(item, 'title');
    const supplied = field(item, 'link').replace(/^http:\/\/www\.chinanews\.com(?:\.cn)?\//, 'https://www.chinanews.com.cn/').replace(/^https:\/\/www\.chinanews\.com\//, 'https://www.chinanews.com.cn/');
    const url = safeUrl(supplied, urls.news);
    const time = iso(field(item, 'pubDate'));
    const description = field(item, 'description').slice(0, 390);
    if (!title || !url || !time || !/\/\d{4}\/\d\d-\d\d\//.test(url)) return [];
    if (category === 'finance' && !tech.test(title)) return [];
    const dispatch = /中新(?:网|社)([^0-9（(]{2,24})\d{1,2}月\d{1,2}日电/.exec(description)?.[1];
    const region = regionForName(dispatch, true) ?? regionForName(title, true);
    return [{ id: url, kind: 'news', category: tech.test(title) ? 'technology' : category, title, description, time, url,
      source: '中国新闻网', ...location(region, '报道地名对应的行政区中心') }];
  });
}

export function parsePolicies(data) {
  if (!Array.isArray(data)) throw new Error('政策来源格式变化');
  return data.slice(0, 14).flatMap(item => {
    const url = safeUrl(item.URL, urls.policy);
    const time = item.DOCRELPUBTIME;
    const title = clean(item.TITLE);
    return title && url && /^\d{4}-\d{2}-\d{2}$/.test(time) ? [{ id: url, title, time, url, description: clean(item.SUB_TITLE),
      kind: 'news', category: 'policy', source: '中国政府网' }] : [];
  });
}

export function parseTechnology(html) {
  const items = [...html.matchAll(/<a[^>]*href=["']([^"']*\/a\/(\d{4})(\d{2})\/(\d{2})\/WS[\da-f]+\.html)["'][^>]*>([\s\S]*?)<\/a>/gi)].flatMap(([, path, year, month, day, markup]) => {
    const url = safeUrl(path, urls.technology);
    const title = clean(markup);
    if (!url || title.length < 6) return [];
    return [{ id: url, kind: 'news', category: 'technology', title, time: [year, month, day].join('-'), url,
      source: '中国日报网', ...location(regionForName(title, true), '标题地名对应的行政区中心') }];
  });
  if (!items.length) throw new Error('科技新闻格式变化');
  return combine(items).sort(recent).slice(0, 20);
}

export function parseQuakes(data) {
  if (data.code !== 0 || !Array.isArray(data.data?.records)) throw new Error('地震目录格式变化');
  return data.data.records.flatMap(item => {
    const { id, locName, magnitude, epiLon, epiLat, focDepth } = item;
    const time = chinaTime(item.oriTime);
    if (Number(item.locationRange) !== 1 || !/^\d{14}$/.test(id) || !locName || !Number.isFinite(magnitude) ||
        !time || Date.parse(time) < daysAgo(30) || !Number.isFinite(epiLon) || !Number.isFinite(epiLat)) return [];
    return [{ id: 'quake-' + id, kind: 'earthquake', title: locName + ' ' + magnitude.toFixed(1) + ' 级地震',
      description: Number.isFinite(focDepth) ? '震源深度 ' + focDepth + ' 千米' : '', time, source: '中国地震台网中心',
      url: 'https://www.cenc.ac.cn/earthquake-manage-publish-web/product-list/' + id + '/summarize',
      ...location(regionForName(locName, true)), coordinates: [epiLon, epiLat], location: locName, precision: '震中坐标' }];
  }).sort(recent);
}

export function warningKind(title) {
  if (/山洪|洪水/.test(title)) return 'flood';
  if (title.includes('暴雨')) return 'rain';
  if (title.includes('高温')) return 'heat';
  if (title.includes('台风')) return 'typhoon';
  return 'weather';
}

export function parseWarnings(data, expected) {
  if (data.code !== 0 || !Array.isArray(data.data?.page?.list)) throw new Error('气象预警来源格式变化');
  return data.data.page.list.flatMap(item => {
    const title = clean(item.title);
    const url = safeUrl(item.url, urls.warning);
    const time = chinaTime(item.issuetime);
    if (!title || !url?.includes('/publish/alarm/') || !time || Date.parse(time) < daysAgo(7)) return [];
    const kind = warningKind(title);
    if (expected && expected !== kind) return [];
    const code = /^\d{6}/.exec(item.alertid)?.[0];
    const region = regionForCode(Number(code)) ?? regionForName(title, true);
    return [{ id: url, kind, title, time, url, source: '中央气象台', ...location(region, '发布地区中心') }];
  }).sort(recent);
}

export function parseTyphoons(items) {
  if (!Array.isArray(items)) throw new Error('台风来源格式变化');
  return items.flatMap(item => {
    const time = chinaTime(item.starttime);
    const id = String(item.tfid);
    const name = clean(item.name);
    if (!/^\d{6}(?:\d{2})?$/.test(id) || !time || !name || (Number(item.isactive) !== 1 && Date.parse(time) < daysAgo(45))) return [];
    const end = chinaTime(item.endtime);
    const status = Number(item.isactive) === 1 ? '活动中（以平台标注为准）' : '历史路径';
    return [{ id: 'typhoon-' + id, kind: 'typhoon', title: name + ' · ' + id, time, description: status + ' · 西北太平洋与南海台风目录',
      endedAt: end, source: '浙江省水利厅台风路径', url: urls.typhoon, typhoonId: id }];
  }).sort(recent).slice(0, 12);
}

export function parseOfficial(html, key) {
  const base = urls[key];
  const source = key === 'traffic' ? '交通运输部' : '国家统计局';
  const items = [...html.matchAll(/<a[^>]*href=["']([^"']*\/t(\d{8})_\d+\.html)["'][^>]*>([\s\S]*?)<\/a>/gi)].flatMap(([, path, date, markup]) => {
    const url = safeUrl(path, base);
    const title = clean(markup);
    if (!url?.startsWith(base.slice(0, base.lastIndexOf('/') + 1)) || title.length < 4) return [];
    const time = date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6);
    const metric = /居民消费价格|工业生产者出厂价格|社会消费品零售总额|规模以上工业增加值|国内生产总值/.exec(title)?.[0];
    return [{ id: url, kind: key, title, time, url, source, metric }];
  });
  if (!items.length) throw new Error('发布列表格式变化');
  return combine(items).sort(recent).slice(0, 24);
}

function parseRoad(html) {
  const article = /class=["']?writing["']?[^>]*>([\s\S]*?)(?:<\/div>)/i.exec(html)?.[1] ?? '';
  const paragraphs = [...article.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map(([, markup]) => clean(markup)).filter(Boolean);
  const header = paragraphs.find(text => text.includes('全国主要公路气象预报'));
  const date = /(\d{4})年(\d{1,2})月(\d{1,2})日/.exec(header);
  if (!date) throw new Error('公路预报格式变化');
  const time = date[1] + '-' + date[2].padStart(2, '0') + '-' + date[3].padStart(2, '0');
  return [{ id: 'road-' + time, kind: 'traffic', title: '全国主要公路气象预报', description: paragraphs[paragraphs.indexOf(header) + 1],
    time, source: '中国气象局与交通运输部', url: urls.road }];
}

function parseMountainFlood(html) {
  const header = /class=["']?author["']?[^>]*>([\s\S]+?)<\/div>/i.exec(html)?.[1];
  const text = /class=["']?writing["']?[^>]*>([\s\S]+?)<\/div>/i.exec(html)?.[1];
  const stamp = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(\d{1,2})\s*时/.exec(clean(header));
  if (!stamp || !text) {
    if (html.includes('山洪灾害气象预警') && html.includes('暂无新产品')) return [];
    throw new Error('山洪预警来源格式变化');
  }
  const time = chinaTime(stamp[1] + '-' + stamp[2].padStart(2, '0') + '-' + stamp[3].padStart(2, '0') +
    ' ' + stamp[4].padStart(2, '0') + ':00');
  if (!time) return [];
  const historical = /暂无新产品更新/.test(html) || Date.parse(time) < daysAgo(2);
  return [{ id: 'flood-bulletin-' + time, kind: 'flood', title: '山洪灾害气象预警' + (historical ? '（历史通报）' : ''),
    time, description: clean(text).slice(0, 480), source: '水利部和中国气象局 · 中央气象台', url: urls.flood }];
}

function alarmUrl(type) {
  const query = new URLSearchParams({ pageNo: '1', pageSize: '22', signaltype: type, signallevel: '', province: '' });
  return 'https://www.nmc.cn/rest/findAlarm?' + query;
}

const newsFeeds = [['china.xml', 'domestic'], ['society.xml', 'society'], ['finance.xml', 'finance']];
export const feeds = {
  news: { source: '中国新闻网', url: urls.news, ttl: 240, read: async read => {
    const results = await Promise.allSettled(newsFeeds.map(async ([file, category]) =>
      parseNews(await read(urls.news + file), category)));
    const good = results.filter(result => result.status === 'fulfilled');
    if (!good.length) throw new Error('新闻来源暂不可用');
    return { items: combine(good.flatMap(result => result.value)).sort(recent).slice(0, 54), partial: good.length !== results.length };
  } },
  policy: { source: '中国政府网', url: urls.policy, ttl: 1200, read: async read =>
    parsePolicies(await read(urls.policy + 'ZUIXINZHENGCE.json', { json: true })) },
  technology: { source: '中国日报网', url: urls.technology, ttl: 900, read: async read =>
    parseTechnology(await read(urls.technology)) },
  earthquake: { source: '中国地震台网中心', url: urls.earthquake, ttl: 210, read: async read =>
    parseQuakes(await read('https://www.cenc.ac.cn/prodlaunch-web-backend/open/data/catalogsPage?page=1&size=40', { json: true })) },
  ...Object.fromEntries([['rain', '暴雨'], ['heat', '高温'], ['typhoon', '台风'], ['weather', '']].map(([kind, label]) => [kind, {
    source: '中央气象台', url: urls.warning, ttl: 210, read: async read => parseWarnings(await read(alarmUrl(label), { json: true }), kind)
  }])),
  flood: { source: '中央气象台', url: urls.flood, ttl: 210, read: async read => {
    const results = await Promise.allSettled([
      ...['山洪', '洪水'].map(async label => parseWarnings(await read(alarmUrl(label), { json: true }), 'flood')),
      read(urls.flood).then(parseMountainFlood)
    ]);
    const found = results.filter(result => result.status === 'fulfilled');
    if (!found.length) throw new Error('洪水预警暂不可用');
    return { items: combine(found.flatMap(result => result.value)).sort(recent), partial: found.length < results.length };
  } },
  tracks: { source: '浙江省水利厅', url: urls.typhoon, ttl: 900, read: async read =>
    parseTyphoons(await read(urls.typhoon + 'Api/TyphoonList/' + chinaYear(), { json: true })) },
  traffic: { source: '交通运输部', url: urls.traffic, ttl: 600, read: async read => parseOfficial(await read(urls.traffic), 'traffic') },
  road: { source: '中央气象台', url: urls.road, ttl: 600, read: async read => parseRoad(await read(urls.road)) },
  economy: { source: '国家统计局', url: urls.economy, ttl: 600, read: async read => parseOfficial(await read(urls.economy), 'economy') }
};




