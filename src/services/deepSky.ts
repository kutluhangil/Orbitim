import { fetchStaticSnapshot } from './staticData';

export interface DeepSkyRecord {
  name: string;
  objectTypeCode: string | null;
  rightAscensionDeg: number | null;
  declinationDeg: number | null;
  redshift: number | null;
  redshiftUncertainty: number | null;
  redshiftReference: string | null;
  detailUrl: string;
}

export interface DeepSkyLookup {
  kind: 'resolved' | 'ambiguous' | 'not-found';
  query: string;
  aliases: string[];
  record: DeepSkyRecord | null;
  sourceUrl: string;
  fetchedAt: string;
}

export async function lookupDeepSkyObject(query: string, signal?: AbortSignal): Promise<DeepSkyLookup> {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return {
      kind: 'not-found',
      query: '',
      aliases: [],
      record: null,
      sourceUrl: 'https://ned.ipac.caltech.edu/Docs::API/',
      fetchedAt: new Date().toISOString()
    };
  }
  const snapshotMap = await fetchStaticSnapshot<Record<string, DeepSkyLookup>>('deep-sky.json', signal);
  const direct = snapshotMap[needle];
  if (direct) return direct;

  const fallback = Object.values(snapshotMap).find(
    (entry) =>
      entry.query.toLowerCase() === needle ||
      entry.aliases.some((alias) => alias.toLowerCase() === needle) ||
      (entry.record && entry.record.name.toLowerCase().includes(needle))
  );
  if (fallback) return fallback;

  return {
    kind: 'not-found',
    query: query.trim(),
    aliases: [],
    record: null,
    sourceUrl: 'https://ned.ipac.caltech.edu/Docs::API/',
    fetchedAt: new Date().toISOString()
  };
}
