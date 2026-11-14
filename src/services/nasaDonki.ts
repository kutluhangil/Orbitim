import { fetchStaticSnapshot, getUserNasaApiKey, readJsonResponse } from './staticData';

interface NasaFlare {
  flrID?: string;
  peakTime?: string;
  classType?: string;
  sourceLocation?: string;
}

interface NasaCmeAnalysis {
  isMostAccurate?: boolean;
  speed?: number;
}

interface NasaCme {
  activityID?: string;
  startTime?: string;
  cmeAnalyses?: NasaCmeAnalysis[];
}

interface NasaGeomagneticReading {
  kpIndex?: number;
  observedTime?: string;
}

interface NasaGeomagneticStorm {
  gstID?: string;
  startTime?: string;
  allKpIndex?: NasaGeomagneticReading[];
}

export interface SolarFlare {
  id: string;
  peakTime: Date;
  classType: string;
  sourceLocation: string | null;
}

export interface CoronalMassEjection {
  id: string;
  startTime: Date;
  speedKmPerSecond: number | null;
}

export interface GeomagneticActivity {
  id: string;
  startTime: Date;
  peakKp: number | null;
  observedTime: Date | null;
}

export const SOLAR_IMPACT_STREAM_IDS = [
  'energeticParticles',
  'interplanetaryShocks',
  'highSpeedStreams',
  'radiationBelts',
  'magnetopauseCrossings',
  'notifications',
  'enlilSimulations'
] as const;

export type SolarImpactStreamId = (typeof SOLAR_IMPACT_STREAM_IDS)[number];
export type SolarImpactEvidence = 'observed' | 'reported' | 'modelled';

export interface SolarImpactStream {
  id: SolarImpactStreamId;
  endpoint: string;
  evidence: SolarImpactEvidence;
  reportCount: number;
  sourceError: string | null;
}

export interface SpaceWeatherSnapshot {
  fetchedAt: Date;
  latestFlare: SolarFlare | null;
  latestCme: CoronalMassEjection | null;
  latestGeomagneticActivity: GeomagneticActivity | null;
  impactStreams: SolarImpactStream[];
}

const STREAM_DEFS: readonly { id: SolarImpactStreamId; endpoint: string; evidence: SolarImpactEvidence }[] = [
  { id: 'energeticParticles', endpoint: 'SEP', evidence: 'observed' },
  { id: 'interplanetaryShocks', endpoint: 'IPS', evidence: 'observed' },
  { id: 'highSpeedStreams', endpoint: 'HSS', evidence: 'observed' },
  { id: 'radiationBelts', endpoint: 'RBE', evidence: 'observed' },
  { id: 'magnetopauseCrossings', endpoint: 'MPC', evidence: 'observed' },
  { id: 'notifications', endpoint: 'notifications', evidence: 'reported' },
  { id: 'enlilSimulations', endpoint: 'WSAEnlilSimulations', evidence: 'modelled' }
];

function parseNasaDate(value: string | undefined, field: string): Date {
  if (!value) throw new Error(`NASA DONKI response is missing ${field}`);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`NASA DONKI returned an invalid ${field}: ${value}`);
  }
  return date;
}

function latestByDate<T>(items: T[], getDate: (item: T) => Date): T | null {
  return items.reduce<T | null>((latest, item) => {
    if (!latest || getDate(item).getTime() > getDate(latest).getTime()) return item;
    return latest;
  }, null);
}

interface DonkiPayload {
  flares?: unknown;
  cmes?: unknown;
  storms?: unknown;
  impactStreams?: unknown;
  fetchedAt?: unknown;
  source?: unknown;
}

interface DonkiImpactStreamPayload {
  id?: unknown;
  endpoint?: unknown;
  evidence?: unknown;
  reports?: unknown;
  error?: unknown;
}

function isImpactStreamId(value: unknown): value is SolarImpactStreamId {
  return typeof value === 'string' && (SOLAR_IMPACT_STREAM_IDS as readonly string[]).includes(value);
}

function isImpactEvidence(value: unknown): value is SolarImpactEvidence {
  return value === 'observed' || value === 'reported' || value === 'modelled';
}

function parseImpactStreams(value: unknown): SolarImpactStream[] {
  if (!Array.isArray(value)) throw new Error('NASA solar weather response is missing impactStreams.');

  const parsed = value.map((raw) => {
    const stream = raw as DonkiImpactStreamPayload;
    if (!stream || typeof stream !== 'object' || !isImpactStreamId(stream.id) || typeof stream.endpoint !== 'string' || !isImpactEvidence(stream.evidence) || !Array.isArray(stream.reports)) {
      throw new Error('NASA solar weather response contains an invalid impact stream.');
    }
    if (stream.error !== null && typeof stream.error !== 'string') {
      throw new Error(`NASA solar weather response contains an invalid ${stream.id} error state.`);
    }
    return {
      id: stream.id,
      endpoint: stream.endpoint,
      evidence: stream.evidence,
      reportCount: stream.reports.length,
      sourceError: stream.error
    };
  });

  const ids = new Set(parsed.map((stream) => stream.id));
  if (parsed.length !== SOLAR_IMPACT_STREAM_IDS.length || SOLAR_IMPACT_STREAM_IDS.some((id) => !ids.has(id))) {
    throw new Error('NASA solar weather response does not contain the complete impact-stream catalogue.');
  }
  return parsed;
}

