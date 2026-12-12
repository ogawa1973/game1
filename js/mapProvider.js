/**
 * 地図プロバイダ抽象化レイヤー
 * OpenStreetMap (Leaflet + Nominatim + OSRM) と Google Maps API を統一インターフェースで扱う
 */

/**
 * 2点間の距離をメートルで計算 (Haversine公式)
 */
export function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * ポリライン座標列を一定間隔(stepMeters)のポイント列にリサンプリングする
 */
export function resampleRoutePoints(points, stepMeters = 18) {
  if (!points || points.length === 0) return [];
  if (points.length === 1) return [points[0]];

  const resampled = [{ ...points[0], distFromStart: 0 }];
  let totalDist = 0;
  let carry = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const segLen = haversineDistance(p1.lat, p1.lng, p2.lat, p2.lng);
    if (segLen < 0.5) continue;

    let offset = stepMeters - carry;
    while (offset <= segLen) {
      const ratio = offset / segLen;
      const lat = p1.lat + (p2.lat - p1.lat) * ratio;
      const lng = p1.lng + (p2.lng - p1.lng) * ratio;
      totalDist += stepMeters;
      resampled.push({ lat, lng, distFromStart: Math.round(totalDist) });
      offset += stepMeters;
    }
    carry = segLen - (offset - stepMeters);
  }

  const last = points[points.length - 1];
  const lastResampled = resampled[resampled.length - 1];
  const tailDist = haversineDistance(lastResampled.lat, lastResampled.lng, last.lat, last.lng);
  if (tailDist > 2) {
    totalDist += tailDist;
    resampled.push({ ...last, distFromStart: Math.round(totalDist) });
  }
  return resampled;
}

/**
 * 共通フォールバック: API失敗時に2点間を直線補間してルート生成
 */
function buildFallbackRoute(start, end) {
  const dist = Math.max(100, haversineDistance(start.lat, start.lng, end.lat, end.lng));
  const steps = Math.max(10, Math.min(80, Math.round(dist / 20)));
  const raw = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    raw.push({
      lat: start.lat + (end.lat - start.lat) * t,
      lng: start.lng + (end.lng - start.lng) * t,
    });
  }
  return {
    points: resampleRoutePoints(raw, 18),
    totalDistance: Math.round(dist),
    isFallback: true,
  };
}

/**
 * OpenStreetMap + Leaflet + Nominatim + OSRM プロバイダ
 */
export class OSMProvider {
  constructor() {
    this.map = null;
    this.heroMarker = null;
    this.routeLine = null;
    this.walkedLine = null;
    this.markers = [];
  }

