import { fetchStaticSnapshot, readJsonResponse } from './staticData';

export interface EarthObservation {
  source: 'NASA EPIC · NOAA DSCOVR';
  sourceUrl: string;
  observedAt: Date;
  imageUrl: string;
  caption: string | null;
  fetchedAt: Date;
}

export interface SolarObservationChannel {
  id: 'hmi' | 'aia171' | 'aia304';
  label: string;
  imageUrl: string;
  publishedAt: Date;
}

export interface SolarObservation {
  source: 'NASA SDO · AIA 171 Å';
  sourceUrl: string;
  imageUrl: string;
  publishedAt: Date;
  channels: SolarObservationChannel[];
  fetchedAt: Date;
  timestampNote: string;
}

interface ObservationPayload {
  source?: unknown;
  sourceUrl?: unknown;
  observedAt?: unknown;
  imageUrl?: unknown;
  caption?: unknown;
  publishedAt?: unknown;
  channels?: unknown;
  fetchedAt?: unknown;
  timestampNote?: unknown;
}

interface EpicRecord {
  date?: unknown;
  image?: unknown;
  caption?: unknown;
}

function parseDate(value: unknown, field: string): Date {
  if (typeof value !== 'string') throw new Error(`NASA observation response is missing ${field}.`);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new Error(`NASA observation response contains an invalid ${field}: ${value}`);
  return parsed;
}

function parseUrl(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new Error(`NASA observation response is missing ${field}.`);
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error(`Unsupported protocol: ${parsed.protocol}`);
    }
    return parsed.toString();
  } catch {
    throw new Error(`NASA observation response contains an invalid ${field}: ${value}`);
  }
}

async function fetchLiveEpic(signal?: AbortSignal): Promise<EarthObservation> {
  const response = await fetch('https://epic.gsfc.nasa.gov/api/natural', { signal });
  const records = await readJsonResponse<EpicRecord[]>(response, 'NASA EPIC');
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error('NASA EPIC returned no natural-color observations.');
  }
  const valid = records
    .filter((item) => typeof item.date === 'string' && typeof item.image === 'string' && item.image.length > 0)
    .map((record) => ({
      record,
      observedAt: new Date(`${String(record.date).replace(' ', 'T')}Z`)
    }))
    .filter((entry) => !Number.isNaN(entry.observedAt.getTime()));
  if (valid.length === 0) {
    throw new Error('NASA EPIC returned no valid dated observations.');
  }
  const latest = valid.reduce((best, item) => (item.observedAt > best.observedAt ? item : best));

  const y = String(latest.observedAt.getUTCFullYear());
  const m = String(latest.observedAt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(latest.observedAt.getUTCDate()).padStart(2, '0');

  return {
    source: 'NASA EPIC · NOAA DSCOVR',
    sourceUrl: 'https://epic.gsfc.nasa.gov/',
    observedAt: latest.observedAt,
    imageUrl: `https://epic.gsfc.nasa.gov/archive/natural/${y}/${m}/${d}/png/${encodeURIComponent(String(latest.record.image))}.png`,
    caption: typeof latest.record.caption === 'string' ? latest.record.caption : null,
    fetchedAt: new Date()
  };
}

/** Fetches a real full-disc Earth observation directly from NASA EPIC, falling back to the synced snapshot. */
export async function fetchEarthObservation(signal?: AbortSignal): Promise<EarthObservation> {
  try {
    return await fetchLiveEpic(signal);
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    const payload = await fetchStaticSnapshot<ObservationPayload>('earth-observation.json', signal);
    if (payload.source !== 'NASA EPIC · NOAA DSCOVR') throw new Error('NASA EPIC snapshot has an unexpected source label.');
    return {
      source: payload.source,
      sourceUrl: parseUrl(payload.sourceUrl, 'sourceUrl'),
      observedAt: parseDate(payload.observedAt, 'observedAt'),
      imageUrl: parseUrl(payload.imageUrl, 'imageUrl'),
      caption: typeof payload.caption === 'string' ? payload.caption : null,
      fetchedAt: parseDate(payload.fetchedAt, 'fetchedAt')
    };
  }
}

/** Reads the SDO latest observation metadata snapshot (HMI white-light + AIA EUV channels). */
export async function fetchSolarObservation(signal?: AbortSignal): Promise<SolarObservation> {
  const payload = await fetchStaticSnapshot<ObservationPayload>('solar-observation.json', signal);
  if (payload.source !== 'NASA SDO · AIA 171 Å') throw new Error('NASA SDO snapshot has an unexpected source label.');
  if (typeof payload.timestampNote !== 'string') throw new Error('NASA SDO snapshot is missing timestampNote.');
  const fallbackUrl = parseUrl(payload.imageUrl, 'imageUrl');
  const fallbackPublished = parseDate(payload.publishedAt, 'publishedAt');
  const channels: SolarObservationChannel[] = [];
  if (Array.isArray(payload.channels)) {
    for (const raw of payload.channels) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      if (item.id !== 'hmi' && item.id !== 'aia171' && item.id !== 'aia304') continue;
      if (typeof item.label !== 'string') continue;
      channels.push({
        id: item.id,
        label: item.label,
        imageUrl: parseUrl(item.imageUrl, `channels.${item.id}.imageUrl`),
        publishedAt: parseDate(item.publishedAt, `channels.${item.id}.publishedAt`)
      });
    }
  }
  if (channels.length === 0) {
    channels.push({
      id: 'aia171',
      label: 'AIA 171 Å · EUV Corona',
      imageUrl: fallbackUrl,
      publishedAt: fallbackPublished
    });
  }
  return {
    source: payload.source,
    sourceUrl: parseUrl(payload.sourceUrl, 'sourceUrl'),
    imageUrl: fallbackUrl,
    publishedAt: fallbackPublished,
    channels,
    fetchedAt: parseDate(payload.fetchedAt, 'fetchedAt'),
    timestampNote: payload.timestampNote
  };
}
