const stamp = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

const percent = value => (value > 0 ? '+' : '') + value.toFixed(2) + '%';
const amount = value => (value / 100_000_000).toFixed(2) + ' 亿元';
const present = Number.isFinite;

export function localStockAnalysis(data) {
  const [quote] = data.quote.items;
  const [history] = data.history.items;
  const [report] = data.financials.items;
  const references = [];
  const parts = [];
  const investment = [];

  function reference(source, title, time) {
    references.push({ title, time, url: source.url, source: source.source });
    return ' [' + references.length + ']' + (source.status === 'stale' ? '（历史缓存）' : '');
  }

  const name = quote?.name ?? data.symbol.toUpperCase();
  if (quote) {
    const quoteRef = reference(data.quote, name + ' 行情', quote.time);
    parts.push('行情｜' + name + '报 ' + quote.price.toFixed(2) + ' 元' +
      (present(quote.percent) ? '，较前收 ' + percent(quote.percent) : '') +
      '。行情时间 ' + stamp.format(new Date(quote.time)) + '（北京时间）。' +
      quoteRef);
    if (quote.pe > 0) {
      investment.push('估值｜当前市盈率为 ' + quote.pe.toFixed(2) +
        ' 倍。可和公司自身历史区间、同业公司的同口径估值一起比较。' + quoteRef);
    }
  } else {
    parts.push('行情｜暂无报价。');
  }

  if (history) {
    const latest = history.rows.at(-1);
    const { ma20, rsi14, change } = history.indicators;
    const signals = [];
    if (present(change)) signals.push('近 5 个交易日 ' + percent(change));
    if (present(ma20)) {
      const deviation = (latest.close / ma20 - 1) * 100;
      signals.push('收盘价' + (Math.abs(deviation) < 0.005 ? '接近' : deviation > 0 ? '高于' : '低于') +
        ' 20 日均线（偏离 ' + percent(deviation) + '）');
    }
    if (present(rsi14)) signals.push('RSI(14) 为 ' + rsi14.toFixed(1));
    const historyRef = reference(data.history, '日线及技术指标', latest.date);
    parts.push('技术面｜截至 ' + latest.date + '，' + (history.adjusted ? '前复权' : '未复权') + '日线收盘 ' +
      latest.close.toFixed(2) + ' 元' + (signals.length ? '，' + signals.join('，') : '，可用日线较少') + '。' +
      historyRef);
    if (present(ma20)) {
      const spread = (latest.close / ma20 - 1) * 100;
      const view = spread < -0.5 ? '收盘低于 20 日均线，关注后续能否重新站上均线。' :
        spread > 0.5 ? '收盘高于 20 日均线，关注回调时均线附近能否企稳。' :
        '收盘接近 20 日均线，关注后续几日的收盘方向。';
      const momentum = rsi14 >= 70 ? ' RSI(14) 达到常用的 70 阈值，留意短期回调。' :
        rsi14 <= 30 && present(rsi14) ? ' RSI(14) 处在常用的 30 阈值以下，留意弱势是否延续。' : '';
      investment.push('走势｜' + view + momentum + historyRef);
    }
  } else {
    parts.push('技术面｜暂无日线。');
  }

  if (report) {
    const priorDate = (Number(report.time.slice(0, 4)) - 1) + report.time.slice(4);
    const prior = data.financials.items.find(item => item.time === priorDate);
    const metrics = [];
    for (const [field, label] of [['revenue', '营收'], ['profit', '归母净利润']]) {
      if (!present(report[field])) continue;
      const annual = prior?.[field] > 0 ? '（同比 ' + percent((report[field] / prior[field] - 1) * 100) + '）' : '';
      metrics.push(label + ' ' + amount(report[field]) + annual);
    }
    if (present(report.roe)) metrics.push('加权净资产收益率 ' + report.roe.toFixed(2) + '%');
    const reportRef = reference(data.financials, '财务披露 ' + report.time, report.time);
    parts.push('财务｜报告期截至 ' + report.time + '，' +
      (metrics.length ? metrics.join('，') : '暂无营收、净利润及收益率数据') + '。' +
      reportRef);
    if (present(report.profit)) {
      const view = report.profit < 0 ? '本报告期归母净利润为负，关注亏损是否收窄以及经营现金流。' :
        prior?.profit > report.profit ? '归母净利润低于上年同期，关注利润下滑来自营收、毛利率还是费用变化。' :
        present(prior?.profit) && report.profit > prior.profit ?
          '归母净利润高于上年同期，关注经营现金流和扣非净利润能否同步改善。' :
          '可结合下一期财报、经营现金流和扣非净利润，判断当前盈利能否持续。';
      investment.push('财报｜' + view + reportRef);
    }
  } else {
    parts.push('财务｜暂无财务披露数据。');
  }

  return { text: parts.join('\n\n'), references, investment, mode: 'local', generatedAt: new Date().toISOString() };
}