function toSolarFlare(record: NasaFlare): SolarFlare {
  return {
    id: record.flrID ?? 'unidentified flare',
    peakTime: parseNasaDate(record.peakTime, 'FLR peakTime'),
    classType: record.classType ?? 'Unclassified',
    sourceLocation: record.sourceLocation ?? null
  };
}

function toCme(record: NasaCme): CoronalMassEjection {
  const analysis = record.cmeAnalyses?.find((item) => item.isMostAccurate) ?? record.cmeAnalyses?.[0];
  return {
    id: record.activityID ?? 'unidentified CME',
    startTime: parseNasaDate(record.startTime, 'CME startTime'),
    speedKmPerSecond: typeof analysis?.speed === 'number' ? analysis.speed : null
  };
}

function toGeomagneticActivity(record: NasaGeomagneticStorm): GeomagneticActivity {
  const readings = record.allKpIndex ?? [];
  const peak = readings.reduce<NasaGeomagneticReading | null>((highest, reading) => {
    if (typeof reading.kpIndex !== 'number') return highest;
    if (!highest || typeof highest.kpIndex !== 'number' || reading.kpIndex > highest.kpIndex) return reading;
    return highest;
  }, null);
  return {
    id: record.gstID ?? 'unidentified geomagnetic storm',
    startTime: parseNasaDate(record.startTime, 'GST startTime'),
    peakKp: typeof peak?.kpIndex === 'number' ? peak.kpIndex : null,
    observedTime: peak?.observedTime ? parseNasaDate(peak.observedTime, 'GST observedTime') : null
  };
}

async function fetchDirectDonki(endpoint: string, startDate: string, endDate: string, apiKey: string, signal?: AbortSignal): Promise<unknown[]> {
  const url = new URL(`https://api.nasa.gov/DONKI/${endpoint}`);
  url.searchParams.set('startDate', startDate);
  url.searchParams.set('endDate', endDate);
  url.searchParams.set('api_key', apiKey);
  const res = await fetch(url, { signal });
  const data = await readJsonResponse<unknown[]>(res, `NASA DONKI ${endpoint}`);
  if (!Array.isArray(data)) throw new Error(`NASA DONKI ${endpoint} response is not an array.`);
  return data;
}

async function fetchLiveWithUserKey(apiKey: string, signal?: AbortSignal): Promise<DonkiPayload> {
  const now = new Date();
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - 14);
  const startDate = start.toISOString().slice(0, 10);
  const endDate = now.toISOString().slice(0, 10);

  const [flares, cmes, storms, impactStreams] = await Promise.all([
    fetchDirectDonki('FLR', startDate, endDate, apiKey, signal),
    fetchDirectDonki('CME', startDate, endDate, apiKey, signal),
    fetchDirectDonki('GST', startDate, endDate, apiKey, signal),
    Promise.all(
      STREAM_DEFS.map(async (stream) => {
        try {
          const reports = await fetchDirectDonki(stream.endpoint, startDate, endDate, apiKey, signal);
          return { ...stream, reports, error: null };
        } catch (cause) {
          return {
            ...stream,
            reports: [],
            error: cause instanceof Error ? cause.message : String(cause)
          };
        }
      })
    )
  ]);

  return {
    flares,
    cmes,
    storms,
    impactStreams,
    fetchedAt: now.toISOString(),
    source: 'NASA DONKI'
  };
}

function normalizeSnapshot(payload: DonkiPayload): SpaceWeatherSnapshot {
  if (!Array.isArray(payload.flares) || !Array.isArray(payload.cmes) || !Array.isArray(payload.storms)
    || payload.source !== 'NASA DONKI' || typeof payload.fetchedAt !== 'string') {
    throw new Error('NASA solar weather response did not have the expected shape.');
  }

  const fetchedAt = new Date(payload.fetchedAt);
  if (Number.isNaN(fetchedAt.getTime())) {
    throw new Error(`NASA solar weather response has an invalid timestamp: ${payload.fetchedAt}`);
  }

  const flares = (payload.flares as NasaFlare[]).map(toSolarFlare);
  const cmes = (payload.cmes as NasaCme[]).map(toCme);
  const storms = (payload.storms as NasaGeomagneticStorm[]).map(toGeomagneticActivity);
  const impactStreams = parseImpactStreams(payload.impactStreams);

  return {
    fetchedAt,
    latestFlare: latestByDate(flares, (f) => f.peakTime),
    latestCme: latestByDate(cmes, (c) => c.startTime),
    latestGeomagneticActivity: latestByDate(storms, (s) => s.observedTime ?? s.startTime),
    impactStreams
  };
}

/**
 * Fetches DONKI space weather. If the visitor saved a personal NASA API key in
 * this browser, queries NASA DONKI directly with snapshot fallback; otherwise
 * reads the synced static snapshot directly.
 */
export async function fetchSpaceWeather(signal?: AbortSignal): Promise<SpaceWeatherSnapshot> {
  const userKey = getUserNasaApiKey();
  if (userKey) {
    try {
      const livePayload = await fetchLiveWithUserKey(userKey, signal);
      return normalizeSnapshot(livePayload);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    }
  }
  const snapshotPayload = await fetchStaticSnapshot<DonkiPayload>('space-weather.json', signal);
  return normalizeSnapshot(snapshotPayload);
}
