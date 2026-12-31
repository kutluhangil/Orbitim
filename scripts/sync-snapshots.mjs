#!/usr/bin/env node
/**
 * Builds static NASA / JPL / IPAC data snapshots under `public/data/*.json`
 * so Orbitim runs cleanly on GitHub Pages without serverless proxy functions.
 *
 * CORS-open APIs (`images-api.nasa.gov`, `eonet.gsfc.nasa.gov`,
 * `cmr.earthdata.nasa.gov`, `epic.gsfc.nasa.gov`, `api.nasa.gov/DONKI`) are
 * fetched live by the browser first and fall back to these snapshots; CORS-closed
 * archives (`ssd.jpl.nasa.gov`, `ssd-api.jpl.nasa.gov`, `pds.nasa.gov`,
 * `exoplanetarchive.ipac.caltech.edu`, `ned.ipac.caltech.edu`) are served directly
 * from these normalized snapshots, refreshed on deploy and daily via GitHub Actions.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const REQUEST_TIMEOUT_MS = 25000;

async function loadLocalEnvKey(keyName) {
  if (process.env[keyName]) return process.env[keyName];
  try {
    const raw = await fs.readFile(path.join(ROOT, 'deploy', '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const k = trimmed.slice(0, eq).trim();
      if (k !== keyName) continue;
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (v) return v;
    }
  } catch {
    // Optional local env file.
  }
  return '';
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readExistingJson(filename) {
  try {
    const raw = await fs.readFile(path.join(DATA_DIR, filename), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeSnapshot(filename, payload, { minify = false } = {}) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const serialized = minify ? JSON.stringify(payload) : `${JSON.stringify(payload, null, 2)}\n`;
  await fs.writeFile(path.join(DATA_DIR, filename), serialized, 'utf8');
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// 1. JPL CNEOS Near-Earth Close Approaches
// ---------------------------------------------------------------------------
async function syncNearApproaches() {
  const url = new URL('https://ssd-api.jpl.nasa.gov/cad.api');
  for (const [key, value] of Object.entries({
    'date-min': 'now',
    'date-max': '+365',
    'dist-max': '0.05',
    sort: 'date',
    limit: '6',
    diameter: 'true',
    fullname: 'true'
  })) {
    url.searchParams.set(key, value);
  }

  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`CNEOS CAD HTTP ${res.status}`);
  const payload = await res.json();
  if (!Array.isArray(payload.fields) || !Array.isArray(payload.data)) {
    throw new Error('CNEOS CAD missing fields/data.');
  }
  const idx = (field) => {
    const i = payload.fields.indexOf(field);
    if (i === -1) throw new Error(`Missing CAD field ${field}`);
    return i;
  };
  const iCd = idx('cd');
  const iDist = idx('dist');
  const iVrel = idx('v_rel');
  const iDia = idx('diameter');
  const iName = idx('fullname');

  const approaches = payload.data.map((row) => ({
    at: row[iCd],
    distanceAu: Number(row[iDist]),
    velocityKmS: Number(row[iVrel]),
    diameterKm: row[iDia] === null ? null : Number(row[iDia]),
    name: String(row[iName]).trim()
  }));

  await writeSnapshot('near-approaches.json', {
    approaches,
    count: payload.count ?? approaches.length,
    source: payload.signature?.source ?? 'NASA/JPL CNEOS Close-Approach Data API',
    version: payload.signature?.version ?? null,
    fetchedAt: new Date().toISOString()
  });
}

// ---------------------------------------------------------------------------
// 2. JPL Horizons Deep-Space Spacecraft Vectors
// ---------------------------------------------------------------------------
const HORIZONS_TARGETS = {
  voyager1: '-31',
  voyager2: '-32',
  newhorizons: '-98',
  parker: '-96',
  jwst: '-170',
  bepicolombo: '-121',
  europaclipper: '-159',
  juice: '-28',
  psyche: '-255',
  mmx: '-239'
};

function parseHorizonsState(result) {
  const block = result.match(/\$\$SOE\s*([\s\S]*?)\$\$EOE/);
  if (!block) throw new Error('Horizons missing SOE/EOE block.');
  const x = block[1].match(/\bX\s*=\s*([+-]?\d+(?:\.\d+)?E[+-]\d+)/);
  const y = block[1].match(/\bY\s*=\s*([+-]?\d+(?:\.\d+)?E[+-]\d+)/);
  const z = block[1].match(/\bZ\s*=\s*([+-]?\d+(?:\.\d+)?E[+-]\d+)/);
  const vx = block[1].match(/\bVX\s*=\s*([+-]?\d+(?:\.\d+)?E[+-]\d+)/);
  const vy = block[1].match(/\bVY\s*=\s*([+-]?\d+(?:\.\d+)?E[+-]\d+)/);
  const vz = block[1].match(/\bVZ\s*=\s*([+-]?\d+(?:\.\d+)?E[+-]\d+)/);
  if (!x || !y || !z) throw new Error('Horizons missing X/Y/Z.');
  return {
    position: [Number(x[1]), Number(y[1]), Number(z[1])],
    velocity: vx && vy && vz ? [Number(vx[1]), Number(vy[1]), Number(vz[1])] : null
  };
}

function asUtcMinute(date) {
  return date.toISOString().slice(0, 16).replace('T', ' ');
}

async function syncHorizons() {
  const existing = (await readExistingJson('horizons.json')) ?? {};
  const resultMap = { ...existing };
  const now = new Date();
  const stop = new Date(now.getTime() + 60_000);

  for (const [target, command] of Object.entries(HORIZONS_TARGETS)) {
    try {
      const url = new URL('https://ssd.jpl.nasa.gov/api/horizons.api');
      for (const [key, value] of Object.entries({
        format: 'json',
        COMMAND: `'${command}'`,
        OBJ_DATA: 'NO',
        MAKE_EPHEM: 'YES',
        EPHEM_TYPE: 'VECTORS',
        CENTER: "'@sun'",
        REF_PLANE: "'FRAME'",
        START_TIME: `'${asUtcMinute(now)}'`,
        STOP_TIME: `'${asUtcMinute(stop)}'`,
        STEP_SIZE: "'1m'",
        OUT_UNITS: "'AU-D'",
        VEC_TABLE: "'2'"
      })) {
        url.searchParams.set(key, value);
      }
      const res = await fetchWithTimeout(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      if (typeof payload.result !== 'string') throw new Error('Missing result string.');
      const state = parseHorizonsState(payload.result);
      resultMap[target] = {
        target,
        at: now.toISOString(),
        position: state.position,
        ...(state.velocity ? { velocity: state.velocity } : {}),
        source: 'JPL Horizons API'
      };
    } catch (err) {
      console.warn(`[sync-snapshots] horizons/${target}: ${err.message}`);
    }
  }

  if (Object.keys(resultMap).length === 0) {
    throw new Error('No Horizons targets succeeded.');
  }
  await writeSnapshot('horizons.json', resultMap);
}

// ---------------------------------------------------------------------------
// 3. NASA SDO & NASA EPIC Observations
// ---------------------------------------------------------------------------
const SDO_CHANNELS = [
  {
    id: 'hmi',
    label: 'HMI Continuum · 6173 Å',
    imageUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIF.jpg'
  },
  {
    id: 'aia171',
    label: 'AIA 171 Å · EUV Corona',
    imageUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0171.jpg'
  },
  {
    id: 'aia304',
    label: 'AIA 304 Å · Chromosphere',
    imageUrl: 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0304.jpg'
  }
];

async function syncSolarObservation() {
  const channels = [];
  for (const ch of SDO_CHANNELS) {
    try {
      const res = await fetchWithTimeout(ch.imageUrl, { method: 'HEAD' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const lastModified = res.headers.get('last-modified');
      const publishedAt = lastModified ? new Date(lastModified) : new Date();
      if (Number.isNaN(publishedAt.getTime())) throw new Error(`Invalid Last-Modified: ${lastModified}`);
      channels.push({ ...ch, publishedAt: publishedAt.toISOString() });
    } catch (err) {
      console.warn(`[sync-snapshots] SDO ${ch.id}: ${err.message}`);
    }
  }
  const primary = channels.find((c) => c.id === 'aia171') ?? channels[0];
  if (!primary) throw new Error('No SDO channels succeeded.');

  await writeSnapshot('solar-observation.json', {
    source: 'NASA SDO · AIA 171 Å',
    sourceUrl: 'https://sdo.gsfc.nasa.gov/data/aiahmi/',
    imageUrl: primary.imageUrl,
    publishedAt: primary.publishedAt,
    channels,
    fetchedAt: new Date().toISOString(),
    timestampNote: 'NASA SDO publishes this latest-image asset timestamp; it is not presented as the exposure time.'
  });
}

async function syncEarthObservation() {
  const res = await fetchWithTimeout('https://epic.gsfc.nasa.gov/api/natural');
  if (!res.ok) throw new Error(`EPIC HTTP ${res.status}`);
  const records = await res.json();
  if (!Array.isArray(records) || records.length === 0) throw new Error('EPIC empty array.');
  const latest = records
    .map((record) => ({ record, observedAt: new Date(`${String(record.date).replace(' ', 'T')}Z`) }))
    .filter((entry) => !Number.isNaN(entry.observedAt.getTime()))
    .reduce((best, item) => (item.observedAt > best.observedAt ? item : best));

  const y = String(latest.observedAt.getUTCFullYear());
  const m = String(latest.observedAt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(latest.observedAt.getUTCDate()).padStart(2, '0');
  const imageUrl = `https://epic.gsfc.nasa.gov/archive/natural/${y}/${m}/${d}/png/${encodeURIComponent(latest.record.image)}.png`;

  await writeSnapshot('earth-observation.json', {
    source: 'NASA EPIC · NOAA DSCOVR',
    sourceUrl: 'https://epic.gsfc.nasa.gov/',
    observedAt: latest.observedAt.toISOString(),
    imageUrl,
    caption: typeof latest.record.caption === 'string' ? latest.record.caption : null,
    fetchedAt: new Date().toISOString()
  });
}

// ---------------------------------------------------------------------------
// 4. NASA EONET Natural Events
// ---------------------------------------------------------------------------
async function syncEarthEvents() {
  const res = await fetchWithTimeout('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=100');
  if (!res.ok) throw new Error(`EONET HTTP ${res.status}`);
  const payload = await res.json();
  if (!Array.isArray(payload.events)) throw new Error('EONET missing events array.');

  const events = payload.events
    .map((event) => {
      const geometries = (event.geometry ?? [])
        .map((g) => ({
          observedAt: new Date(g.date),
          geometryType: g.type,
          position: g.type === 'Point' && Array.isArray(g.coordinates) && g.coordinates.length >= 2
            ? { longitude: Number(g.coordinates[0]), latitude: Number(g.coordinates[1]) }
            : null,
          magnitudeValue: typeof g.magnitudeValue === 'number' && Number.isFinite(g.magnitudeValue) ? g.magnitudeValue : null,
          magnitudeUnit: typeof g.magnitudeUnit === 'string' && g.magnitudeUnit.length > 0 ? g.magnitudeUnit : null
        }))
        .filter((g) => !Number.isNaN(g.observedAt.getTime()));
      if (geometries.length === 0) return null;
      const latest = geometries.reduce((a, b) => (b.observedAt > a.observedAt ? b : a));
      const src = Array.isArray(event.sources) ? event.sources.find((s) => typeof s?.url === 'string' && /^https?:\/\//i.test(s.url)) : null;
      return {
        id: event.id,
        title: event.title,
        categories: (event.categories ?? []).map((c) => c.title),
        observedAt: latest.observedAt.toISOString(),
        geometryType: latest.geometryType,
        position: latest.position,
        magnitudeValue: latest.magnitudeValue,
        magnitudeUnit: latest.magnitudeUnit,
        sourceUrl: src?.url ?? null
      };
    })
    .filter(Boolean)
    .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt));

  await writeSnapshot('earth-events.json', {
    source: 'NASA EONET · open natural events',
    sourceUrl: 'https://eonet.gsfc.nasa.gov/docs/v3',
    events,
    fetchedAt: new Date().toISOString()
  });
}

// ---------------------------------------------------------------------------
// 5. NASA DONKI Space Weather
// ---------------------------------------------------------------------------
const IMPACT_STREAMS = [
  { id: 'energeticParticles', endpoint: 'SEP', evidence: 'observed' },
  { id: 'interplanetaryShocks', endpoint: 'IPS', evidence: 'observed' },
  { id: 'highSpeedStreams', endpoint: 'HSS', evidence: 'observed' },
  { id: 'radiationBelts', endpoint: 'RBE', evidence: 'observed' },
  { id: 'magnetopauseCrossings', endpoint: 'MPC', evidence: 'observed' },
  { id: 'notifications', endpoint: 'notifications', evidence: 'reported' },
  { id: 'enlilSimulations', endpoint: 'WSAEnlilSimulations', evidence: 'modelled' }
];

async function fetchDonkiEndpoint(endpoint, startDate, endDate, apiKey) {
  const url = new URL(`https://api.nasa.gov/DONKI/${endpoint}`);
  url.searchParams.set('startDate', startDate);
  url.searchParams.set('endDate', endDate);
  url.searchParams.set('api_key', apiKey);
  const res = await fetchWithTimeout(url);
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${body.slice(0, 120)}`);
  const parsed = JSON.parse(body);
  if (!Array.isArray(parsed)) throw new Error(`${endpoint} non-array`);
  return parsed;
}

async function syncSpaceWeather() {
  const apiKey = (await loadLocalEnvKey('NASA_API_KEY')) || 'DEMO_KEY';
  const existing = (await readExistingJson('space-weather.json')) ?? null;
  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - 14);
  const startDate = start.toISOString().slice(0, 10);
  const endDate = now.toISOString().slice(0, 10);

  const tryCore = async (endpoint, fallback) => {
    try {
      return await fetchDonkiEndpoint(endpoint, startDate, endDate, apiKey);
    } catch (err) {
      console.warn(`[sync-snapshots] DONKI ${endpoint}: ${err.message}`);
      return Array.isArray(fallback) ? fallback : [];
    }
  };

  const spacingMs = apiKey === 'DEMO_KEY' ? 1200 : 120;
  const flares = await tryCore('FLR', existing?.flares);
  await sleep(spacingMs);
  const cmes = await tryCore('CME', existing?.cmes);
  await sleep(spacingMs);
  const storms = await tryCore('GST', existing?.storms);

  const existingStreams = new Map(
    Array.isArray(existing?.impactStreams) ? existing.impactStreams.map((s) => [s.id, s]) : []
  );

  const impactStreams = [];
  for (const stream of IMPACT_STREAMS) {
    await sleep(spacingMs);
    try {
      const reports = await fetchDonkiEndpoint(stream.endpoint, startDate, endDate, apiKey);
      impactStreams.push({ ...stream, reports, error: null });
    } catch (err) {
      const prev = existingStreams.get(stream.id);
      if (prev && !prev.error && Array.isArray(prev.reports)) {
        console.warn(`[sync-snapshots] DONKI ${stream.endpoint} failed (${err.message}); keeping previous valid stream.`);
        impactStreams.push(prev);
      } else {
        impactStreams.push({ ...stream, reports: [], error: err.message });
      }
    }
  }

  await writeSnapshot('space-weather.json', {
    flares,
    cmes,
    storms,
    impactStreams,
    fetchedAt: now.toISOString(),
    source: 'NASA DONKI'
  });
}

// ---------------------------------------------------------------------------
// 6. NASA Exoplanet Archive (Confirmed + TESS TOI PC)
// ---------------------------------------------------------------------------
async function syncExoplanets() {
  const fields = [
    'pl_name', 'hostname', 'discoverymethod', 'disc_year', 'pl_rade', 'pl_bmasse', 'pl_orbper', 'pl_eqt',
    'sy_dist', 'st_teff', 'ra', 'dec', 'disc_facility', 'pl_orbsmax', 'pl_orbeccen'
  ];
  const url = new URL('https://exoplanetarchive.ipac.caltech.edu/TAP/sync');
  // Order nearest systems first (Proxima Centauri, TRAPPIST-1, TOI-700, etc.) and raise
  // ceiling to cover the full confirmed PSCompPars catalog without alphabetical truncation.
  url.searchParams.set('query', `select top 6500 ${fields.join(',')} from pscomppars order by sy_dist asc nulls last, pl_name asc`);
  url.searchParams.set('format', 'json');

  const res = await fetchWithTimeout(url, { timeoutMs: 90000 });
  if (!res.ok) throw new Error(`Exoplanets TAP HTTP ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Exoplanets empty array');

  const records = rows.map((r) => ({
    name: r.pl_name,
    hostName: r.hostname,
    discoveryMethod: r.discoverymethod ?? null,
    discoveryYear: r.disc_year ?? null,
    radiusEarth: r.pl_rade ?? null,
    massEarth: r.pl_bmasse ?? null,
    orbitDays: r.pl_orbper ?? null,
    equilibriumTemperatureK: r.pl_eqt ?? null,
    distanceParsecs: r.sy_dist ?? null,
    starTemperatureK: r.st_teff ?? null,
    rightAscensionDeg: r.ra ?? null,
    declinationDeg: r.dec ?? null,
    facility: r.disc_facility ?? null,
    semiMajorAxisAu: r.pl_orbsmax ?? null,
    eccentricity: r.pl_orbeccen ?? null
  }));

  await writeSnapshot('exoplanets.json', {
    records,
    total: records.length,
    source: 'NASA Exoplanet Archive · PSCompPars',
    sourceUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/API_resources.html',
    fetchedAt: new Date().toISOString()
  }, { minify: true });
}

async function syncTessCandidates() {
  const fields = [
    'toi', 'tid', 'tfopwg_disp', 'pl_orbper', 'pl_trandurh', 'pl_trandep', 'pl_rade', 'pl_insol',
    'pl_eqt', 'st_dist', 'st_teff', 'ra', 'dec', 'toi_created', 'release_date', 'sectors'
  ];
  const url = new URL('https://exoplanetarchive.ipac.caltech.edu/TAP/sync');
  url.searchParams.set('query', `select top 3500 ${fields.join(',')} from toi where tfopwg_disp = 'PC' order by toi`);
  url.searchParams.set('format', 'json');

  const res = await fetchWithTimeout(url, { timeoutMs: 90000 });
  if (!res.ok) throw new Error(`TESS TOI TAP HTTP ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('TESS TOI empty array');

  const records = rows.map((r) => ({
    toi: r.toi,
    ticId: r.tid ?? null,
    disposition: r.tfopwg_disp,
    periodDays: r.pl_orbper ?? null,
    durationHours: r.pl_trandurh ?? null,
    transitDepthPpm: r.pl_trandep ?? null,
    radiusEarth: r.pl_rade ?? null,
    insolationEarth: r.pl_insol ?? null,
    equilibriumTemperatureK: r.pl_eqt ?? null,
    distanceParsecs: r.st_dist ?? null,
    starTemperatureK: r.st_teff ?? null,
    rightAscensionDeg: r.ra ?? null,
    declinationDeg: r.dec ?? null,
    createdAt: r.toi_created ?? null,
    releaseDate: r.release_date ?? null,
    sectors: r.sectors ?? null
  }));

  await writeSnapshot('tess-candidates.json', {
    records,
    total: records.length,
    source: 'NASA Exoplanet Archive · TESS TOI · PC',
    sourceUrl: 'https://exoplanetarchive.ipac.caltech.edu/docs/TAP/usingTAP.html',
    fetchedAt: new Date().toISOString()
  }, { minify: true });
}

// ---------------------------------------------------------------------------
// 7. Keyed Lookup Snapshots (PDS Targets, JPL SBDB, IPAC NED)
// ---------------------------------------------------------------------------
const PDS_DEFAULT_TARGETS = ['Europa', 'Mars', 'Moon', 'Saturn', 'Jupiter', 'Titan', 'Mercury', 'Venus', 'Earth', 'Pluto', 'Ceres'];

async function syncPdsTargets() {
  const existing = (await readExistingJson('pds-targets.json')) ?? {};
  const map = { ...existing };

  for (const target of PDS_DEFAULT_TARGETS) {
    try {
      const url = new URL('https://pds.nasa.gov/api/search/1/products');
      url.searchParams.set('q', `(pds:Target.pds:name eq "${target}")`);
      url.searchParams.set('limit', '12');
      const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = await res.json();
      const records = (payload.data ?? []).map((p) => ({
        id: p.id,
        type: p.type,
        title: p.title,
        version: String(p.metadata?.version ?? '1.0'),
        updatedAt: p.metadata?.update_date_time ?? new Date().toISOString(),
        labelUrl: p.metadata?.label_url ?? 'https://pds.nasa.gov/'
      }));
      map[target.toLowerCase()] = {
        records,
        total: payload.summary?.hits ?? records.length,
        target,
        limit: 12,
        source: 'NASA PDS API · target context metadata',
        sourceUrl: 'https://nasa-pds.github.io/pds-api/guides/search.html',
        fetchedAt: new Date().toISOString(),
        coverage: 'partial'
      };
    } catch (err) {
      console.warn(`[sync-snapshots] pds/${target}: ${err.message}`);
    }
  }

  if (Object.keys(map).length === 0) throw new Error('No PDS targets succeeded.');
  await writeSnapshot('pds-targets.json', map);
}

const SBDB_DEFAULT_QUERIES = [
  'Apophis', '433 Eros', 'Bennu', '3200 Phaethon', 'Ryugu', '65803 Didymos',
  '1P/Halley', '2P/Encke', '67P', 'C/1995 O1', 'C/2020 F3',
  'Ceres', 'Vesta', '2 Pallas', '10 Hygiea', '3 Juno',
  '136199 Eris', '136472 Makemake', '136108 Haumea', 'Psyche'
];

function sbdbNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function sbdbField(records, name) {
  const rec = Array.isArray(records) ? records.find((item) => item?.name === name) : null;
  return rec ? sbdbNum(rec.value) : null;
}

function sbdbPhys(records, name) {
  const rec = Array.isArray(records) ? records.find((item) => item?.name === name) : null;
  if (!rec) return null;
  const val = sbdbNum(rec.value);
  if (val === null) return null;
  if (name === 'diameter' && rec.units === 'm') return val / 1000;
  if (name === 'rot_per' && rec.units === 'd') return val * 24;
  return val;
}

async function syncSmallBodies() {
  const existing = (await readExistingJson('small-body.json')) ?? {};
  const map = { ...existing };

  const querySbdb = async (params) => {
    const url = new URL('https://ssd-api.jpl.nasa.gov/sbdb.api');
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('phys-par', '1');
    url.searchParams.set('ca-data', '1');
    url.searchParams.set('ca-body', 'Earth');
    url.searchParams.set('ca-time', 'cd');
    url.searchParams.set('full-prec', '1');
    const res = await fetchWithTimeout(url);
    if (!res.ok && res.status !== 300) throw new Error(`HTTP ${res.status}`);
    return { status: res.status, payload: await res.json() };
  };

  for (const query of SBDB_DEFAULT_QUERIES) {
    try {
      let { status, payload } = await querySbdb({ sstr: query });
      // Periodic comets such as 1P/Halley and 2P/Encke collide with minor planets
      // sharing the surname (2688 Halley, 9134 Encke). When the disambiguation
      // list includes an exact name match, re-query by its primary designation.
      if ((status === 300 || payload.code === '300' || payload.code === 300) && Array.isArray(payload.list)) {
        const needle = query.trim().toLowerCase();
        const exact = payload.list.find(
          (item) => String(item.name ?? '').trim().toLowerCase() === needle || String(item.pdes ?? '').trim().toLowerCase() === needle
        );
        if (exact?.pdes) {
          ({ status, payload } = await querySbdb({ des: String(exact.pdes) }));
        }
      }
      const base = {
        query,
        source: payload.signature?.source ?? 'NASA/JPL Small-Body Database (SBDB) API',
        sourceUrl: 'https://ssd-api.jpl.nasa.gov/doc/sbdb.html',
        fetchedAt: new Date().toISOString()
      };
      if ((status === 300 || payload.code === '300' || payload.code === 300) && Array.isArray(payload.list)) {
        map[query.toLowerCase()] = {
          kind: 'ambiguous',
          matches: payload.list.slice(0, 12).map((item) => ({
            designation: String(item.pdes ?? ''),
            name: String(item.name ?? '')
          })),
          record: null,
          ...base
        };
      } else if (payload.object) {
        const obj = payload.object;
        const orb = payload.orbit ?? {};
        map[query.toLowerCase()] = {
          kind: 'resolved',
          matches: [],
          record: {
            name: obj.fullname ?? obj.shortname ?? obj.des,
            designation: obj.des,
            kind: obj.kind ?? null,
            orbitClass: obj.orbit_class?.name ?? null,
            neo: typeof obj.neo === 'boolean' ? obj.neo : null,
            pha: typeof obj.pha === 'boolean' ? obj.pha : null,
            diameterKm: sbdbPhys(payload.phys_par, 'diameter'),
            absoluteMagnitude: sbdbPhys(payload.phys_par, 'H'),
            albedo: sbdbPhys(payload.phys_par, 'albedo'),
            rotationHours: sbdbPhys(payload.phys_par, 'rot_per'),
            perihelionAu: sbdbField(orb.elements, 'q'),
            aphelionAu: sbdbField(orb.elements, 'ad'),
            semiMajorAu: sbdbField(orb.elements, 'a'),
            eccentricity: sbdbField(orb.elements, 'e'),
            inclinationDeg: sbdbField(orb.elements, 'i'),
            earthMoidAu: sbdbNum(orb.moid),
            conditionCode: orb.condition_code ?? null,
            lastObserved: orb.last_obs ?? null,
            earthApproaches: (payload.ca_data ?? []).slice(0, 12).map((row) => ({
              at: row.cd,
              distanceAu: sbdbNum(row.dist),
              velocityKmS: sbdbNum(row.v_rel),
              uncertainty: row.sigma_tf ?? null
            })),
            detailUrl: `https://ssd-api.jpl.nasa.gov/sbdb.api?des=${encodeURIComponent(obj.des)}&phys-par=1&ca-data=1&ca-body=Earth&ca-time=cd&full-prec=1`
          },
          ...base
        };
      }
    } catch (err) {
      console.warn(`[sync-snapshots] sbdb/${query}: ${err.message}`);
    }
  }

  if (Object.keys(map).length === 0) throw new Error('No SBDB objects succeeded.');
  await writeSnapshot('small-body.json', map);
}

const DEEP_SKY_DEFAULT_QUERIES = [
  'M31',
  'M42',
  'M45',
  'M1',
  'M13',
  'M33',
  'M51',
  'M81',
  'M87',
  'M101',
  'M104',
  'NGC 1300',
  'Arp 220',
  '3C 273',
  'Cartwheel Galaxy'
];

function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function readAttrs(source) {
  const attrs = {};
  const m = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (let match = m.exec(source); match; match = m.exec(source)) {
    attrs[match[1]] = decodeXml(match[2] ?? match[3] ?? '');
  }
  return attrs;
}

function parseNedVotable(xml, query) {
  const fields = [];
  const fRe = /<FIELD\b([^>]*)>/gi;
  for (let m = fRe.exec(xml); m; m = fRe.exec(xml)) {
    const id = readAttrs(m[1]).ID;
    if (id) fields.push(id);
  }
  const tr = xml.match(/<TR\b[^>]*>([\s\S]*?)<\/TR>/i);
  if (!tr) throw new Error('NED missing TR row');
  const cells = [];
  const tdRe = /<TD\s*\/\s*>|<TD\b[^>]*>([\s\S]*?)<\/TD>/gi;
  for (let m = tdRe.exec(tr[1]); m; m = tdRe.exec(tr[1])) {
    cells.push(decodeXml(m[1] ?? ''));
  }
  const row = Object.fromEntries(fields.map((id, i) => [id, cells[i] ?? '']));
  const aliases = (row.CrossID_list ?? '').split(';').map((s) => s.trim()).filter(Boolean);
  const display = aliases.find((a) => /^(Messier|M\s|NGC|IC|UGC|Arp|ESO|3C|PKS)\b/i.test(a)) ?? aliases[0] ?? query;
  const num = (v) => (v === '' || v === undefined || v === null ? null : Number(v));

  return {
    kind: 'resolved',
    query,
    aliases,
    record: {
      name: display,
      objectTypeCode: row.ptype || null,
      rightAscensionDeg: num(row.equ_j2000_lon),
      declinationDeg: num(row.equ_j2000_lat),
      redshift: num(row.z),
      redshiftUncertainty: num(row.unc_z),
      redshiftReference: row.z_refcode || null,
      detailUrl: `https://ned.ipac.caltech.edu/NED::API/OverviewOfObject?TARGET=${encodeURIComponent(query)}`
    },
    source: 'NASA/IPAC Extragalactic Database (NED)',
    sourceUrl: 'https://ned.ipac.caltech.edu/Docs::API/',
    fetchedAt: new Date().toISOString()
  };
}

async function syncDeepSky() {
  const existing = (await readExistingJson('deep-sky.json')) ?? {};
  const map = { ...existing };

  for (const query of DEEP_SKY_DEFAULT_QUERIES) {
    try {
      const url = new URL('https://ned.ipac.caltech.edu/NED::API/OverviewOfObject');
      url.searchParams.set('TARGET', query);
      const res = await fetchWithTimeout(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      map[query.toLowerCase()] = parseNedVotable(xml, query);
    } catch (err) {
      console.warn(`[sync-snapshots] ned/${query}: ${err.message}`);
    }
  }

  if (Object.keys(map).length === 0) throw new Error('No NED deep-sky targets succeeded.');
  await writeSnapshot('deep-sky.json', map);
}

// ---------------------------------------------------------------------------
// 12. NASA/JPL Deep Space Network (DSN Now) Live Station Snapshot
// ---------------------------------------------------------------------------
function parseFiniteAttr(value) {
  if (!value || value === '' || value === '-1') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseDsnXmlSnapshot(xml) {
  const stations = [];
  let currentStation = null;
  const tokenRe = /<(station|dish)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/dish>)/gi;

  for (let match = tokenRe.exec(xml); match; match = tokenRe.exec(xml)) {
    const tag = match[1].toLowerCase();
    const attrs = readAttrs(match[2] ?? '');

    if (tag === 'station') {
      const id = (attrs.name ?? 'gdscc').toLowerCase();
      const timeRaw = Number(attrs.timeUTC);
      currentStation = {
        id: id === 'mdscc' || id === 'cdscc' ? id : 'gdscc',
        friendlyName: attrs.friendlyName || id.toUpperCase(),
        timeUtcMs: Number.isFinite(timeRaw) && timeRaw > 0 ? timeRaw : null,
        dishes: []
      };
      stations.push(currentStation);
      continue;
    }

    if (tag === 'dish' && currentStation) {
      const body = match[3] ?? '';
      const signals = [];
      const targets = [];
      const childRe = /<(upSignal|downSignal|target)\b([^>]*?)\/?\s*>/gi;

      for (let child = childRe.exec(body); child; child = childRe.exec(body)) {
        const childTag = child[1];
        const cAttrs = readAttrs(child[2] ?? '');
        if (childTag === 'upSignal' || childTag === 'downSignal') {
          const naif = Number(cAttrs.spacecraftID);
          signals.push({
            direction: childTag === 'upSignal' ? 'up' : 'down',
            active: cAttrs.active === 'true',
            signalType: cAttrs.signalType || 'none',
            dataRateBps: parseFiniteAttr(cAttrs.dataRate),
            frequencyHz: parseFiniteAttr(cAttrs.frequency),
            band: cAttrs.band || null,
            power: parseFiniteAttr(cAttrs.power),
            spacecraftCode: (cAttrs.spacecraft || '').trim(),
            spacecraftNaifId: Number.isFinite(naif) && naif !== 0 ? naif : null
          });
        } else if (childTag === 'target') {
          const tid = Number(cAttrs.id);
          targets.push({
            code: (cAttrs.name || '').trim(),
            id: Number.isFinite(tid) ? tid : null,
            uplegRangeKm: parseFiniteAttr(cAttrs.uplegRange),
            downlegRangeKm: parseFiniteAttr(cAttrs.downlegRange),
            rtltSeconds: parseFiniteAttr(cAttrs.rtlt)
          });
        }
      }

      currentStation.dishes.push({
        name: attrs.name || 'DSS',
        complexId: currentStation.id,
        complexName: currentStation.friendlyName,
        azimuthDeg: parseFiniteAttr(attrs.azimuthAngle),
        elevationDeg: parseFiniteAttr(attrs.elevationAngle),
        windSpeedKmh: parseFiniteAttr(attrs.windSpeed),
        activity: attrs.activity || '',
        isArray: attrs.isArray === 'true',
        signals,
        targets
      });
    }
  }

  const tsMatch = xml.match(/<timestamp>(\d+)<\/timestamp>/i);
  const tsMs = tsMatch ? Number(tsMatch[1]) : Date.now();
  return {
    stations,
    timestampUtc: new Date(Number.isFinite(tsMs) ? tsMs : Date.now()).toISOString(),
    source: 'NASA/JPL Deep Space Network Now',
    sourceUrl: 'https://eyes.nasa.gov/apps/dsn-now/',
    fetchedAt: new Date().toISOString()
  };
}

async function syncDsnNow() {
  const res = await fetchWithTimeout('https://eyes.nasa.gov/dsn/data/dsn.xml');
  if (!res.ok) throw new Error(`DSN XML HTTP ${res.status}`);
  const xml = await res.text();
  if (!xml.includes('<dsn')) throw new Error('DSN XML missing <dsn> root');
  const payload = parseDsnXmlSnapshot(xml);
  if (payload.stations.length === 0) throw new Error('DSN XML parsed 0 stations');
  await writeSnapshot('dsn-now.json', payload);
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
const TASKS = [
  ['near-approaches.json', syncNearApproaches],
  ['horizons.json', syncHorizons],
  ['solar-observation.json', syncSolarObservation],
  ['earth-observation.json', syncEarthObservation],
  ['earth-events.json', syncEarthEvents],
  ['space-weather.json', syncSpaceWeather],
  ['exoplanets.json', syncExoplanets],
  ['tess-candidates.json', syncTessCandidates],
  ['pds-targets.json', syncPdsTargets],
  ['small-body.json', syncSmallBodies],
  ['deep-sky.json', syncDeepSky],
  ['dsn-now.json', syncDsnNow]
];

const strict = process.argv.includes('--strict');
const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
const onlySet = onlyArg
  ? new Set(onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean))
  : null;
let failures = 0;

for (const [name, fn] of TASKS) {
  if (onlySet && !onlySet.has(name) && !onlySet.has(name.replace(/\.json$/, ''))) continue;
  const start = Date.now();
  try {
    await fn();
    console.log(`[sync-snapshots] ok ${name} (${Date.now() - start} ms)`);
  } catch (err) {
    const fallback = await readExistingJson(name);
    if (fallback) {
      console.warn(`[sync-snapshots] WARN ${name} failed (${err.message}); keeping existing snapshot.`);
    } else {
      console.error(`[sync-snapshots] FAIL ${name}: ${err.message}`);
      failures += 1;
    }
  }
}

if (strict && failures > 0) {
  process.exit(1);
}
