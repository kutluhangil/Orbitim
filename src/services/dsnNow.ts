import type { BodyId } from '../lib/ephemeris/bodies';
import { fetchStaticSnapshot } from './staticData';

export type DsnComplexId = 'gdscc' | 'mdscc' | 'cdscc';

export interface DsnSignal {
  direction: 'up' | 'down';
  active: boolean;
  signalType: string;
  dataRateBps: number | null;
  frequencyHz: number | null;
  band: string | null;
  power: number | null;
  spacecraftCode: string;
  spacecraftNaifId: number | null;
}

export interface DsnTarget {
  code: string;
  id: number | null;
  uplegRangeKm: number | null;
  downlegRangeKm: number | null;
  rtltSeconds: number | null;
}

export interface DsnDish {
  name: string;
  complexId: DsnComplexId;
  complexName: string;
  azimuthDeg: number | null;
  elevationDeg: number | null;
  windSpeedKmh: number | null;
  activity: string;
  isArray: boolean;
  signals: DsnSignal[];
  targets: DsnTarget[];
}

export interface DsnStation {
  id: DsnComplexId;
  friendlyName: string;
  timeUtcMs: number | null;
  dishes: DsnDish[];
}

export interface DsnActiveLink {
  id: string;
  dishName: string;
  complexId: DsnComplexId;
  complexName: string;
  spacecraftCode: string;
  displayName: string;
  spacecraftNaifId: number | null;
  /** Matched Orbitim 3D spacecraft id when tracked in the solar-system scene. */
  orbitimSpacecraftId: string | null;
  /** Matched Orbitim planet/moon host when the DSN target orbits a catalogued world. */
  orbitimBodyId: BodyId | null;
  hasUplink: boolean;
  hasDownlink: boolean;
  bands: string[];
  maxDownlinkRateBps: number | null;
  minDownlinkPowerDbm: number | null;
  maxUplinkPowerKw: number | null;
  rtltSeconds: number | null;
  activity: string;
}

export interface DsnSnapshot {
  stations: DsnStation[];
  activeLinks: DsnActiveLink[];
  timestampUtc: Date;
  fetchedAt: Date;
  source: 'NASA/JPL Deep Space Network Now';
  sourceUrl: string;
  live: boolean;
}

const DSN_XML_URL = 'https://eyes.nasa.gov/dsn/data/dsn.xml';
const DSN_UI_URL = 'https://eyes.nasa.gov/apps/dsn-now/';

/** Maps JPL NAIF spacecraft IDs (and standard DSN short codes) to Orbitim tracked spacecraft. */
const NAIF_TO_ORBITIM_CRAFT: Record<number, { craftId: string; name: string }> = {
  [-31]: { craftId: 'voyager1', name: 'Voyager 1' },
  [-32]: { craftId: 'voyager2', name: 'Voyager 2' },
  [-98]: { craftId: 'newhorizons', name: 'New Horizons' },
  [-96]: { craftId: 'parker', name: 'Parker Solar Probe' },
  [-170]: { craftId: 'jwst', name: 'James Webb' },
  [-121]: { craftId: 'bepicolombo', name: 'BepiColombo' },
  [-159]: { craftId: 'europaclipper', name: 'Europa Clipper' },
  [-28]: { craftId: 'juice', name: 'JUICE' },
  [-255]: { craftId: 'psyche', name: 'Psyche' },
  [-239]: { craftId: 'mmx', name: 'MMX' }
};

const CODE_TO_ORBITIM_CRAFT: Record<string, { craftId: string; name: string }> = {
  VGR1: { craftId: 'voyager1', name: 'Voyager 1' },
  VGR2: { craftId: 'voyager2', name: 'Voyager 2' },
  NHPC: { craftId: 'newhorizons', name: 'New Horizons' },
  SPP: { craftId: 'parker', name: 'Parker Solar Probe' },
  JWST: { craftId: 'jwst', name: 'James Webb' },
  BEPI: { craftId: 'bepicolombo', name: 'BepiColombo' },
  BC: { craftId: 'bepicolombo', name: 'BepiColombo' },
  EC: { craftId: 'europaclipper', name: 'Europa Clipper' },
  EUCL: { craftId: 'europaclipper', name: 'Europa Clipper' },
  JUIC: { craftId: 'juice', name: 'JUICE' },
  PSYC: { craftId: 'psyche', name: 'Psyche' },
  MMX: { craftId: 'mmx', name: 'MMX' }
};

