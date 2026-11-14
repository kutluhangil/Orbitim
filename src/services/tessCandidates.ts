import { fetchStaticSnapshot } from './staticData';

export interface TessCandidateRecord {
  toi: string;
  ticId: number | null;
  disposition: 'PC';
  periodDays: number | null;
  durationHours: number | null;
  transitDepthPpm: number | null;
  radiusEarth: number | null;
  insolationEarth: number | null;
  equilibriumTemperatureK: number | null;
  distanceParsecs: number | null;
  starTemperatureK: number | null;
  rightAscensionDeg: number | null;
  declinationDeg: number | null;
  createdAt: string | null;
  releaseDate: string | null;
  sectors: string | null;
}

export interface TessCandidatePage {
  records: TessCandidateRecord[];
  total: number;
  page: number;
  limit: number;
  source: 'NASA Exoplanet Archive · TESS TOI · PC';
  sourceUrl: string;
  fetchedAt: string;
}

interface CandidateSnapshot {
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

function isCandidateRecord(value: unknown): value is TessCandidateRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return typeof record.toi === 'string' && nullableNumber(record.ticId) && record.disposition === 'PC'
    && nullableNumber(record.periodDays) && nullableNumber(record.durationHours) && nullableNumber(record.transitDepthPpm)
    && nullableNumber(record.radiusEarth) && nullableNumber(record.insolationEarth) && nullableNumber(record.equilibriumTemperatureK)
    && nullableNumber(record.distanceParsecs) && nullableNumber(record.starTemperatureK) && nullableNumber(record.rightAscensionDeg)
    && nullableNumber(record.declinationDeg) && nullableString(record.createdAt) && nullableString(record.releaseDate) && nullableString(record.sectors);
}

let cachedSnapshot: { records: TessCandidateRecord[]; source: 'NASA Exoplanet Archive · TESS TOI · PC'; sourceUrl: string; fetchedAt: string } | null = null;

async function loadCandidates(signal?: AbortSignal) {
  if (cachedSnapshot) return cachedSnapshot;
  const payload = await fetchStaticSnapshot<CandidateSnapshot>('tess-candidates.json', signal);
  if (!Array.isArray(payload.records) || !payload.records.every(isCandidateRecord)
    || payload.source !== 'NASA Exoplanet Archive · TESS TOI · PC'
    || typeof payload.sourceUrl !== 'string' || typeof payload.fetchedAt !== 'string') {
    throw new Error('NASA Exoplanet Archive TESS candidate snapshot did not have the expected shape.');
  }
  const fetchedAt = new Date(payload.fetchedAt);
  if (Number.isNaN(fetchedAt.getTime())) {
    throw new Error(`NASA Exoplanet Archive TESS candidate snapshot has an invalid fetchedAt timestamp: ${payload.fetchedAt}`);
  }
  cachedSnapshot = {
    records: payload.records,
    source: payload.source,
    sourceUrl: payload.sourceUrl,
    fetchedAt: fetchedAt.toISOString()
  };
  return cachedSnapshot;
}

/** Filters pre-synced TESS TOIs with PC disposition from static archive snapshot. */
export async function fetchTessCandidates(
  { q = '', page = 0, limit = 48 }: { q?: string; page?: number; limit?: number },
  signal?: AbortSignal
): Promise<TessCandidatePage> {
  const snapshot = await loadCandidates(signal);
  const needle = q.trim().toUpperCase();
  const filtered = needle
    ? snapshot.records.filter((record) => record.toi.toUpperCase().includes(needle) || String(record.ticId ?? '').includes(needle))
    : snapshot.records;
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
