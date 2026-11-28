import { fetchStaticSnapshot, readJsonResponse } from './staticData';

export interface NaturalEvent {
  id: string;
  title: string;
  categories: string[];
  observedAt: Date;
  geometryType: string;
  position: { longitude: number; latitude: number } | null;
  magnitudeValue: number | null;
  magnitudeUnit: string | null;
  sourceUrl: string | null;
}

export interface NaturalEventsSnapshot {
  source: 'NASA EONET · open natural events';
  sourceUrl: string;
  events: NaturalEvent[];
  fetchedAt: Date;
}

interface RawEonetGeometry {
  type?: unknown;
  date?: unknown;
  coordinates?: unknown;
  magnitudeValue?: unknown;
  magnitudeUnit?: unknown;
}

interface RawEonetEvent {
  id?: unknown;
  title?: unknown;
  categories?: { title?: unknown }[];
  geometry?: RawEonetGeometry[];
  sources?: { url?: unknown }[];
}

function parseDate(value: unknown, field: string): Date {
  if (typeof value !== 'string') throw new Error(`NASA EONET response is missing ${field}.`);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`NASA EONET response contains an invalid ${field}: ${value}`);
  return parsed;
}

function parseUrl(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`NASA EONET response is missing ${field}.`);
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`Unsupported protocol: ${parsed.protocol}`);
    }
    return parsed.toString();
  } catch {
    throw new Error(`NASA EONET response contains an invalid ${field}: ${value}`);
  }
}

function normalizeUpstreamEvent(raw: RawEonetEvent): NaturalEvent | null {
  const id = String(raw.id ?? '');
  const title = String(raw.title ?? '');
  const categories = (raw.categories ?? []).map((c) => String(c.title ?? '')).filter(Boolean);
  const geometries = Array.isArray(raw.geometry) ? raw.geometry : [];
  if (!id || !title || categories.length === 0 || geometries.length === 0) {
    return null;
  }
  const validGeometries = geometries
    .map((g) => {
      const observedAt = typeof g.date === 'string' ? new Date(g.date) : null;
      if (!observedAt || Number.isNaN(observedAt.getTime())) return null;
      const coords = g.type === 'Point' && Array.isArray(g.coordinates) && g.coordinates.length >= 2
        ? { longitude: Number(g.coordinates[0]), latitude: Number(g.coordinates[1]) }
        : null;
      return {
        observedAt,
        geometryType: String(g.type ?? 'Point'),
        position: coords && Number.isFinite(coords.longitude) && Number.isFinite(coords.latitude) ? coords : null,
        magnitudeValue: typeof g.magnitudeValue === 'number' && Number.isFinite(g.magnitudeValue) ? g.magnitudeValue : null,
        magnitudeUnit: typeof g.magnitudeUnit === 'string' && g.magnitudeUnit.length > 0 ? g.magnitudeUnit : null
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  if (validGeometries.length === 0) return null;
  const latest = validGeometries.reduce((best, item) => (item.observedAt > best.observedAt ? item : best));

  const src = Array.isArray(raw.sources)
    ? raw.sources.find((s) => typeof s.url === 'string' && /^https?:\/\//i.test(s.url))?.url ?? null
    : null;

  return {
    id,
    title,
    categories,
    observedAt: latest.observedAt,
    geometryType: latest.geometryType,
    position: latest.position,
    magnitudeValue: latest.magnitudeValue,
    magnitudeUnit: latest.magnitudeUnit,
    sourceUrl: typeof src === 'string' ? parseUrl(src, `${id} sourceUrl`) : null
  };
}

/** Fetches live open events directly from NASA EONET v3 (CORS-enabled), falling back cleanly to the synced snapshot. */
export async function fetchNaturalEvents(signal?: AbortSignal): Promise<NaturalEventsSnapshot> {
  try {
    const response = await fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=100', { signal });
    const payload = await readJsonResponse<{ events?: RawEonetEvent[] }>(response, 'NASA EONET');
    if (!Array.isArray(payload.events)) throw new Error('NASA EONET response missing events array.');
    return {
      source: 'NASA EONET · open natural events',
      sourceUrl: 'https://eonet.gsfc.nasa.gov/docs/v3',
      events: payload.events
        .map(normalizeUpstreamEvent)
        .filter((event): event is NaturalEvent => event !== null)
        .sort((a, b) => b.observedAt.getTime() - a.observedAt.getTime()),
      fetchedAt: new Date()
    };
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    const payload = await fetchStaticSnapshot<{ source?: unknown; sourceUrl?: unknown; events?: unknown[]; fetchedAt?: unknown }>(
      'earth-events.json',
      signal
    );
    if (payload.source !== 'NASA EONET · open natural events' || !Array.isArray(payload.events)) {
      throw new Error('NASA EONET snapshot did not have the expected shape.');
    }
    return {
      source: payload.source,
      sourceUrl: parseUrl(payload.sourceUrl, 'sourceUrl'),
      events: payload.events.map((raw) => {
        const event = raw as Record<string, unknown>;
        return {
          id: String(event.id),
          title: String(event.title),
          categories: Array.isArray(event.categories) ? event.categories.map(String) : [],
          observedAt: parseDate(event.observedAt, `${String(event.id)} observedAt`),
          geometryType: String(event.geometryType),
          position: (event.position as NaturalEvent['position']) ?? null,
          magnitudeValue: typeof event.magnitudeValue === 'number' ? event.magnitudeValue : null,
          magnitudeUnit: typeof event.magnitudeUnit === 'string' ? event.magnitudeUnit : null,
          sourceUrl: typeof event.sourceUrl === 'string' ? parseUrl(event.sourceUrl, `${String(event.id)} sourceUrl`) : null
        };
      }),
      fetchedAt: parseDate(payload.fetchedAt, 'fetchedAt')
    };
  }
}