  async geocode(query) {
    const trimmed = query.trim();
    // "lat,lng" 形式の直接入力にも対応
    const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      return {
        lat: parseFloat(coordMatch[1]),
        lng: parseFloat(coordMatch[2]),
        label: trimmed,
      };
    }

    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&accept-language=ja&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error('位置検索に失敗しました');
    const data = await res.json();
    if (!data || data.length === 0) {
      throw new Error(`「${trimmed}」が見つかりませんでした。駅名や住所を変えてみてください。`);
    }
    return {
      lat: parseFloat(data[0].lat),
      lng: parseFloat(data[0].lon),
      label: data[0].display_name.split(',')[0],
    };
  }

  async getWalkingRoute(start, end) {
    try {
      const url = `https://router.project-osrm.org/route/v1/foot/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      if (!res.ok) throw new Error('OSRM error');
      const data = await res.json();
      if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
        return buildFallbackRoute(start, end);
      }
      const route = data.routes[0];
      const rawPoints = route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
      const points = resampleRoutePoints(rawPoints, 18);
      return {
        points,
        totalDistance: Math.round(route.distance),
        isFallback: false,
      };
    } catch {
      return buildFallbackRoute(start, end);
    }
  }

  initMap(containerEl, routePoints, startLabel, endLabel, spots = []) {
    this.destroy();
    const L = window.L;
    const startPt = routePoints[0];

    this.map = L.map(containerEl, {
      zoomControl: false,
      attributionControl: true,
    }).setView([startPt.lat, startPt.lng], 17);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
      className: 'rpg-map-tiles',
    }).addTo(this.map);

    const latLngs = routePoints.map((p) => [p.lat, p.lng]);
    this.routeLine = L.polyline(latLngs, {
      color: '#4dabf7',
      weight: 6,
      opacity: 0.7,
      dashArray: '8, 8',
    }).addTo(this.map);

    this.walkedLine = L.polyline([latLngs[0]], {
      color: '#ffd43b',
      weight: 6,
      opacity: 0.95,
    }).addTo(this.map);

    const makeIcon = (emoji, cls = '') =>
      L.divIcon({
        className: `rpg-map-pin ${cls}`,
        html: `<div class="pin-inner">${emoji}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

    const endPt = routePoints[routePoints.length - 1];
    this.markers.push(
      L.marker([startPt.lat, startPt.lng], { icon: makeIcon('🚉', 'pin-start') })
        .bindPopup(`出発: ${startLabel}`)
        .addTo(this.map)
    );
    this.markers.push(
      L.marker([endPt.lat, endPt.lng], { icon: makeIcon('🏠', 'pin-goal') })
        .bindPopup(`ゴール: ${endLabel}`)
        .addTo(this.map)
    );

    spots.forEach((spot) => {
      const pt = routePoints[spot.stepIndex];
      if (!pt) return;
      this.markers.push(
        L.marker([pt.lat, pt.lng], { icon: makeIcon(spot.icon, 'pin-spot') })
          .bindPopup(spot.title)
          .addTo(this.map)
      );
    });

    this.heroMarker = L.marker([startPt.lat, startPt.lng], {
      icon: makeIcon('🧙', 'pin-hero'),
      zIndexOffset: 1000,
    }).addTo(this.map);

    setTimeout(() => this.map && this.map.invalidateSize(), 150);
  }

  updateHeroPosition(routePoints, stepIndex) {
    if (!this.map || !this.heroMarker || !routePoints[stepIndex]) return;
    const pt = routePoints[stepIndex];
    this.heroMarker.setLatLng([pt.lat, pt.lng]);
    const walked = routePoints.slice(0, stepIndex + 1).map((p) => [p.lat, p.lng]);
    this.walkedLine.setLatLngs(walked);
    this.map.panTo([pt.lat, pt.lng], { animate: true, duration: 0.35 });
  }

  panToHero(routePoints, stepIndex) {
    if (!this.map || !routePoints[stepIndex]) return;
    const pt = routePoints[stepIndex];
    this.map.setView([pt.lat, pt.lng], 17, { animate: true });
  }

  destroy() {
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
    this.markers = [];
    this.heroMarker = null;
    this.routeLine = null;
    this.walkedLine = null;
  }
}

/**
 * Google Maps API プロバイダ（APIキー設定時に利用）
 */
export class GoogleMapsProvider {
  constructor(apiKey) {
    this.apiKey = apiKey;
    this.map = null;
    this.heroMarker = null;
    this.walkedLine = null;
    this.markers = [];
  }

