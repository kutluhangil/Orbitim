import type { EquatorialVec } from '../lib/ephemeris/positions';
import { fetchStaticSnapshot } from './staticData';

export interface HorizonsState {
  target: string;
  at: Date;
  position: EquatorialVec;
  /** Heliocentric EQJ velocity vector in AU/day, when published in the snapshot. */
  velocity?: EquatorialVec;
  source: string;
}

interface HorizonsEntry {
  target?: unknown;
  at?: unknown;
  position?: unknown;
  velocity?: unknown;
  source?: unknown;
}

function isVec3(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function parseEntry(target: string, payload: HorizonsEntry | undefined): HorizonsState {
  if (
    !payload ||
    typeof payload.target !== 'string' ||
    typeof payload.at !== 'string' ||
    !isVec3(payload.position) ||
    typeof payload.source !== 'string'
  ) {
    throw new Error(`Horizons snapshot does not contain a valid state vector for ${target}.`);
  }
  const epoch = new Date(payload.at);
  if (Number.isNaN(epoch.getTime())) throw new Error('Horizons snapshot did not contain a valid epoch.');
  const velocity = isVec3(payload.velocity)
    ? { x: payload.velocity[0], y: payload.velocity[1], z: payload.velocity[2] }
    : undefined;
  return {
    target: payload.target,
    at: epoch,
    position: { x: payload.position[0], y: payload.position[1], z: payload.position[2] },
    ...(velocity ? { velocity } : {}),
    source: payload.source
  };
}

/** Fetches the full Horizons snapshot in one request and validates all requested targets. */
export async function fetchAllHorizonsStates(targets: readonly string[]): Promise<HorizonsState[]> {
  const snapshot = await fetchStaticSnapshot<Record<string, HorizonsEntry>>('horizons.json');
  return targets.map((target) => parseEntry(target, snapshot[target]));
}

export async function fetchHorizonsState(target: string, _at: Date): Promise<HorizonsState> {
  const snapshot = await fetchStaticSnapshot<Record<string, HorizonsEntry>>('horizons.json');
  return parseEntry(target, snapshot[target]);
}
