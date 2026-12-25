export const strategyIndices = {
  growth: { symbol: 'sh000688', name: '科创 50', url: 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=000688' },
  dividend: { symbol: 'sh000922', name: '中证红利', url: 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=000922' },
  benchmark: { symbol: 'sh000300', name: '沪深 300', url: 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=000300' }
};

const shanghai = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export function completedSessions(rows, now = new Date()) {
  const [today, time] = shanghai.format(now).split(' ');
  return rows.filter(row => row.date < today || (row.date === today && time >= '15:00'));
}

export function buildBarbell(legs) {
  const series = Object.fromEntries(Object.keys(strategyIndices).map(key => [key, new Map(legs[key].map(row => [row.date, row.close]))]));
  const dates = [...series.growth.keys()].filter(date => series.dividend.has(date) && series.benchmark.has(date)).sort().slice(-120);
  if (dates.length < 21) return null;

  const start = dates[0];
  const baseGrowth = series.growth.get(start), baseDividend = series.dividend.get(start), baseBenchmark = series.benchmark.get(start);
  let growth = 0.5, dividend = 0.5;
  let peak = 1, drawdown = 0;
  const points = [];
  for (const [index, date] of dates.entries()) {
    const previous = dates[index - 1];
    const growthClose = series.growth.get(date);
    const dividendClose = series.dividend.get(date);
    if (previous) {
      growth *= growthClose / series.growth.get(previous);
      dividend *= dividendClose / series.dividend.get(previous);
    }
    const value = growth + dividend;
    peak = Math.max(value, peak);
    drawdown = Math.max(drawdown, (1 - value / peak) * 100);
    if (previous && previous.slice(0, 7) !== date.slice(0, 7)) growth = dividend = value / 2;
    points.push({
      date, portfolio: (value - 1) * 100, benchmark: (series.benchmark.get(date) / baseBenchmark - 1) * 100,
      growth: (growthClose / baseGrowth - 1) * 100, dividend: (dividendClose / baseDividend - 1) * 100
    });
  }
  return { points, drawdown, growthWeight: growth / (growth + dividend) * 100 };
}

