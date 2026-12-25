import { urls } from './feeds.mjs';
import { regionForName } from './regions.mjs';

const hubs = new Set(['北京南', '北京西', '北京朝阳', '上海虹桥', '南京南', '杭州东', '苏州北', '合肥南', '济南西',
  '郑州东', '洛阳龙门', '武汉', '长沙南', '广州南', '深圳北', '香港西九龙', '福州南', '厦门北', '南昌西',
  '石家庄', '西安北', '成都东', '重庆西', '贵阳北', '昆明南', '南宁东', '天津西', '沈阳北', '哈尔滨西',
  '长春西', '太原南', '兰州西', '西宁', '呼和浩特东', '乌鲁木齐']);
const airportNames = {
  PEK: '北京首都国际机场', PKX: '北京大兴国际机场', PVG: '上海浦东国际机场', SHA: '上海虹桥国际机场',
  CAN: '广州白云国际机场', SZX: '深圳宝安国际机场', CTU: '成都双流国际机场', TFU: '成都天府国际机场',
  HGH: '杭州萧山国际机场', CKG: '重庆江北国际机场', XIY: '西安咸阳国际机场', KMG: '昆明长水国际机场',
  WUH: '武汉天河国际机场', CSX: '长沙黄花国际机场', CGO: '郑州新郑国际机场', LYA: '洛阳北郊机场',
  NKG: '南京禄口国际机场', TAO: '青岛胶东国际机场', TSN: '天津滨海国际机场', XMN: '厦门高崎国际机场',
  URC: '乌鲁木齐天山国际机场', SHE: '沈阳桃仙国际机场', HRB: '哈尔滨太平国际机场', HAK: '海口美兰国际机场',
  SYX: '三亚凤凰国际机场', KWE: '贵阳龙洞堡国际机场', NNG: '南宁吴圩国际机场', LHW: '兰州中川国际机场',
  LXA: '拉萨贡嘎国际机场', DLC: '大连周水子国际机场', JJN: '泉州晋江国际机场', FOC: '福州长乐国际机场',
  HKG: '香港国际机场', MFM: '澳门国际机场', TPE: '台湾桃园国际机场'
};

export function parseStations(text) {
  if (!/^\s*var station_names\s*=/.test(text)) throw new Error('铁路站点目录格式变化');
  return text.split('@').slice(1).flatMap(line => {
    const [, name, code, , pinyin, , , city] = line.split('|');
    if (!name || !/^[A-Z]{3}$/.test(code)) return [];
    const region = regionForName(city);
    return [{ name, code, city, pinyin, hub: hubs.has(name), province: region?.province, url: urls.rail }];
  });
}

function csvRow(line) {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(([, quoted, plain]) =>
    quoted != null ? quoted.replace(/""/g, '"') : plain);
}

export function parseAirports(text) {
  const [header, ...lines] = text.split(/\r?\n/);
  const fields = csvRow(header);
  if (!fields.includes('icao_code') || !fields.includes('last_updated')) throw new Error('机场目录格式变化');
  return lines.filter(Boolean).flatMap(line => {
    const values = csvRow(line);
    const row = Object.fromEntries(fields.map((field, index) => [field, values[index]]));
    if (row.scheduled_service !== '1' || !row.iata_code || !row.ident) return [];
    const found = row.keywords?.split(',').map(word => word.trim()).find(word => /[\u3400-\u9fff].*机场/.test(word));
    const name = airportNames[row.iata_code] ?? found ?? row.name;
    const longitude = Number(row.longitude_deg), latitude = Number(row.latitude_deg);
    if (!name || !row.longitude_deg || !row.latitude_deg || !Number.isFinite(longitude) || !Number.isFinite(latitude)) return [];
    const province = /^[A-Z]{2}-(\d{2})$/.exec(row.iso_region)?.[1];
    return [{ name, code: row.iata_code, icao: row.icao_code, city: row.municipality, longitude, latitude,
      province: province ? Number(province) * 10_000 : { HK: 810000, MO: 820000, TW: 710000 }[row.iso_country],
      time: row.last_updated, url: 'https://ourairports.com/airports/' + encodeURIComponent(row.ident) + '/',
      hub: row.type === 'large_airport' }];
  }).sort((a, b) => Number(b.hub) - Number(a.hub) || a.name.localeCompare(b.name, 'zh-CN'));
}

