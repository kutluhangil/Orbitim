import * as THREE from 'three';
import { ALL_BODIES, getBodyRecord, type BodyId } from '../lib/ephemeris/bodies';
import { getHeliocentric, moonDirection } from '../lib/ephemeris/positions';
import {
  heliocentricToScene,
  kmToSceneRadius,
  moonOrbitToScene,
  trueLocalMoonOrbitToScene,
  trueLocalMoonRadiusToScene
} from '../lib/scale';
import type { ScaleMode } from './viewSettings';

/**
 * World-space position of every body for a single instant. Written once per
 * frame by the scene root and read by the camera rig, labels and info panel, so
 * nothing recomputes ephemeris independently.
 */
export type PositionRegistry = Map<BodyId, THREE.Vector3>;

export function createPositionRegistry(): PositionRegistry {
  return new Map(ALL_BODIES.map((b) => [b.id, new THREE.Vector3()]));
}

export function sceneRadiusOf(id: BodyId): number {
  return kmToSceneRadius(getBodyRecord(id).radiusKm);
}

/**
 * Effective scene radius respecting the active scale mode.
 * In `'true-local'` mode, moons take their exact 1:1 physical radius ratio
 * relative to their parent planet so planet–moon systems read at true scale.
 */
export function effectiveSceneRadiusOf(id: BodyId, scaleMode: ScaleMode = 'navigation'): number {
  const record = getBodyRecord(id);
  if (scaleMode === 'true-local' && record.kind === 'moon' && record.parent) {
    const parent = getBodyRecord(record.parent);
    return trueLocalMoonRadiusToScene(record.radiusKm, sceneRadiusOf(record.parent), parent.radiusKm);
  }
  return kmToSceneRadius(record.radiusKm);
}

/** Recomputes every body position in place. Allocates nothing per frame. */
export function updatePositions(
  registry: PositionRegistry,
  date: Date,
  scaleMode: ScaleMode = 'navigation'
): void {
  for (const record of ALL_BODIES) {
    const target = registry.get(record.id)!;

    if (record.kind === 'moon') {
      const parent = registry.get(record.parent!)!;
      const parentRecord = getBodyRecord(record.parent!);
      const parentRadius = sceneRadiusOf(record.parent!);
      const distance =
        scaleMode === 'true-local'
          ? trueLocalMoonOrbitToScene(record.orbitRadiusKm!, parentRadius, parentRecord.radiusKm)
          : moonOrbitToScene(
              record.orbitRadiusKm!,
              parentRadius,
              parentRecord.radiusKm,
              parentRecord.rings?.outerRadii
            );

      // Where a real theory exists, place the moon on its true instantaneous
      // bearing and compress only the radius. The direction is an equatorial-of-
      // J2000 unit vector, mapped to scene axes the same way heliocentricToScene
      // maps a heliocentric one: equatorial z becomes scene y.
      const direction = moonDirection(record.id, date);
      if (direction) {
        target.set(
          parent.x + direction.x * distance,
          parent.y + direction.z * distance,
          parent.z - direction.y * distance
        );
        continue;
      }

      // No shipped theory: a mean circular orbit at the correct radius, period
      // and inclination. The absolute phase is not anchored to an epoch, so the
      // longitude is representative rather than observed.
      const angle = (date.getTime() / 86400000 / record.orbitDays!) * 2 * Math.PI;
      const inclination = (record.orbitInclinationDeg! * Math.PI) / 180;
      target.set(
        parent.x + distance * Math.cos(angle),
        parent.y + distance * Math.sin(angle) * Math.sin(inclination),
        parent.z - distance * Math.sin(angle) * Math.cos(inclination)
      );
      continue;
    }

    const [x, y, z] = heliocentricToScene(getHeliocentric(record.id, date));
    target.set(x, y, z);
  }
}
