import { fetchStaticSnapshot } from './staticData';

export type ExoplanetMethod =
  | 'all'
  | 'astrometry'
  | 'disk-kinematics'
  | 'eclipse-timing-variations'
  | 'imaging'
  | 'microlensing'
  | 'orbital-brightness-modulation'
  | 'pulsar-timing'
  | 'pulsation-timing-variations'
  | 'radial-velocity'
  | 'transit'
  | 'transit-timing-variations';

export interface ExoplanetRecord {
  name: string;
  hostName: string;
  discoveryMethod: string | null;
  discoveryYear: number | null;
  radiusEarth: number | null;
  massEarth: number | null;
  orbitDays: number | null;
  equilibriumTemperatureK: number | null;
  distanceParsecs: number | null;
  starTemperatureK: number | null;
  rightAscensionDeg: number | null;
  declinationDeg: number | null;
  facility: string | null;
  semiMajorAxisAu: number | null;
  eccentricity: number | null;
}

export interface ExoplanetPage {
  records: ExoplanetRecord[];
  total: number;
  page: number;
  limit: number;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
}

const METHOD_FILTERS: Record<ExoplanetMethod, string | null> = {
  all: null,
  astrometry: 'Astrometry',
  'disk-kinematics': 'Disk Kinematics',
  'eclipse-timing-variations': 'Eclipse Timing Variations',
  'orbital-brightness-modulation': 'Orbital Brightness Modulation',
  'pulsar-timing': 'Pulsar Timing',
  'pulsation-timing-variations': 'Pulsation Timing Variations',
  transit: 'Transit',
  'transit-timing-variations': 'Transit Timing Variations',
  'radial-velocity': 'Radial Velocity',
  imaging: 'Imaging',
  microlensing: 'Microlensing'
};

interface ExoplanetSnapshot {
  records?: unknown;
  source?: unknown;
  sourceUrl?: unknown;
  fetchedAt?: unknown;
}

function nullableNumber(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value));
}

function nullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isExoplanetRecord(value: unknown): value is ExoplanetRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.name === 'string' && typeof record.hostName === 'string'
    && nullableString(record.discoveryMethod) && nullableNumber(record.discoveryYear)
    && nullableNumber(record.radiusEarth) && nullableNumber(record.massEarth)
    && nullableNumber(record.orbitDays) && nullableNumber(record.equilibriumTemperatureK)
    && nullableNumber(record.distanceParsecs) && nullableNumber(record.starTemperatureK)
    && nullableNumber(record.rightAscensionDeg) && nullableNumber(record.declinationDeg)
    && nullableString(record.facility) && nullableNumber(record.semiMajorAxisAu)
    && nullableNumber(record.eccentricity);
}

let cachedSnapshot: { records: ExoplanetRecord[]; source: string; sourceUrl: string; fetchedAt: string } | null = null;

async function loadCatalogue(signal?: AbortSignal) {
  if (cachedSnapshot) return cachedSnapshot;
  const payload = await fetchStaticSnapshot<ExoplanetSnapshot>('exoplanets.json', signal);
  if (!Array.isArray(payload.records) || !payload.records.every(isExoplanetRecord)
    || typeof payload.source !== 'string' || typeof payload.sourceUrl !== 'string' || typeof payload.fetchedAt !== 'string') {
    throw new Error('NASA Exoplanet Archive snapshot did not have the expected shape.');
  }
  const fetchedAt = new Date(payload.fetchedAt);
  if (Number.isNaN(fetchedAt.getTime())) {
    throw new Error(`NASA Exoplanet Archive snapshot has an invalid fetchedAt timestamp: ${payload.fetchedAt}`);
  }
  cachedSnapshot = {
    records: payload.records,
    source: payload.source,
    sourceUrl: payload.sourceUrl,
    fetchedAt: fetchedAt.toISOString()
  };
  return cachedSnapshot;
}

export async function loadExoplanetCatalogue(signal?: AbortSignal) {
  return loadCatalogue(signal);
}

export async function fetchExoplanets(
  { q = '', method = 'all', page = 0, limit = 48 }: { q?: string; method?: ExoplanetMethod; page?: number; limit?: number },
  signal?: AbortSignal
): Promise<ExoplanetPage> {
  const snapshot = await loadCatalogue(signal);
  const needle = q.trim().toUpperCase();
  const discoveryMethod = METHOD_FILTERS[method] ?? null;

  const filtered = snapshot.records.filter((record) => {
    if (needle && !record.name.toUpperCase().includes(needle) && !record.hostName.toUpperCase().includes(needle)) {
      return false;
    }
    return discoveryMethod === null || record.discoveryMethod === discoveryMethod;
  });

  const start = page * limit;
  return {
    records: filtered.slice(start, start + limit),
    total: filtered.length,
    page,
    limit,
    source: snapshot.source,
    sourceUrl: snapshot.sourceUrl,
    fetchedAt: snapshot.fetchedAt
  };
}
