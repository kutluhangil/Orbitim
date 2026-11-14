import { readJsonResponse } from './staticData';

export interface EarthdataCollection {
  id: string;
  title: string;
  shortName: string | null;
  versionId: string | null;
  archiveCenter: string | null;
  summary: string | null;
  timeStart: string | null;
  timeEnd: string | null;
  browseAvailable: boolean;
  onlineAccess: boolean;
  metadataUrl: string;
}

export interface EarthdataCollectionPage {
  records: EarthdataCollection[];
  total: number;
  page: number;
  limit: number;
  source: 'NASA Earthdata CMR · collection metadata';
  sourceUrl: string;
  fetchedAt: Date;
}

const PAGE_SIZE = 12;

interface CmrEntry {
  id?: unknown;
  title?: unknown;
  short_name?: unknown;
  version_id?: unknown;
  archive_center?: unknown;
  summary?: unknown;
  time_start?: unknown;
  time_end?: unknown;
  browse_flag?: unknown;
  online_access_flag?: unknown;
}

/** Queries NASA Earthdata CMR collections directly via its CORS-enabled JSON search endpoint. */
export async function searchEarthdataCollections(
  { q, page = 1 }: { q: string; page?: number },
  signal?: AbortSignal
): Promise<EarthdataCollectionPage> {
  const upstreamUrl = new URL('https://cmr.earthdata.nasa.gov/search/collections.json');
  upstreamUrl.searchParams.set('keyword', q.trim());
  upstreamUrl.searchParams.set('page_size', String(PAGE_SIZE));
  upstreamUrl.searchParams.set('page_num', String(page));

  const response = await fetch(upstreamUrl, { headers: { Accept: 'application/json' }, signal });
  const hitsHeader = response.headers.get('CMR-Hits');
  const payload = await readJsonResponse<{ feed?: { entry?: CmrEntry[] } }>(response, 'NASA Earthdata CMR');
  const entries = payload.feed?.entry;
  if (!Array.isArray(entries)) {
    throw new Error('NASA CMR response is missing feed.entry.');
  }

  const records: EarthdataCollection[] = entries
    .filter((entry) => typeof entry.id === 'string' && entry.id.length > 0 && typeof entry.title === 'string' && entry.title.length > 0)
    .map((entry) => {
      const id = String(entry.id);
      return {
        id,
        title: String(entry.title),
        shortName: typeof entry.short_name === 'string' ? entry.short_name : null,
        versionId: typeof entry.version_id === 'string' ? entry.version_id : null,
        archiveCenter: typeof entry.archive_center === 'string' ? entry.archive_center : null,
        summary: typeof entry.summary === 'string' ? entry.summary : null,
        timeStart: typeof entry.time_start === 'string' ? entry.time_start : null,
        timeEnd: typeof entry.time_end === 'string' ? entry.time_end : null,
        browseAvailable: Boolean(entry.browse_flag),
        onlineAccess: Boolean(entry.online_access_flag),
        metadataUrl: `https://cmr.earthdata.nasa.gov/search/concepts/${encodeURIComponent(id)}.umm_json`
      };
    });

  const total = hitsHeader && /^\d+$/.test(hitsHeader) ? Number(hitsHeader) : records.length;

  return {
    records,
    total,
    page,
    limit: PAGE_SIZE,
    source: 'NASA Earthdata CMR · collection metadata',
    sourceUrl: 'https://cmr.earthdata.nasa.gov/search/site/docs/search/api.html',
    fetchedAt: new Date()
  };
}