/** Well-known DSN mission codes outside our 10 deep-space models, with friendly names & host world. */
const KNOWN_DSN_MISSIONS: Record<string, { name: string; bodyId?: BodyId }> = {
  LRO: { name: 'Lunar Reconnaissance Orbiter', bodyId: 'moon' },
  KPLO: { name: 'Danuri (KPLO)', bodyId: 'moon' },
  CAP: { name: 'CAPSTONE', bodyId: 'moon' },
  MRO: { name: 'Mars Reconnaissance Orbiter', bodyId: 'mars' },
  M01O: { name: 'Mars Odyssey', bodyId: 'mars' },
  MVN: { name: 'MAVEN', bodyId: 'mars' },
  TGO: { name: 'ExoMars TGO', bodyId: 'mars' },
  MEX: { name: 'Mars Express', bodyId: 'mars' },
  MSL: { name: 'Curiosity (MSL)', bodyId: 'mars' },
  M20: { name: 'Perseverance (Mars 2020)', bodyId: 'mars' },
  JNO: { name: 'Juno', bodyId: 'jupiter' },
  SOHO: { name: 'SOHO', bodyId: 'sun' },
  STA: { name: 'STEREO-A', bodyId: 'sun' },
  SOLO: { name: 'Solar Orbiter', bodyId: 'sun' },
  ACE: { name: 'ACE', bodyId: 'earth' },
  WIND: { name: 'Wind', bodyId: 'earth' },
  DSCO: { name: 'DSCOVR', bodyId: 'earth' },
  CHDR: { name: 'Chandra', bodyId: 'earth' },
  TESS: { name: 'TESS', bodyId: 'earth' },
  LUCY: { name: 'Lucy' },
  OSRX: { name: 'OSIRIS-APEX' },
  ORX: { name: 'OSIRIS-APEX' },
  BIOS: { name: 'BioSentinel' },
  HYB2: { name: 'Hayabusa2' },
  EMM: { name: 'Hope (EMM)', bodyId: 'mars' }
};

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function readXmlAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    attrs[m[1]] = decodeXmlEntities(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function parseFinite(value: string | undefined): number | null {
  if (!value || value === '' || value === '-1') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function parseSignedNaif(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n !== 0 ? n : null;
}

function normalizeComplexId(name: string | undefined): DsnComplexId {
  const lower = (name ?? '').toLowerCase();
  if (lower === 'mdscc') return 'mdscc';
  if (lower === 'cdscc') return 'cdscc';
  return 'gdscc';
}

function buildActiveLinks(stations: readonly DsnStation[]): DsnActiveLink[] {
  const links: DsnActiveLink[] = [];

  for (const station of stations) {
    for (const dish of station.dishes) {
      // Group signals per spacecraft on this dish (a single dish can track multiple craft in MSPA mode).
      const byCraft = new Map<string, { naifId: number | null; signals: DsnSignal[] }>();
      for (const sig of dish.signals) {
        if (!sig.active) continue;
        const code = sig.spacecraftCode.toUpperCase();
        if (!code || code === 'DSN' || code === 'TEST') continue;
        const bucket = byCraft.get(code) ?? { naifId: sig.spacecraftNaifId, signals: [] };
        if (bucket.naifId === null && sig.spacecraftNaifId !== null) bucket.naifId = sig.spacecraftNaifId;
        bucket.signals.push(sig);
        byCraft.set(code, bucket);
      }

      for (const [code, bucket] of byCraft.entries()) {
        const matchedCraft =
          (bucket.naifId !== null ? NAIF_TO_ORBITIM_CRAFT[bucket.naifId] : undefined) ??
          CODE_TO_ORBITIM_CRAFT[code];
        const known = KNOWN_DSN_MISSIONS[code];
        const target = dish.targets.find((t) => t.code.toUpperCase() === code) ?? dish.targets[0];

        const bands = Array.from(
          new Set(bucket.signals.map((s) => s.band).filter((b): b is string => Boolean(b && b !== 'none')))
        );
        const downSignals = bucket.signals.filter((s) => s.direction === 'down');
        const upSignals = bucket.signals.filter((s) => s.direction === 'up');

        const downRates = downSignals
          .map((s) => s.dataRateBps)
          .filter((v): v is number => v !== null && v > 0);
        const downPowers = downSignals
          .map((s) => s.power)
          .filter((v): v is number => v !== null && v > -300 && v < 50);
        const upPowers = upSignals
          .map((s) => s.power)
          .filter((v): v is number => v !== null && v > 0);

        links.push({
          id: `${dish.name}:${code}`,
          dishName: dish.name,
          complexId: station.id,
          complexName: station.friendlyName,
          spacecraftCode: code,
          displayName: matchedCraft?.name ?? known?.name ?? code,
          spacecraftNaifId: bucket.naifId,
          orbitimSpacecraftId: matchedCraft?.craftId ?? null,
          orbitimBodyId: known?.bodyId ?? null,
          hasUplink: upSignals.length > 0,
          hasDownlink: downSignals.length > 0,
          bands,
          maxDownlinkRateBps: downRates.length > 0 ? Math.max(...downRates) : null,
          minDownlinkPowerDbm: downPowers.length > 0 ? Math.max(...downPowers) : null,
          maxUplinkPowerKw: upPowers.length > 0 ? Math.max(...upPowers) : null,
          rtltSeconds: target && target.rtltSeconds !== null && target.rtltSeconds > 0 ? target.rtltSeconds : null,
          activity: dish.activity
        });
      }
    }
  }

  // Sort tracked 3D Orbitim spacecraft first, then by complex/dish name.
  return links.sort((a, b) => {
    if (Boolean(a.orbitimSpacecraftId) !== Boolean(b.orbitimSpacecraftId)) {
      return a.orbitimSpacecraftId ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });
}

/**
 * Parses NASA/JPL's official `dsn.xml` feed (works both in browser and Node.js
 * without requiring DOMParser).
 */
export function parseDsnXml(xml: string, live = true): DsnSnapshot {
  const stations: DsnStation[] = [];
  let currentStation: DsnStation | null = null;

  const tokenRe = /<(station|dish)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/dish>)/gi;
  for (let match = tokenRe.exec(xml); match; match = tokenRe.exec(xml)) {
    const tag = match[1].toLowerCase();
    const attrs = readXmlAttrs(match[2] ?? '');

    if (tag === 'station') {
      const id = normalizeComplexId(attrs.name);
      const timeRaw = Number(attrs.timeUTC);
      currentStation = {
        id,
        friendlyName: attrs.friendlyName || id.toUpperCase(),
        timeUtcMs: Number.isFinite(timeRaw) && timeRaw > 0 ? timeRaw : null,
        dishes: []
      };
      stations.push(currentStation);
      continue;
    }

    if (tag === 'dish' && currentStation) {
      const body = match[3] ?? '';
      const signals: DsnSignal[] = [];
      const targets: DsnTarget[] = [];

      const childRe = /<(upSignal|downSignal|target)\b([^>]*?)\/?\s*>/gi;
      for (let child = childRe.exec(body); child; child = childRe.exec(body)) {
        const childTag = child[1];
        const cAttrs = readXmlAttrs(child[2] ?? '');
        if (childTag === 'upSignal' || childTag === 'downSignal') {
          signals.push({
            direction: childTag === 'upSignal' ? 'up' : 'down',
            active: cAttrs.active === 'true',
            signalType: cAttrs.signalType || 'none',
            dataRateBps: parseFinite(cAttrs.dataRate),
            frequencyHz: parseFinite(cAttrs.frequency),
            band: cAttrs.band || null,
            power: parseFinite(cAttrs.power),
            spacecraftCode: (cAttrs.spacecraft || '').trim(),
            spacecraftNaifId: parseSignedNaif(cAttrs.spacecraftID)
          });
        } else if (childTag === 'target') {
          const targetId = Number(cAttrs.id);
          targets.push({
            code: (cAttrs.name || '').trim(),
            id: Number.isFinite(targetId) ? targetId : null,
            uplegRangeKm: parseFinite(cAttrs.uplegRange),
            downlegRangeKm: parseFinite(cAttrs.downlegRange),
            rtltSeconds: parseFinite(cAttrs.rtlt)
          });
        }
      }

      currentStation.dishes.push({
        name: attrs.name || 'DSS',
        complexId: currentStation.id,
        complexName: currentStation.friendlyName,
        azimuthDeg: parseFinite(attrs.azimuthAngle),
        elevationDeg: parseFinite(attrs.elevationAngle),
        windSpeedKmh: parseFinite(attrs.windSpeed),
        activity: attrs.activity || '',
        isArray: attrs.isArray === 'true',
        signals,
        targets
      });
    }
  }

  const tsMatch = xml.match(/<timestamp>(\d+)<\/timestamp>/i);
  const tsMs = tsMatch ? Number(tsMatch[1]) : NaN;
  const stationTs = stations.find((s) => s.timeUtcMs !== null)?.timeUtcMs ?? null;
  const timestampUtc = Number.isFinite(tsMs) ? new Date(tsMs) : stationTs ? new Date(stationTs) : new Date();

  return {
    stations,
    activeLinks: buildActiveLinks(stations),
    timestampUtc,
    fetchedAt: new Date(),
    source: 'NASA/JPL Deep Space Network Now',
    sourceUrl: DSN_UI_URL,
    live
  };
}

interface DsnStaticPayload {
  stations?: DsnStation[];
  timestampUtc?: string;
  fetchedAt?: string;
}

/**
 * Fetches live NASA/JPL DSN station telemetry directly from `eyes.nasa.gov`
 * (CORS `*`), falling back to the synced `public/data/dsn-now.json` snapshot.
 */
export async function fetchDsnNow(signal?: AbortSignal): Promise<DsnSnapshot> {
  try {
    const response = await fetch(`${DSN_XML_URL}?r=${Math.floor(Date.now() / 15_000)}`, { signal });
    if (!response.ok) throw new Error(`NASA DSN XML HTTP ${response.status}`);
    const xml = await response.text();
    if (!xml.includes('<dsn')) throw new Error('NASA DSN response did not contain a <dsn> document.');
    return parseDsnXml(xml, true);
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    const payload = await fetchStaticSnapshot<DsnStaticPayload>('dsn-now.json', signal);
    const stations = Array.isArray(payload.stations) ? payload.stations : [];
    const ts = payload.timestampUtc ? new Date(payload.timestampUtc) : new Date();
    const fetched = payload.fetchedAt ? new Date(payload.fetchedAt) : ts;
    return {
      stations,
      activeLinks: buildActiveLinks(stations),
      timestampUtc: Number.isNaN(ts.getTime()) ? new Date() : ts,
      fetchedAt: Number.isNaN(fetched.getTime()) ? new Date() : fetched,
      source: 'NASA/JPL Deep Space Network Now',
      sourceUrl: DSN_UI_URL,
      live: false
    };
  }
}

export function formatDataRate(bps: number | null): string {
  if (bps === null || bps <= 0) return '—';
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  if (bps >= 1_000) return `${(bps / 1_000).toFixed(1)} kbps`;
  return `${bps >= 100 ? Math.round(bps) : bps.toFixed(1)} bps`;
}
