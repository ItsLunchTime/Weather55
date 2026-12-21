/* Route Weather — NOAA/NWS forecasts along an OSRM driving route on an OpenStreetMap map. */
(() => {
  'use strict';

  const NWS = 'https://api.weather.gov';
  const OSRM = 'https://router.project-osrm.org';
  const NOMINATIM = 'https://nominatim.openstreetmap.org';
  // NWS coverage: US states plus territories.
  const COUNTRY_CODES = 'us,pr,vi,gu,as,mp';

  const MIN_SAMPLE_SECONDS = 30 * 60; // a forecast point at least every 30 min of driving…
  const MAX_SAMPLES = 24;              // …but never more than this many (NWS rate limits)
  const CONCURRENCY = 4;
  const MAX_DAYS_AHEAD = 7;

  const $ = (sel) => document.querySelector(sel);
  const els = {
    form: $('#route-form'), from: $('#from'), to: $('#to'), locate: $('#locate'), swap: $('#swap'),
    departTime: $('#depart-time'), departHint: $('#depart-hint'), go: $('#go'),
    status: $('#status'), summary: $('#summary'), alerts: $('#alerts'), timeline: $('#timeline'),
  };

  let units = 'F';
  let lastResult = null; // { route, samples, alerts, depart } — re-rendered when units change

  // ---------- Map ----------
  const map = L.map('map', { zoomControl: true, zoomSnap: 0.25 }).setView([39.5, -98.35], 4);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const markerLayer = L.layerGroup().addTo(map);
  const pickLayer = L.layerGroup().addTo(map);
  const markersByIndex = [];

  map.on('click', (e) => {
    const { lat, lng } = e.latlng;
    const div = document.createElement('div');
    div.className = 'map-pick';
    div.innerHTML = '<button type="button" data-t="from">Start here</button><button type="button" data-t="to">Go here</button>';
    const popup = L.popup().setLatLng(e.latlng).setContent(div).openOn(map);
    div.addEventListener('click', (ev) => {
      const target = ev.target.dataset.t;
      if (!target) return;
      setInputCoords(els[target], lat, lng, `${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      map.closePopup(popup);
      drawPickedPins();
    });
  });

  function drawPickedPins() {
    pickLayer.clearLayers();
    for (const [key, color] of [['from', 'var(--c-clear)'], ['to', 'var(--c-severe)']]) {
      const c = getInputCoords(els[key]);
      if (c) L.marker([c.lat, c.lon], { icon: pinIcon(color), interactive: false }).addTo(pickLayer);
    }
  }

  function pinIcon(color) {
    return L.divIcon({ className: '', html: `<div class="end-pin" style="background:${color}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] });
  }

  // ---------- Inputs ----------
  function setInputCoords(input, lat, lon, label) {
    input.value = label;
    input.dataset.lat = lat;
    input.dataset.lon = lon;
    input.dataset.label = label;
  }
  function getInputCoords(input) {
    if (input.dataset.lat && input.value === input.dataset.label) {
      return { lat: +input.dataset.lat, lon: +input.dataset.lon, label: input.dataset.label };
    }
    return null;
  }

  els.locate.addEventListener('click', () => {
    if (!navigator.geolocation) return showStatus('Geolocation is not available in this browser.', 'error');
    showStatus('Finding your location…', 'loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setInputCoords(els.from, pos.coords.latitude, pos.coords.longitude, 'My location');
        hideStatus();
        drawPickedPins();
        map.setView([pos.coords.latitude, pos.coords.longitude], 10);
      },
      (err) => showStatus(`Could not get your location: ${err.message}`, 'error'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });

  els.swap.addEventListener('click', () => {
    const a = { v: els.from.value, d: { ...els.from.dataset } };
    const b = { v: els.to.value, d: { ...els.to.dataset } };
    for (const [input, src] of [[els.from, b], [els.to, a]]) {
      input.value = src.v;
      delete input.dataset.lat; delete input.dataset.lon; delete input.dataset.label;
      Object.assign(input.dataset, src.d);
    }
    drawPickedPins();
  });

  document.querySelectorAll('input[name="when"]').forEach((r) => r.addEventListener('change', updateWhen));
  function updateWhen() {
    const later = document.querySelector('input[name="when"]:checked').value === 'later';
    els.departTime.hidden = !later;
    els.departHint.hidden = !later;
    els.departTime.required = later;
    if (later) {
      const now = new Date();
      els.departTime.min = toLocalInput(now);
      els.departTime.max = toLocalInput(new Date(now.getTime() + MAX_DAYS_AHEAD * 864e5));
      if (!els.departTime.value) {
        const next = new Date(now);
        next.setMinutes(0, 0, 0);
        next.setHours(next.getHours() + 1);
        els.departTime.value = toLocalInput(next);
      }
    }
  }
  function toLocalInput(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  document.querySelectorAll('input[name="units"]').forEach((r) => r.addEventListener('change', () => {
    units = document.querySelector('input[name="units"]:checked').value;
    try { localStorage.setItem('rw-units', units); } catch { /* ignore */ }
    if (lastResult) render(lastResult);
  }));
  try {
    const saved = localStorage.getItem('rw-units');
    if (saved === 'C' || saved === 'F') {
      units = saved;
      document.querySelector(`input[name="units"][value="${saved}"]`).checked = true;
    }
  } catch { /* ignore */ }

  // ---------- Status ----------
  function showStatus(msg, kind) {
    els.status.hidden = false;
    els.status.className = `status ${kind || ''}`;
    els.status.innerHTML = (kind === 'loading' ? '<span class="spinner"></span>' : '') + escapeHtml(msg);
  }
  function hideStatus() { els.status.hidden = true; }

  // ---------- Networking ----------
  class HttpError extends Error {
    constructor(status, msg) { super(msg); this.status = status; }
  }

  async function fetchJSON(url, { retries = 3 } = {}) {
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url);
        if (res.ok) return await res.json();
        let detail = '';
        try { detail = (await res.json()).detail || ''; } catch { /* ignore */ }
        lastErr = new HttpError(res.status, detail || `HTTP ${res.status}`);
        // NWS sometimes returns transient 5xx; retry those and 429s only.
        if (res.status < 500 && res.status !== 429) throw lastErr;
      } catch (err) {
        if (err instanceof HttpError && err.status < 500 && err.status !== 429) throw err;
        lastErr = err;
      }
      if (attempt < retries) await sleep(600 * 2 ** attempt);
    }
    throw lastErr;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function mapLimit(items, limit, fn) {
    const out = new Array(items.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    });
    await Promise.all(workers);
    return out;
  }

  // ---------- Geocoding (Nominatim) ----------
  async function geocode(input) {
    const picked = getInputCoords(input);
    if (picked) return picked;
    const q = input.value.trim();
    const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) return { lat: +m[1], lon: +m[2], label: q };
    const url = `${NOMINATIM}/search?format=jsonv2&limit=1&addressdetails=1&countrycodes=${COUNTRY_CODES}&q=${encodeURIComponent(q)}`;
    const results = await fetchJSON(url, { retries: 1 });
    if (!results.length) throw new Error(`Couldn't find “${q}”. Try a more specific US address or city, state.`);
    const r = results[0];
    return { lat: +r.lat, lon: +r.lon, label: placeLabel(r) };
  }
  function placeLabel(r) {
    const state = r.address?.state;
    if (r.name && state && r.name !== state) return `${r.name}, ${state}`;
    return r.display_name.split(',').slice(0, 3).join(',').trim();
  }

  // ---------- Routing (OSRM) ----------
  async function getRoute(a, b) {
    const url = `${OSRM}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}` +
      '?overview=full&geometries=geojson&annotations=duration';
    const data = await fetchJSON(url, { retries: 2 }).catch((err) => {
      throw new Error(`Routing service error: ${err.message}`);
    });
    if (data.code !== 'Ok' || !data.routes?.length) throw new Error('No driving route found between those places.');
    const r = data.routes[0];
    const coords = r.geometry.coordinates.map(([lon, lat]) => [lat, lon]);

    // Cumulative travel time (s) and distance (m) to every vertex.
    const dist = [0];
    for (let i = 1; i < coords.length; i++) dist.push(dist[i - 1] + haversine(coords[i - 1], coords[i]));
    const segDur = r.legs[0]?.annotation?.duration;
    const time = [0];
    if (segDur && segDur.length === coords.length - 1) {
      for (let i = 0; i < segDur.length; i++) time.push(time[i] + segDur[i]);
    } else {
      const total = dist[dist.length - 1] || 1;
      for (let i = 1; i < coords.length; i++) time.push((dist[i] / total) * r.duration);
    }
    return { coords, dist, time, duration: r.duration, distance: r.distance };
  }

  function haversine([lat1, lon1], [lat2, lon2]) {
    const R = 6371000, toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad, dLon = (lon2 - lon1) * toRad;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  }

  // Points spaced evenly in driving time along the route, always including start and end.
  function sampleRoute(route) {
    const total = route.time[route.time.length - 1];
    const step = Math.max(MIN_SAMPLE_SECONDS, total / (MAX_SAMPLES - 1));
    const targets = [];
    for (let t = 0; t < total - step * 0.4; t += step) targets.push(t);
    targets.push(total);

    const samples = [];
    let j = 0;
    for (const t of targets) {
      while (j < route.time.length - 2 && route.time[j + 1] < t) j++;
      const t0 = route.time[j], t1 = route.time[j + 1] ?? t0;
      const f = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 0;
      const a = route.coords[j], b = route.coords[j + 1] ?? a;
      samples.push({
        lat: a[0] + (b[0] - a[0]) * f,
        lon: a[1] + (b[1] - a[1]) * f,
        offset: t,
        distance: route.dist[j] + ((route.dist[j + 1] ?? route.dist[j]) - route.dist[j]) * f,
        vertex: j,
      });
    }
    return samples;
  }

  // ---------- Weather (NWS) ----------
  const pointCache = new Map();
  const forecastCache = new Map();

  function nwsPoint(lat, lon) {
    const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
    if (!pointCache.has(key)) {
      const p = fetchJSON(`${NWS}/points/${key}`);
      p.catch(() => pointCache.delete(key));
      pointCache.set(key, p);
    }
    return pointCache.get(key);
  }
  function nwsForecast(url) {
    if (!forecastCache.has(url)) {
      const p = fetchJSON(url);
      p.catch(() => forecastCache.delete(url));
      forecastCache.set(url, p);
    }
    return forecastCache.get(url);
  }

  function findPeriod(periods, when) {
    const t = when.getTime();
    return periods.find((p) => new Date(p.startTime).getTime() <= t && t < new Date(p.endTime).getTime());
  }

  async function weatherFor(sample, eta) {
    let point;
    try {
      point = await nwsPoint(sample.lat, sample.lon);
    } catch (err) {
      if (err.status === 404) return { error: 'Outside NOAA forecast coverage' };
      return { error: 'NOAA point lookup failed' };
    }
    const props = point.properties;
    const rel = props.relativeLocation?.properties;
    const place = rel ? `${rel.city}, ${rel.state}` : '';

    let period = null, kind = 'hourly';
    try {
      const hourly = await nwsForecast(props.forecastHourly);
      period = findPeriod(hourly.properties.periods, eta);
    } catch { /* fall back below */ }
    if (!period) {
      try {
        const daily = await nwsForecast(props.forecast);
        period = findPeriod(daily.properties.periods, eta);
        kind = 'period';
      } catch { /* ignore */ }
    }
    if (!period) return { place, error: 'No forecast for that time (too far ahead?)' };
    return { place, period, kind };
  }

  async function alertsFor(sample) {
    try {
      const data = await fetchJSON(`${NWS}/alerts/active?point=${sample.lat.toFixed(4)},${sample.lon.toFixed(4)}`, { retries: 1 });
      return data.features || [];
    } catch {
      return [];
    }
  }

  // ---------- Classification & formatting ----------
  function classify(wx) {
    if (!wx || wx.error) return { key: 'unknown', color: 'var(--c-unknown)', score: -1 };
    const f = wx.period.shortForecast.toLowerCase();
    const pop = wx.period.probabilityOfPrecipitation?.value ?? 0;
    if (/thunder|tornado|hurricane|tropical storm|blizzard/.test(f)) return { key: 'severe', color: 'var(--c-severe)', score: 5 };
    if (/snow|sleet|ice|freezing|flurr|wintry/.test(f) && pop >= 30) return { key: 'snow', color: 'var(--c-snow)', score: 4 };
    if (/rain|shower|drizzle/.test(f) && pop >= 50) return { key: 'wet', color: 'var(--c-wet)', score: 3 };
    if (pop >= 20 || /snow|rain|shower|drizzle|sleet|flurr/.test(f)) return { key: 'light', color: 'var(--c-light)', score: 2 };
    if (/fog|haze|smoke|dust/.test(f)) return { key: 'fog', color: 'var(--c-fog)', score: 1 };
    return { key: 'clear', color: 'var(--c-clear)', score: 0 };
  }

  function emojiFor(period) {
    if (!period) return '❔';
    const f = period.shortForecast.toLowerCase();
    const day = period.isDaytime;
    if (/tornado/.test(f)) return '🌪️';
    if (/thunder/.test(f)) return '⛈️';
    if (/blizzard|snow|flurr/.test(f)) return '🌨️';
    if (/sleet|freezing|ice|wintry/.test(f)) return '🧊';
    if (/rain|shower|drizzle/.test(f)) return /chance|slight|isolated|scattered/.test(f) ? (day ? '🌦️' : '🌧️') : '🌧️';
    if (/fog|haze|smoke|dust/.test(f)) return '🌫️';
    if (/wind|breezy|blustery/.test(f)) return '💨';
    if (/mostly cloudy|cloudy|overcast/.test(f)) return '☁️';
    if (/partly|mostly sunny|partly cloudy|mostly clear/.test(f)) return day ? '⛅' : '☁️';
    if (/sunny|clear|fair/.test(f)) return day ? '☀️' : '🌙';
    return day ? '🌤️' : '🌙';
  }

  function fmtTemp(period) {
    if (!period || period.temperature == null) return '–';
    let t = period.temperature;
    const u = period.temperatureUnit || 'F';
    if (units === 'C' && u === 'F') t = (t - 32) * 5 / 9;
    if (units === 'F' && u === 'C') t = t * 9 / 5 + 32;
    return `${Math.round(t)}°`;
  }

  function fmtWind(period) {
    if (!period?.windSpeed) return '';
    let s = period.windSpeed;
    if (units === 'C') s = s.replace(/\d+/g, (n) => Math.round(n * 1.609)).replace(/mph/g, 'km/h');
    return `${period.windDirection || ''} ${s}`.trim();
  }

  function fmtDist(m) {
    return units === 'C' ? `${Math.round(m / 1000)} km` : `${Math.round(m / 1609.344)} mi`;
  }
  function fmtDuration(sec) {
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return h ? `${h} h ${m} min` : `${m} min`;
  }
  function fmtTime(d, ref) {
    const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const sameDay = ref && d.toDateString() === ref.toDateString();
    return { time, day: sameDay ? '' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) };
  }
  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---------- Main flow ----------
  els.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const later = document.querySelector('input[name="when"]:checked').value === 'later';
    let depart = new Date();
    if (later) {
      if (!els.departTime.value) return showStatus('Pick a departure time.', 'error');
      depart = new Date(els.departTime.value);
      const diff = depart.getTime() - Date.now();
      if (diff < -15 * 60e3) return showStatus('That departure time is in the past.', 'error');
      if (diff > MAX_DAYS_AHEAD * 864e5) return showStatus(`NOAA forecasts only extend about ${MAX_DAYS_AHEAD} days ahead.`, 'error');
    }

    els.go.disabled = true;
    try {
      showStatus('Looking up places…', 'loading');
      const from = await geocode(els.from);
      const to = await geocode(els.to);

      showStatus('Calculating route…', 'loading');
      const route = await getRoute(from, to);
      const samples = sampleRoute(route);

      clearResults();
      drawRoute(route, samples, null);

      let done = 0;
      const progress = () => showStatus(`Fetching NOAA forecasts… ${done}/${samples.length}`, 'loading');
      progress();
      const weather = await mapLimit(samples, CONCURRENCY, async (s) => {
        const eta = new Date(depart.getTime() + s.offset * 1000);
        const [wx, alerts] = await Promise.all([weatherFor(s, eta), alertsFor(s)]);
        done++;
        progress();
        return { ...s, eta, wx, alerts };
      });

      lastResult = { from, to, route, samples: weather, depart };
      render(lastResult);
      const failed = weather.filter((w) => w.wx.error).length;
      if (failed === weather.length) {
        showStatus('No NOAA forecasts were available for this route. NOAA covers only the US and its territories.', 'error');
      } else if (failed) {
        showStatus(`${failed} of ${weather.length} points had no NOAA forecast (shown in gray).`, '');
      } else {
        hideStatus();
      }
    } catch (err) {
      console.error(err);
      showStatus(err.message || 'Something went wrong.', 'error');
    } finally {
      els.go.disabled = false;
    }
  });

  function clearResults() {
    routeLayer.clearLayers();
    markerLayer.clearLayers();
    pickLayer.clearLayers();
    markersByIndex.length = 0;
    els.summary.hidden = true;
    els.alerts.hidden = true;
    els.timeline.innerHTML = '';
  }

  function drawRoute(route, samples, classes) {
    routeLayer.clearLayers();
    // Casing underneath for contrast.
    L.polyline(route.coords, { color: '#0b1a2e', weight: 9, opacity: 0.35 }).addTo(routeLayer);
    if (!classes) {
      L.polyline(route.coords, { color: '#2c6bc4', weight: 5 }).addTo(routeLayer);
    } else {
      // Colour each stretch by the forecast at the nearest sample point.
      for (let i = 0; i < samples.length; i++) {
        const startV = i === 0 ? 0 : Math.floor((samples[i - 1].vertex + samples[i].vertex) / 2);
        const endV = i === samples.length - 1 ? route.coords.length - 1 : Math.floor((samples[i].vertex + samples[i + 1].vertex) / 2) + 1;
        const seg = route.coords.slice(startV, endV + 1);
        if (seg.length > 1) {
          L.polyline(seg, { color: cssVar(classes[i].color), weight: 6, opacity: 0.95 }).addTo(routeLayer);
        }
      }
    }
    const first = route.coords[0], last = route.coords[route.coords.length - 1];
    L.marker(first, { icon: pinIcon('var(--c-clear)'), interactive: false }).addTo(routeLayer);
    L.marker(last, { icon: pinIcon('var(--c-severe)'), interactive: false }).addTo(routeLayer);
    map.fitBounds(L.latLngBounds(route.coords), { padding: [30, 30] });
  }

  function cssVar(v) {
    const m = /^var\((--[\w-]+)\)$/.exec(v);
    return m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() : v;
  }

  function render(result) {
    const { route, samples, depart, from, to } = result;
    const classes = samples.map((s) => classify(s.wx));
    drawRoute(route, samples, classes);

    // Markers
    markerLayer.clearLayers();
    markersByIndex.length = 0;
    samples.forEach((s, i) => {
      const c = classes[i];
      const p = s.wx.period;
      const html = `<div class="wx-marker" style="border-color:${c.color}"><span class="e">${emojiFor(p)}</span>${p ? fmtTemp(p) : ''}</div>`;
      const marker = L.marker([s.lat, s.lon], {
        icon: L.divIcon({ className: '', html, iconSize: null, iconAnchor: [22, 12] }),
        riseOnHover: true,
      }).bindPopup(popupHtml(s, depart));
      marker.on('click', () => highlightStop(i));
      marker.addTo(markerLayer);
      markersByIndex[i] = marker;
    });
    declutter();

    // Summary
    const arrival = new Date(depart.getTime() + route.duration * 1000);
    const dep = fmtTime(depart, new Date()), arr = fmtTime(arrival, depart);
    const valid = samples.filter((s) => s.wx.period);
    const temps = valid.map((s) => s.wx.period.temperature);
    const worstIdx = classes.reduce((best, c, i) => (c.score > classes[best].score ? i : best), 0);
    const worst = classes[worstIdx];
    const maxPop = Math.max(0, ...valid.map((s) => s.wx.period.probabilityOfPrecipitation?.value ?? 0));
    let verdict;
    if (!valid.length) verdict = 'No forecast data available for this route.';
    else if (worst.score <= 1) verdict = `Looks good — no significant precipitation expected (max ${maxPop}% chance).`;
    else {
      const ws = samples[worstIdx];
      const t = fmtTime(ws.eta, depart);
      verdict = `<b>Heads up:</b> ${escapeHtml(ws.wx.period.shortForecast)} near ${escapeHtml(ws.wx.place || 'the route')} around ${t.time}${t.day ? ` ${t.day}` : ''}.`;
    }
    const tempRange = temps.length
      ? `${fmtTemp({ temperature: Math.min(...temps), temperatureUnit: valid[0].wx.period.temperatureUnit })}–${fmtTemp({ temperature: Math.max(...temps), temperatureUnit: valid[0].wx.period.temperatureUnit })}`
      : '–';
    els.summary.innerHTML = `
      <h2>${escapeHtml(from.label)} → ${escapeHtml(to.label)}</h2>
      <div class="stats">
        <div class="stat"><b>${fmtDist(route.distance)}</b><small>distance</small></div>
        <div class="stat"><b>${fmtDuration(route.duration)}</b><small>drive time</small></div>
        <div class="stat"><b>${tempRange}</b><small>temps</small></div>
      </div>
      <div class="hint">Depart ${dep.time}${dep.day ? ` ${dep.day}` : ''} · Arrive ${arr.time}${arr.day ? ` ${arr.day}` : ''}</div>
      <p class="verdict">${verdict}</p>
      <div class="strip" title="Conditions along the route">${classes.map((c) => `<i style="background:${c.color}"></i>`).join('')}</div>`;
    els.summary.hidden = false;

    renderAlerts(samples, depart);

    // Timeline
    els.timeline.innerHTML = '';
    samples.forEach((s, i) => {
      const li = document.createElement('li');
      const p = s.wx.period;
      const t = fmtTime(s.eta, depart);
      li.className = `stop${s.wx.error ? ' error' : ''}`;
      li.style.borderLeftColor = classes[i].color;
      li.tabIndex = 0;
      const label = i === 0 ? 'Start' : i === samples.length - 1 ? 'Arrive' : `+${fmtDuration(s.offset)}`;
      const meta = p ? [
        p.probabilityOfPrecipitation?.value != null ? `💧 ${p.probabilityOfPrecipitation.value}%` : '',
        fmtWind(p) ? `💨 ${fmtWind(p)}` : '',
        fmtDist(s.distance),
        s.wx.kind === 'period' ? `(${p.name} forecast)` : '',
      ].filter(Boolean).join(' · ') : fmtDist(s.distance);
      li.innerHTML = `
        <div class="time">${t.time}<small>${escapeHtml(t.day || label)}</small></div>
        <div class="emoji">${emojiFor(p)}</div>
        <div class="desc">
          <div class="place">${escapeHtml(s.wx.place || `${s.lat.toFixed(3)}, ${s.lon.toFixed(3)}`)}</div>
          <div class="fc">${escapeHtml(p ? p.shortForecast : s.wx.error)}</div>
          <div class="meta">${escapeHtml(meta)}</div>
        </div>
        <div class="temp">${p ? fmtTemp(p) : ''}</div>`;
      const open = () => {
        map.setView([s.lat, s.lon], Math.max(map.getZoom(), 9));
        if (!markerLayer.hasLayer(markersByIndex[i])) markerLayer.addLayer(markersByIndex[i]);
        markersByIndex[i].openPopup();
        if (window.matchMedia('(max-width: 760px)').matches) document.querySelector('.map-wrap').scrollIntoView({ behavior: 'smooth' });
      };
      li.addEventListener('click', open);
      li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } });
      els.timeline.appendChild(li);
    });
  }

  // Hide markers that would overlap a neighbour at the current zoom (start and end always stay).
  const MIN_MARKER_GAP_PX = 56;
  function declutter() {
    const n = markersByIndex.length;
    if (!n) return;
    const kept = [];
    const order = [0, n - 1, ...Array.from({ length: Math.max(0, n - 2) }, (_, k) => k + 1)];
    const visible = new Set();
    for (const i of order) {
      const pt = map.latLngToContainerPoint(markersByIndex[i].getLatLng());
      if (i === 0 || i === n - 1 || kept.every((q) => q.distanceTo(pt) >= MIN_MARKER_GAP_PX)) {
        kept.push(pt);
        visible.add(i);
      }
    }
    markersByIndex.forEach((m, i) => {
      if (visible.has(i)) { if (!markerLayer.hasLayer(m)) markerLayer.addLayer(m); }
      else if (markerLayer.hasLayer(m) && !m.isPopupOpen()) markerLayer.removeLayer(m);
    });
  }
  map.on('zoomend', declutter);

  function highlightStop(i) {
    const li = els.timeline.children[i];
    if (!li) return;
    if (!window.matchMedia('(max-width: 760px)').matches) li.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    li.animate([{ background: 'rgba(44,107,196,.18)' }, { background: '' }], { duration: 1200 });
  }

  function popupHtml(s, depart) {
    const p = s.wx.period;
    const t = fmtTime(s.eta, depart);
    if (!p) {
      return `<div class="popup-wx"><h3>${escapeHtml(s.wx.place || 'Route point')}</h3>${t.time} ${escapeHtml(t.day)}<br><i>${escapeHtml(s.wx.error)}</i></div>`;
    }
    const rh = p.relativeHumidity?.value;
    const dew = p.dewpoint?.value;
    const dewTxt = dew != null ? fmtTemp({ temperature: dew, temperatureUnit: 'C' }) : null;
    return `<div class="popup-wx">
      <h3>${escapeHtml(s.wx.place || 'Route point')}</h3>
      <div>ETA ${t.time} ${escapeHtml(t.day)}</div>
      <div><span class="big">${emojiFor(p)} ${fmtTemp(p)}</span></div>
      <div><b>${escapeHtml(p.shortForecast)}</b></div>
      ${p.probabilityOfPrecipitation?.value != null ? `<div>Precip chance: ${p.probabilityOfPrecipitation.value}%</div>` : ''}
      ${p.windSpeed ? `<div>Wind: ${escapeHtml(fmtWind(p))}</div>` : ''}
      ${rh != null ? `<div>Humidity: ${rh}%</div>` : ''}
      ${dewTxt ? `<div>Dew point: ${dewTxt}</div>` : ''}
      ${p.detailedForecast ? `<div style="margin-top:4px">${escapeHtml(p.detailedForecast)}</div>` : ''}
      ${s.wx.kind === 'period' ? `<div style="margin-top:4px;color:#667">${escapeHtml(p.name)} forecast (hourly not available that far out)</div>` : ''}
    </div>`;
  }

  function renderAlerts(samples, depart) {
    const byId = new Map();
    samples.forEach((s) => {
      for (const f of s.alerts || []) {
        const a = f.properties;
        // Only alerts in effect while we pass through.
        const start = new Date(a.onset || a.effective).getTime();
        const end = new Date(a.ends || a.expires).getTime();
        const t = s.eta.getTime();
        if ((start && t < start - 3600e3) || (end && t > end)) continue;
        const key = `${a.event}|${a.ends || a.expires}`;
        if (!byId.has(key)) byId.set(key, { a, places: new Set() });
        byId.get(key).places.add(s.wx.place || 'route');
      }
    });
    if (!byId.size) { els.alerts.hidden = true; els.alerts.innerHTML = ''; return; }
    const sevRank = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
    const list = [...byId.values()].sort((x, y) => (sevRank[x.a.severity] ?? 5) - (sevRank[y.a.severity] ?? 5));
    els.alerts.innerHTML = list.map(({ a, places }) => {
      const until = a.ends || a.expires;
      const untilTxt = until ? fmtTime(new Date(until), depart) : null;
      return `<details class="alert">
        <summary>⚠️ ${escapeHtml(a.event)}${untilTxt ? ` until ${untilTxt.time}${untilTxt.day ? ` ${untilTxt.day}` : ''}` : ''}</summary>
        <div class="where">Affects: ${escapeHtml([...places].join(' · '))}</div>
        <p>${escapeHtml(a.headline || '')}</p>
        ${a.description ? `<p>${escapeHtml(a.description)}</p>` : ''}
        ${a.instruction ? `<p><b>Instructions:</b> ${escapeHtml(a.instruction)}</p>` : ''}
      </details>`;
    }).join('');
    els.alerts.hidden = false;
  }

  updateWhen();
})();
