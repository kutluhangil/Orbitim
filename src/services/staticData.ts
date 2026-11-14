import { assetUrl } from '../lib/assets';

const NASA_KEY_STORAGE = 'orbitim.nasaApiKey';

/** Reads an optional user-supplied NASA API key stored strictly in this browser. */
export function getUserNasaApiKey(): string | null {
  try {
    const raw = window.localStorage.getItem(NASA_KEY_STORAGE)?.trim();
    return raw && raw.length > 0 ? raw : null;
  } catch {
    return null;
  }
}

/** Saves or clears an optional user-supplied NASA API key in localStorage. */
export function setUserNasaApiKey(key: string | null): void {
  try {
    const trimmed = key?.trim() ?? '';
    if (trimmed.length === 0) {
      window.localStorage.removeItem(NASA_KEY_STORAGE);
    } else {
      window.localStorage.setItem(NASA_KEY_STORAGE, trimmed);
    }
  } catch (cause) {
    console.warn('Orbitim could not persist the NASA API key in localStorage.', cause);
  }
}

/**
 * Parses a JSON response safely after reading raw text so HTML 404/gateway pages
 * surface clear diagnostic errors instead of opaque JSON SyntaxErrors.
 */
export async function readJsonResponse<T>(response: Response, label: string): Promise<T> {
  const body = await response.text();
  if (!response.ok) {
    const preview = body.replace(/\s+/g, ' ').trim().slice(0, 180);
    throw new Error(`${label} returned HTTP ${response.status}${preview ? `: ${preview}` : ''}`);
  }
  try {
    return JSON.parse(body) as T;
  } catch {
    const preview = body.replace(/\s+/g, ' ').trim().slice(0, 180);
    throw new Error(`${label} returned non-JSON payload${preview ? `: ${preview}` : ''}`);
  }
}

/** Loads a build-time / workflow-synced static snapshot from `public/data/<file>`. */
export async function fetchStaticSnapshot<T>(filename: string, signal?: AbortSignal): Promise<T> {
  const url = assetUrl(`/data/${filename.replace(/^\/+/, '')}`);
  const response = await fetch(url, { signal });
  return readJsonResponse<T>(response, `Snapshot /data/${filename}`);
}
