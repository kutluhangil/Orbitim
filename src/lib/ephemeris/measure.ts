import { getBodyRecord, type BodyId } from './bodies';
import { auToKm, getHeliocentric, type EquatorialVec } from './positions';
import { SPACECRAFT, spacecraftPosition, type SpacecraftLiveState } from '../../data/spacecraft';

export const SPEED_OF_LIGHT_KM_S = 299_792.458;
export const LUNAR_DISTANCE_KM = 384_400;

export type MeasureTarget =
  | { kind: 'body'; id: BodyId }
  | { kind: 'spacecraft'; id: string };

export interface TravelBenchmark {
  id: 'light' | 'parker' | 'voyager1' | 'apollo' | 'airliner';
  speedKmS: number;
  seconds: number;
}

export interface PairMeasurement {
  distanceKm: number;
  distanceAu: number;
  lunarDistances: number;
  lightOneWaySec: number;
  lightRoundTripSec: number;
  benchmarks: TravelBenchmark[];
}

export const TRAVEL_SPEEDS_KM_S: ReadonlyArray<{ id: TravelBenchmark['id']; speedKmS: number }> = [
  { id: 'light', speedKmS: SPEED_OF_LIGHT_KM_S },
  { id: 'parker', speedKmS: 191.7 },
  { id: 'voyager1', speedKmS: 16.99 },
  { id: 'apollo', speedKmS: 10.8 },
  { id: 'airliner', speedKmS: 0.25 }
];

function heliocentricTargetAU(
  target: MeasureTarget,
  date: Date,
  liveSpacecraft: Record<string, SpacecraftLiveState>
): EquatorialVec {
  if (target.kind === 'body') {
    return getHeliocentric(target.id, date);
  }
  const craft = SPACECRAFT.find((c) => c.id === target.id);
  if (!craft) throw new Error(`Unknown spacecraft for distance measurement: ${target.id}`);
  return spacecraftPosition(craft, date, liveSpacecraft[craft.id]);
}

/**
 * Exact instantaneous 3D Euclidean separation between any two tracked Solar
 * System bodies or deep-space craft in the shared J2000 EQJ frame.
 */
export function measurePairSeparation(
  from: MeasureTarget,
  to: MeasureTarget,
  date: Date,
  liveSpacecraft: Record<string, SpacecraftLiveState> = {}
): PairMeasurement {
  const a = heliocentricTargetAU(from, date, liveSpacecraft);
  const b = heliocentricTargetAU(to, date, liveSpacecraft);
  const distanceAu = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const distanceKm = auToKm(distanceAu);
  const lunarDistances = distanceKm / LUNAR_DISTANCE_KM;
  const lightOneWaySec = distanceKm / SPEED_OF_LIGHT_KM_S;
  const lightRoundTripSec = lightOneWaySec * 2;
  const benchmarks: TravelBenchmark[] = TRAVEL_SPEEDS_KM_S.map((entry) => ({
    id: entry.id,
    speedKmS: entry.speedKmS,
    seconds: distanceKm / entry.speedKmS
  }));
  return {
    distanceKm,
    distanceAu,
    lunarDistances,
    lightOneWaySec,
    lightRoundTripSec,
    benchmarks
  };
}

/** Ratio of equatorial radii and spherical volumes between two catalogued worlds. */
export function compareBodySizes(idA: BodyId, idB: BodyId): {
  radiusAKm: number;
  radiusBKm: number;
  radiusRatio: number;
  volumeRatio: number;
} {
  const a = getBodyRecord(idA);
  const b = getBodyRecord(idB);
  const radiusRatio = a.radiusKm / b.radiusKm;
  return {
    radiusAKm: a.radiusKm,
    radiusBKm: b.radiusKm,
    radiusRatio,
    volumeRatio: Math.pow(radiusRatio, 3)
  };
}

export function formatTravelDuration(seconds: number, language: 'en' | 'tr'): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return language === 'tr' ? '0 sn' : '0 s';
  if (seconds < 60) {
    return `${seconds.toFixed(seconds < 10 ? 2 : 1)} ${language === 'tr' ? 'sn' : 's'}`;
  }
  const minutes = seconds / 60;
  if (minutes < 60) {
    return `${minutes.toFixed(1)} ${language === 'tr' ? 'dk' : 'min'}`;
  }
  const hours = minutes / 60;
  if (hours < 48) {
    return `${hours.toFixed(1)} ${language === 'tr' ? 'saat' : 'hr'}`;
  }
  const days = hours / 24;
  if (days < 365.25 * 2) {
    return `${days.toFixed(days < 30 ? 1 : 0)} ${language === 'tr' ? 'gün' : 'days'}`;
  }
  const years = days / 365.25;
  if (years < 1000) {
    return `${years.toFixed(years < 10 ? 2 : 1)} ${language === 'tr' ? 'yıl' : 'yr'}`;
  }
  return `${Math.round(years).toLocaleString(language === 'tr' ? 'tr-TR' : 'en-US')} ${language === 'tr' ? 'yıl' : 'yr'}`;
}
