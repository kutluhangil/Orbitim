import { readJsonResponse } from './staticData';

export interface NasaMediaItem {
  nasaId: string;
  title: string;
  description: string | null;
  center: string | null;
  dateCreated: string | null;
  thumbnailUrl: string;
  assetUrl: string;
}

export interface NasaMediaPage {
  items: NasaMediaItem[];
  total: number;
  page: number;
  limit: number;
  omittedItems: number;
  source: 'NASA Image and Video Library';
  sourceUrl: string;
  fetchedAt: Date;
}

const PAGE_SIZE = 20;

interface RawNasaMediaCollection {
  collection?: {
    metadata?: { total_hits?: unknown };
    items?: {
      data?: { nasa_id?: unknown; title?: unknown; description?: unknown; center?: unknown; date_created?: unknown; media_type?: unknown }[];
      links?: { render?: unknown; href?: unknown }[];
    }[];
  };
}

/** Searches NASA Image and Video Library directly via its CORS-enabled API. */
export async function searchNasaMedia({ q, page = 1 }: { q: string; page?: number }, signal?: AbortSignal): Promise<NasaMediaPage> {
  const upstreamUrl = new URL('https://images-api.nasa.gov/search');
  upstreamUrl.searchParams.set('q', q.trim());
  upstreamUrl.searchParams.set('media_type', 'image');
  upstreamUrl.searchParams.set('page', String(page));

  const response = await fetch(upstreamUrl, { signal });
  const payload = await readJsonResponse<RawNasaMediaCollection>(response, 'NASA Image Library');
  const rawItems = payload.collection?.items;
  if (!Array.isArray(rawItems)) {
    throw new Error('NASA Image Library response is missing collection.items.');
  }

  const items: NasaMediaItem[] = [];
  let omittedItems = 0;

  for (const raw of rawItems.slice(0, PAGE_SIZE)) {
    const meta = raw.data?.[0];
    const preview = raw.links?.find((link) => link.render === 'image' && typeof link.href === 'string' && link.href.length > 0);
    if (!meta || meta.media_type !== 'image' || typeof meta.nasa_id !== 'string' || typeof meta.title !== 'string' || !preview || typeof preview.href !== 'string') {
      omittedItems += 1;
      continue;
    }
    let thumbnailUrl: string;
    try {
      const parsed = new URL(preview.href);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        omittedItems += 1;
        continue;
      }
      thumbnailUrl = parsed.toString();
    } catch {
      omittedItems += 1;
      continue;
    }
    items.push({
      nasaId: meta.nasa_id,
      title: meta.title,
      description: typeof meta.description === 'string' ? meta.description : null,
      center: typeof meta.center === 'string' ? meta.center : null,
      dateCreated: typeof meta.date_created === 'string' ? meta.date_created : null,
      thumbnailUrl,
      assetUrl: `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}`
    });
  }

  const totalHits = payload.collection?.metadata?.total_hits;
  const total = typeof totalHits === 'number' && Number.isSafeInteger(totalHits) ? totalHits : items.length;

  return {
    items,
    total,
    page,
    limit: PAGE_SIZE,
    omittedItems,
    source: 'NASA Image and Video Library',
    sourceUrl: 'https://images.nasa.gov/',
    fetchedAt: new Date()
  };
}
