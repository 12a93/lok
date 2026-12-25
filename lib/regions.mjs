import { readFileSync } from 'node:fs';

const dataset = code => JSON.parse(readFileSync(new URL('../public/geo/' + code + '.json', import.meta.url), 'utf8')).features;
const map = new Map();
const aliases = {
  内蒙古自治区: '内蒙古', 广西壮族自治区: '广西', 西藏自治区: '西藏', 宁夏回族自治区: '宁夏',
  新疆维吾尔自治区: '新疆', 香港特别行政区: '香港', 澳门特别行政区: '澳门',
  大兴安岭地区: '大兴安岭', 阿克苏地区: '阿克苏', 阿里地区: '阿里'
};
const names = [];

for (const { properties: p } of dataset(100000).filter(feature => feature.properties.level === 'province')) {
  add(p, p.adcode, null);
  for (const { properties: child } of dataset(p.adcode)) {
    if (child.adcode !== p.adcode && child.name) add(child, p.adcode, p.name);
  }
}

function add(feature, province, parentName) {
  const entry = { name: feature.name, code: feature.adcode, province, level: feature.level,
    label: parentName ? parentName + ' ' + feature.name : feature.name, coordinates: feature.center ?? feature.centroid };
  map.set(entry.code, entry);
  names.push({ name: entry.name, entry });
  const short = aliases[entry.name] ?? entry.name.replace(/[省市]$/, '');
  if (short.length >= 2 && short !== entry.name) names.push({ name: short, entry });
}
names.sort((a, b) => b.name.length - a.name.length);

export const regionByCode = code => map.get(code);
export function regionForCode(code) {
  return map.get(code) ?? map.get(Math.floor(code / 100) * 100) ?? map.get(Math.floor(code / 10000) * 10000);
}

export function regionForName(value, strict = false) {
  const text = String(value ?? '').replace(/^[（( ]*中国/, '').trim();
  if (!text) return null;
  for (const alias of names) {
    if (!text.includes(alias.name) || (alias.name === '阿里' && !text.includes('阿里地区'))) continue;
    const province = names.find(candidate => candidate.entry.code === alias.entry.province && text.startsWith(candidate.name));
    if (!strict || text.startsWith(alias.name) || province) return alias.entry;
  }
  return null;
}

export function location(region, precision = '行政区中心') {
  if (!region) return {};
  return { location: region.label, region: region.code, province: region.province,
    coordinates: region.coordinates, precision };
}

