import { byId as $, dateLabel, esc, link, readJson, types } from './ui.js';

const national = 100000;
const provinceText = {
  110000: '北京', 120000: '天津', 130000: '河北', 140000: '山西', 150000: '内蒙古',
  210000: '辽宁', 220000: '吉林', 230000: '黑龙江', 310000: '上海', 320000: '江苏', 330000: '浙江',
  340000: '安徽', 350000: '福建', 360000: '江西', 370000: '山东', 410000: '河南', 420000: '湖北',
  430000: '湖南', 440000: '广东', 450000: '广西', 460000: '海南', 500000: '重庆', 510000: '四川',
  520000: '贵州', 530000: '云南', 540000: '西藏', 610000: '陕西', 620000: '甘肃', 630000: '青海',
  640000: '宁夏', 650000: '新疆', 710000: '台湾', 810000: '香港', 820000: '澳门'
};
const palette = ['#113247', '#143b50', '#17384d', '#1a4254', '#143449'];
const mainlandView = [[17, 73], [54, 135.2]];
const flip = ([longitude, latitude]) => [latitude, longitude];

export async function setupMap(onRegion) {
  const L = window.L;
  if (!L) throw new Error('地图组件加载失败');
  const map = L.map('map', { zoomControl: false, scrollWheelZoom: false, minZoom: 2, maxZoom: 17,
    zoomSnap: 0.1, zoomDelta: 0.75, maxBounds: [[-10, 40], [65, 162]], maxBoundsViscosity: 0.65, fadeAnimation: false });
  const geometry = await readJson('/geo/' + national + '.json');
  const provinces = new Map(geometry.features.filter(f => f.properties.level === 'province').map(f => [f.properties.adcode, f]));
  const selects = [...provinces].map(([code, feature]) => '<option value="' + code + '">' + esc(feature.properties.name) + '</option>');
  $('province').insertAdjacentHTML('beforeend', selects.join(''));
  const labels = L.layerGroup().addTo(map);
  const pins = L.layerGroup().addTo(map);
  map.createPane('mapPins').style.zIndex = 625;
  const paths = L.layerGroup().addTo(map);
  const markers = new Map();
  const byProvince = new Map([[national, geometry]]);
  let boundary, index, activeProvince = null, road = false, ticket = 0, requested = national, drawn;

  function message(text) {
    $('map-message').textContent = text;
    $('map-message').hidden = !text;
  }

  const roadTiles = L.tileLayer('https://wprd01.is.autonavi.com/appmaptile?x={x}&y={y}&z={z}&lang=zh_cn&size=1&scale=1&style=7', {
    minZoom: 2, maxZoom: 17, noWrap: true, attribution: '<a href="https://ditu.amap.com/" target="_blank" rel="noopener noreferrer">高德地图</a>'
  }).on('tileerror', () => {
    if (road) message('部分道路瓦片暂不可用，仍可查看行政区划。');
  });

  function regionCard(feature, children = [], loading = false) {
    const { name, adcode, level, center } = feature.properties;
    const kind = { province: '省级行政区', city: '地级行政区', district: '区县' }[level] ?? '行政区';
    $('region-card').hidden = false;
    $('region-card').innerHTML = '<strong>' + esc(name) + '</strong><p>' + kind + ' · 区划代码 ' + esc(adcode) +
      (center ? '<br>中心坐标 ' + center[0].toFixed(2) + '°E，' + center[1].toFixed(2) + '°N' : '') +
      '</p>' + (loading ? '<p>正在加载下级区划…</p>' : children.length ?
      '<select id="city-select" aria-label="城市或地区"><option value="">' + (level === 'province' ? '选择城市或地区' : '选择下级地区') +
      '</option>' + children.map(child => '<option value="' + child.properties.adcode + '">' + esc(child.properties.name) + '</option>').join('') + '</select>' :
      level === 'province' ? '<p>下级区划暂无数据</p>' : '') +
      (level !== 'province' ? '<button id="back-province" type="button">返回' + esc(activeProvince.properties.name) + '</button>' : '');
    $('city-select')?.addEventListener('change', event => {
      const next = children.find(child => child.properties.adcode === Number(event.target.value));
      if (next) selectCity(next);
    });
    $('back-province')?.addEventListener('click', () => selectProvince(activeProvince.properties.adcode));
  }

  function draw(data, nationwide, scope) {
    drawn = { data, nationwide, scope };
    if (boundary) boundary.remove();
    labels.clearLayers();
    index = new Map();
    boundary = L.geoJSON(data, {
      style: feature => ({
        color: road ? '#1b7c87' : '#397686', weight: nationwide ? 0.8 : 1.15,
        fillColor: palette[Number(feature.properties.adcode) % 1009 % palette.length] ?? '#14384c',
        fillOpacity: road ? .1 : nationwide ? .9 : .78, lineJoin: 'round',
        interactive: Boolean(feature.properties.name)
      }),
      onEachFeature: (feature, layer) => {
        const { name, adcode, center, centroid } = feature.properties;
        if (!name) return;
        index.set(adcode, layer);
        layer.bindTooltip(esc(name), { className: 'province-tip', sticky: true, direction: 'top' });
        layer.on({
          click: () => nationwide ? selectProvince(adcode) : selectCity(feature),
          mouseover: () => layer.setStyle({ color: '#6df4d7', weight: 1.8, fillColor: '#287688' }),
          mouseout: () => boundary.resetStyle(layer)
        });
        const mobile = matchMedia('(max-width: 470px)').matches;
        const crowded = [110000,120000,310000,810000,820000,640000,500000];
        const position = centroid ?? center;
        if (position && nationwide && !road && !crowded.includes(adcode) &&
            (!mobile || [150000, 230000, 410000, 440000, 510000, 530000, 540000, 620000, 630000, 650000].includes(adcode))) {
          L.marker(flip(position), { interactive: false, keyboard: false, icon: L.divIcon({
            className: 'province-label', html: esc(provinceText[adcode] ?? name), iconSize: [64, 16], iconAnchor: [32, 8]
          }) }).addTo(labels);
        }
      }
    }).addTo(map);
    if (scope && index.has(scope)) index.get(scope).setStyle({ color: '#65e5d0', fillColor: '#21596b', weight: 2 });
  }

  async function selectCity(feature) {
    if (!activeProvince) return;
    paths.clearLayers();
    message('');
    const { adcode, name, level, childrenNum } = feature.properties;
    const current = ++ticket;
    if (index.has(adcode)) map.fitBounds(index.get(adcode).getBounds(), { padding: [25, 27], maxZoom: level === 'district' ? 13 : 10, animate: false });
    $('scope').textContent = name;
    onRegion({ code: adcode, province: activeProvince.properties.adcode, name });
    regionCard(feature, [], level === 'city' && childrenNum > 0);
    if (level !== 'city' || !childrenNum) return;
    try {
      const data = await readJson('/api/regions/' + adcode);
      if (current !== ticket) return;
      draw(data, false);
      regionCard(feature, data.features);
    } catch {
      if (current !== ticket) return;
      regionCard(feature);
      message('区县边界暂不可用。');
    }
  }

  async function selectProvince(code) {
    paths.clearLayers();
    const current = ++ticket;
    requested = code;
    message('');
    const province = provinces.get(code);
    activeProvince = province ?? null;
    $('province').value = province ? code : '';
    if (!province) {
      draw(geometry, true);
      map.fitBounds(mainlandView, { padding: [17, 17], animate: false });
      $('scope').textContent = '全国范围';
      $('region-card').hidden = true;
      onRegion(null);
      return;
    }
    const { name, center } = province.properties;
    draw(geometry, true, code);
    const selectedBounds = index.get(code)?.getBounds();
    if (code === 460000 && center) map.setView(flip(center), 7);
    else if (selectedBounds) map.fitBounds(selectedBounds, { padding: [28, 27], maxZoom: 10, animate: false });
    $('scope').textContent = name;
    onRegion({ code, province: code, name });
    regionCard(province, [], Boolean(province.properties.childrenNum));
    try {
      if (!byProvince.has(code)) byProvince.set(code, await readJson('/geo/' + code + '.json'));
      if (current !== ticket) return;
      const cityList = byProvince.get(code).features.filter(f => f.properties.adcode !== code && f.properties.name);
      if (cityList.length) draw({ type: 'FeatureCollection', features: cityList }, false);
      regionCard(province, cityList);
    } catch {
      if (current !== ticket) return;
      regionCard(province);
      message('城市或地区边界暂不可用。');
    }
  }

  $('province').addEventListener('change', event => selectProvince(Number(event.target.value) || national));
  $('zoom-in').onclick = () => map.zoomIn();
  $('zoom-out').onclick = () => map.zoomOut();
  $('reset-map').onclick = () => selectProvince(national);
  $('basemap').onclick = () => {
    road = !road;
    $('basemap').setAttribute('aria-pressed', road);
    $('scope-mode').textContent = road ? '道路底图' : '行政区划';
    if (road) roadTiles.addTo(map);
    else roadTiles.remove();
    if (!road) message('');
    draw(drawn.data, drawn.nationwide, drawn.scope);
  };
  function setEvents(events) {
    pins.clearLayers();
    markers.clear();
    const occupied = new Map();
    for (const event of events.filter(item => item.coordinates)) {
      const key = event.coordinates.join(',');
      if (!occupied.has(key)) occupied.set(key, []);
      occupied.get(key).push(event);
    }
    for (const group of occupied.values()) {
      for (const [index, event] of group.entries()) {
        const location = flip(event.coordinates);
        const angle = index * 2.4;
        const offset = index ? 5 + 3 * Math.sqrt(index) : 0;
        const marker = L.marker(location, {
          pane: 'mapPins', title: event.title, keyboard: false,
          icon: L.divIcon({ className: 'pin ' + event.kind, iconSize: [9, 9],
            iconAnchor: [4 - offset * Math.cos(angle), 4 - offset * Math.sin(angle)] })
        }).bindPopup('<strong>' + esc(event.title) + '</strong><p>' + esc(event.precision ?? event.location ?? types[event.kind]) +
          ' · ' + dateLabel(event.time) + '</p>' + link(event.url, event.source)).addTo(pins);
        markers.set(event.id, marker);
      }
    }
  }
  await selectProvince(national);
  return {
    setEvents,
    resize() {
      map.invalidateSize({ pan: false });
      if (requested === national && !map.getBounds().contains(mainlandView)) map.fitBounds(mainlandView, { padding: [17, 17], animate: false });
    },
    showEvent(event) {
      paths.clearLayers();
      map.setView(flip(event.coordinates), Math.max(map.getZoom(), 6), { animate: false });
      markers.get(event.id)?.openPopup();
    },
    showTrack(event, track) {
      paths.clearLayers();
      map.closePopup();
      const points = track.items.map(item => flip(item.coordinates));
      const trail = L.polyline(points, { color: '#cbb1ff', weight: 3, opacity: 0.9 }).addTo(paths);
      const last = track.items.at(-1);
      const endpoint = L.circleMarker(flip(last.coordinates), { color: '#f0ddff', fillColor: '#a789ff',
        fillOpacity: 1, radius: 6, pane: 'mapPins' }).addTo(paths);
      map.fitBounds(trail.getBounds(), { padding: [34, 38], maxZoom: 9, animate: false });
      endpoint.bindPopup('<strong>' + esc(event.title) + '</strong><p>' + dateLabel(last.time) + ' · ' +
        esc(last.strength ?? '路径记录') + (last.speed ? ' · 风速 ' + last.speed + ' 米/秒' : '') +
        (track.status === 'stale' ? ' · 历史缓存' : '') + '</p>' + link(track.url, track.source)).openPopup();
    }
  };
}