  async ensureLoaded() {
    if (window.google && window.google.maps) return;
    if (!this.apiKey) throw new Error('Google Maps APIキーが入力されていません');

    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(this.apiKey)}`;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('Google Maps APIの読み込みに失敗しました'));
      document.head.appendChild(script);
    });
  }

  async geocode(query) {
    await this.ensureLoaded();
    const trimmed = query.trim();
    const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      return { lat: parseFloat(coordMatch[1]), lng: parseFloat(coordMatch[2]), label: trimmed };
    }

    const geocoder = new window.google.maps.Geocoder();
    return new Promise((resolve, reject) => {
      geocoder.geocode({ address: trimmed, region: 'JP' }, (results, status) => {
        if (status === 'OK' && results[0]) {
          const loc = results[0].geometry.location;
          resolve({ lat: loc.lat(), lng: loc.lng(), label: trimmed });
        } else {
          reject(new Error(`Google Mapsで「${trimmed}」が見つかりませんでした (${status})`));
        }
      });
    });
  }

  async getWalkingRoute(start, end) {
    await this.ensureLoaded();
    const service = new window.google.maps.DirectionsService();
    return new Promise((resolve) => {
      service.route(
        {
          origin: { lat: start.lat, lng: start.lng },
          destination: { lat: end.lat, lng: end.lng },
          travelMode: window.google.maps.TravelMode.WALKING,
        },
        (result, status) => {
          if (status === 'OK' && result.routes[0]) {
            const path = result.routes[0].overview_path.map((p) => ({ lat: p.lat(), lng: p.lng() }));
            const leg = result.routes[0].legs[0];
            resolve({
              points: resampleRoutePoints(path, 18),
              totalDistance: leg?.distance?.value || Math.round(haversineDistance(start.lat, start.lng, end.lat, end.lng)),
              isFallback: false,
            });
          } else {
            resolve(buildFallbackRoute(start, end));
          }
        }
      );
    });
  }

  initMap(containerEl, routePoints, startLabel, endLabel, spots = []) {
    this.destroy();
    const gm = window.google.maps;
    const startPt = routePoints[0];

    this.map = new gm.Map(containerEl, {
      center: { lat: startPt.lat, lng: startPt.lng },
      zoom: 17,
      disableDefaultUI: true,
      styles: [
        { elementType: 'geometry', stylers: [{ color: '#1d2c4d' }] },
        { elementType: 'labels.text.fill', stylers: [{ color: '#8ec3b9' }] },
        { elementType: 'labels.text.stroke', stylers: [{ color: '#1a3646' }] },
        { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#304a7d' }] },
      ],
    });

    new gm.Polyline({
      path: routePoints,
      geodesic: true,
      strokeColor: '#4dabf7',
      strokeOpacity: 0.7,
      strokeWeight: 6,
      map: this.map,
    });

    this.walkedLine = new gm.Polyline({
      path: [routePoints[0]],
      geodesic: true,
      strokeColor: '#ffd43b',
      strokeOpacity: 0.95,
      strokeWeight: 6,
      map: this.map,
    });

    const endPt = routePoints[routePoints.length - 1];
    this.markers.push(new gm.Marker({ position: startPt, map: this.map, label: '駅', title: startLabel }));
    this.markers.push(new gm.Marker({ position: endPt, map: this.map, label: '家', title: endLabel }));

    spots.forEach((spot) => {
      const pt = routePoints[spot.stepIndex];
      if (pt) {
        this.markers.push(new gm.Marker({ position: pt, map: this.map, label: spot.icon, title: spot.title }));
      }
    });

    this.heroMarker = new gm.Marker({
      position: startPt,
      map: this.map,
      label: '勇',
      zIndex: 999,
    });
  }

  updateHeroPosition(routePoints, stepIndex) {
    if (!this.map || !this.heroMarker || !routePoints[stepIndex]) return;
    const pt = routePoints[stepIndex];
    this.heroMarker.setPosition(pt);
    this.walkedLine.setPath(routePoints.slice(0, stepIndex + 1));
    this.map.panTo(pt);
  }

  panToHero(routePoints, stepIndex) {
    if (!this.map || !routePoints[stepIndex]) return;
    this.map.setCenter(routePoints[stepIndex]);
    this.map.setZoom(17);
  }

  destroy() {
    this.markers.forEach((m) => m.setMap(null));
    this.markers = [];
    if (this.heroMarker) this.heroMarker.setMap(null);
    this.heroMarker = null;
    this.walkedLine = null;
    this.map = null;
  }
}

export function createMapProvider(mode, apiKey = '') {
  if (mode === 'google') {
    return new GoogleMapsProvider(apiKey);
  }
  return new OSMProvider();
}
