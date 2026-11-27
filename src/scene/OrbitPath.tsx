import { useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import { getBodyRecord, type BodyId } from '../lib/ephemeris/bodies';
import { getBodyState } from '../lib/ephemeris/positions';
import { heliocentricToScene } from '../lib/scale';

/** Orbital periods in days, used only to sample one full revolution. */
const PERIOD_DAYS: Record<string, number> = {
  mercury: 87.97,
  venus: 224.7,
  earth: 365.256,
  mars: 686.98,
  ceres: 1680.05,
  jupiter: 4332.59,
  saturn: 10759.22,
  uranus: 30688.5,
  neptune: 60182,
  pluto: 90560
};

const SLATE_SKY = new THREE.Color('#94a3b8');

interface OrbitPathProps {
  id: BodyId;
  /** Instant the path is sampled around; the trace itself is time-independent. */
  date: Date;
  highlighted: boolean;
}

/**
 * The traced path is the body's real orbit, sampled from the ephemeris across
 * one full period and passed through the same scale transform as the body, so
 * the planet always sits exactly on its own line.
 */
export function OrbitPath({ id, date, highlighted }: OrbitPathProps) {
  const record = getBodyRecord(id);

  const trace = useMemo(() => {
    const period = PERIOD_DAYS[id];
    if (!period) return null;
    const samples = 512;
    const points: THREE.Vector3[] = [];
    const vertexColors: [number, number, number, number][] = [];

    const base = new THREE.Color(record.color);
    const muted = base.clone().lerp(SLATE_SKY, 0.45);
    const wakeTint = muted.clone().lerp(base, 0.32);
    const farTint = muted.clone().lerp(SLATE_SKY, 0.38);
    const tint = new THREE.Color();

    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const sampleDate = new Date(date.getTime() + u * period * 86400000);
      const [x, y, z] = heliocentricToScene(getBodyState(id, sampleDate).heliocentric);
      points.push(new THREE.Vector3(x, y, z));

      const glow = Math.pow(0.5 + 0.5 * Math.cos(u * Math.PI * 2), 1.35);
      tint.copy(farTint).lerp(wakeTint, glow);
      const alpha = 0.16 + 0.84 * glow;
      vertexColors.push([tint.r, tint.g, tint.b, alpha]);
    }
    return { points, vertexColors };
    // The trace is recomputed only when the body changes; a fixed epoch keeps
    // the line stable while simulated time runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, record.color]);

  if (!trace) return null;

  return (
    <Line
      points={trace.points}
      vertexColors={trace.vertexColors}
      transparent
      /* The traces are scaffolding, not subject: faint enough that the planets
         and the star field read first, and only the focused orbit is drawn up
         to where it can be followed by eye. */
      opacity={highlighted ? 0.28 : 0.11}
      lineWidth={highlighted ? 1.05 : 0.7}
      depthWrite={false}
    />
  );
}
