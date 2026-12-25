const paths = {
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  activity: '<path d="M2 12h5l3-7 4 14 3-7h5"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  minus: '<path d="M5 12h14"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6 6-6-6 6-6"/>',
  trend: '<path d="m3 18 7-7 4 4 7-9m-6 0h6v6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  news: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
  route: '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="19" r="2"/><path d="M6 7v7a5 5 0 0 0 5 5h5m-5-9h8m-3-3 3 3-3 3"/>',
  chart: '<path d="M3 3v18h18M8 16v-5m5 5V7m5 9v-7"/>',
  spark: '<path d="m12 2 2.3 6.7L21 11l-6.7 2.3L12 20l-2.3-6.7L3 11l6.7-2.3zM20 16v5m-2.5-2.5h5"/>'
};
export const icon = name => '<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] ?? '') + '</svg></span>';
export const byId = id => document.getElementById(id);
export const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
export const types = {
  news: '新闻', earthquake: '地震', typhoon: '台风', rain: '暴雨',
  flood: '洪水', heat: '高温', weather: '其他预警', traffic: '交通', economy: '经济'
};
export const mapTypes = Object.keys(types).slice(0, 7);
export const statusName = { ok: '已连接', partial: '部分连接', stale: '历史缓存', unavailable: '暂不可用' };
export const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
export const smallDate = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
export function dateLabel(value, short = false) {
  if (!value) return '时间暂无';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '时间暂无' : (short ? smallDate : dateFormat).format(date);
}
export function link(url, label, className = '') {
  let href;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') href = parsed.href;
  } catch {}
  return href ? '<a class="' + esc(className) + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>' : esc(label);
}
export async function readJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? '请求失败');
  return data;
}
export const empty = (message = '暂无数据') => '<p class="empty">' + esc(message) + '</p>';
export function change(value) {
  return !Number.isFinite(value) ? '—' : '<span class="change ' + (value > 0 ? 'up' : value < 0 ? 'down' : '') + '">' +
    (value > 0 ? '+' : '') + value.toFixed(2) + '%</span>';
}
export function sourceTag(result, fallback = '查询中') {
  return '<span class="source-tag">' + (result ? link(result.url, result.source) + ' · ' + statusName[result.status] +
    (result.fetchedAt ? ' · 获取于 ' + dateLabel(result.fetchedAt) : '') : esc(fallback)) + '</span>';
}

