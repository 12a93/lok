import { chinaTime, urls } from './feeds.mjs';

const number = value => value !== '' && value != null && Number.isFinite(Number(value)) ? Number(value) : null;
export const indexSymbols = ['sh000001', 'sz399001', 'sz399006'];

export function stockSymbol(value) {
  const match = /^(sh|sz|bj)?(\d{6})$/i.exec(String(value ?? '').trim());
  if (!match) return null;
  const [, prefix, code] = match;
  const exchange = /^(60[0135]|68[89])/.test(code) ? 'sh' : /^(00[0123]|30[012])/.test(code) ? 'sz'
    : /^(92|4[38]|8[2378])/.test(code) ? 'bj' : null;
  return exchange && (!prefix || prefix.toLowerCase() === exchange) ? exchange + code : null;
}

export function quotes(text) {
  return [...text.matchAll(/v_((?:sh|sz|bj)\d{6})="([^"]*)";/g)].flatMap(([, symbol, line]) => {
    const f = line.split('~');
    const time = chinaTime(f[30]);
    const price = number(f[3]);
    if (!f[1] || f[2] !== symbol.slice(2) || !time || !(price > 0)) return [];
    return [{ symbol, name: f[1], time, price, previous: number(f[4]), open: number(f[5]), high: number(f[33]),
      low: number(f[34]), percent: number(f[32]), pe: number(f[39]), turnover: number(f[38]),
      url: urls.market + symbol, source: '腾讯证券' }];
  });
}

export function indicators(rows) {
  const average = window => rows.length >= window ? rows.slice(-window).reduce((sum, item) => sum + item.close, 0) / window : null;
  const change = rows.length >= 6 ? (rows.at(-1).close / rows.at(-6).close - 1) * 100 : null;
  let rsi14 = null;
  if (rows.length >= 15) {
    let up = 0, down = 0;
    for (let index = 1; index < rows.length; index++) {
      const diff = rows[index].close - rows[index - 1].close;
      if (index <= 14) {
        up += Math.max(0, diff) / 14;
        down += Math.max(0, -diff) / 14;
      } else {
        up = (up * 13 + Math.max(0, diff)) / 14;
        down = (down * 13 + Math.max(0, -diff)) / 14;
      }
    }
    rsi14 = down === 0 ? up > 0 ? 100 : 50 : 100 - 100 / (1 + up / down);
  }
  return { ma5: average(5), ma10: average(10), ma20: average(20), rsi14, change };
}

export function candles(data, symbol) {
  const table = data.data?.[symbol];
  const raw = table?.qfqday ?? table?.day;
  if (data.code !== 0 || !Array.isArray(raw)) throw new Error('K 线数据格式变化');
  const rows = raw.flatMap(row => {
    if (!Array.isArray(row)) return [];
    const [date, o, c, h, l, v] = row;
    const [open, close, high, low] = [o, c, h, l].map(number);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && low > 0 && high >= Math.max(open, close) && low <= Math.min(open, close) &&
      open > 0 && close > 0 ?
      [{ date, open, close, high, low, volume: number(v) }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) throw new Error('暂无日线');
  return { rows, adjusted: Array.isArray(table.qfqday), indicators: indicators(rows) };
}

const financeEndpoint = 'https://datacenter-web.eastmoney.com/api/data/v1/get';
export const financePage = symbol => 'https://data.eastmoney.com/bbsj/' + symbol.slice(2) + '.html';
export async function finance(read, symbol) {
  const code = symbol.slice(2);
  const query = new URLSearchParams({
    reportName: 'RPT_LICO_FN_CPD',
    columns: 'SECURITY_CODE,REPORTDATE,NOTICE_DATE,TOTAL_OPERATE_INCOME,PARENT_NETPROFIT,BASIC_EPS,WEIGHTAVG_ROE',
    filter: '(SECURITY_CODE="' + code + '")', sortColumns: 'REPORTDATE', sortTypes: '-1',
    pageSize: '6', pageNumber: '1', source: 'WEB', client: 'WEB'
  });
  const result = await read(financeEndpoint + '?' + query, { json: true });
  if (!result.success) throw new Error('财报暂不可用');
  return (result.result?.data ?? []).flatMap(row => {
    const time = String(row.REPORTDATE ?? '').slice(0, 10);
    if (row.SECURITY_CODE !== code || !/^\d{4}-\d{2}-\d{2}$/.test(time)) return [];
    return [{ time, announced: String(row.NOTICE_DATE ?? '').slice(0, 10) || null, revenue: number(row.TOTAL_OPERATE_INCOME),
      profit: number(row.PARENT_NETPROFIT), eps: number(row.BASIC_EPS), roe: number(row.WEIGHTAVG_ROE) }];
  });
}

