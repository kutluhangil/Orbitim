import { fetchStaticSnapshot } from './staticData';

export interface SmallBodyMatch {
  designation: string;
  name: string;
}

export interface EarthApproach {
  at: string;
  distanceAu: number | null;
  velocityKmS: number | null;
  uncertainty: string | null;
}

export interface SmallBodyRecord {
  name: string;
  designation: string;
  kind: string | null;
  orbitClass: string | null;
  neo: boolean | null;
  pha: boolean | null;
  diameterKm: number | null;
  absoluteMagnitude: number | null;
  albedo: number | null;
  rotationHours: number | null;
  perihelionAu: number | null;
  aphelionAu: number | null;
  semiMajorAu: number | null;
  eccentricity: number | null;
  inclinationDeg: number | null;
  earthMoidAu: number | null;
  conditionCode: string | null;
  lastObserved: string | null;
  earthApproaches: EarthApproach[];
  detailUrl: string;
}

export interface SmallBodyLookup {
  kind: 'resolved' | 'ambiguous' | 'not-found';
  query: string;
  matches: SmallBodyMatch[];
  record: SmallBodyRecord | null;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
}

export async function lookupSmallBody(query: string, signal?: AbortSignal): Promise<SmallBodyLookup> {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return {
      kind: 'not-found',
      query: '',
      matches: [],
      record: null,
      source: 'NASA/JPL Small-Body Database (SBDB) API',
      sourceUrl: 'https://ssd-api.jpl.nasa.gov/doc/sbdb.html',
      fetchedAt: new Date().toISOString()
    };
  }
  const snapshotMap = await fetchStaticSnapshot<Record<string, SmallBodyLookup>>('small-body.json', signal);
  const direct = snapshotMap[needle];
  if (direct) return direct;

  const fallback = Object.values(snapshotMap).find(
    (entry) =>
      entry.record &&
      (entry.record.name.toLowerCase().includes(needle) ||
        entry.record.designation.toLowerCase() === needle ||
        entry.query.toLowerCase() === needle)
  );
  if (fallback) return fallback;

  return {
    kind: 'not-found',
    query: query.trim(),
    matches: [],
    record: null,
    source: 'NASA/JPL Small-Body Database (SBDB) API',
    sourceUrl: 'https://ssd-api.jpl.nasa.gov/doc/sbdb.html',
    fetchedAt: new Date().toISOString()
  };
}
