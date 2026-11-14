import type { EquatorialVec } from '../lib/ephemeris/positions';
import { fetchStaticSnapshot } from './staticData';

export interface HorizonsState {
  target: string;
  at: Date;
  position: EquatorialVec;
  source: string;
}

interface HorizonsEntry {
  target?: unknown;
  at?: unknown;
  position?: unknown;
  source?: unknown;
}

export async function fetchHorizonsState(target: string, _at: Date): Promise<HorizonsState> {
  const snapshot = await fetchStaticSnapshot<Record<string, HorizonsEntry>>('horizons.json');
  const payload = snapshot[target];
  if (!payload || typeof payload.target !== 'string' || typeof payload.at !== 'string'
    || !Array.isArray(payload.position) || payload.position.length !== 3
    || !payload.position.every((value) => typeof value === 'number' && Number.isFinite(value))
    || typeof payload.source !== 'string') {
    throw new Error(`Horizons snapshot does not contain a valid state vector for ${target}.`);
  }
  const epoch = new Date(payload.at);
  if (Number.isNaN(epoch.getTime())) throw new Error('Horizons snapshot did not contain a valid epoch.');
  return {
    target: payload.target,
    at: epoch,
    position: { x: payload.position[0], y: payload.position[1], z: payload.position[2] },
    source: payload.source
  };
}
