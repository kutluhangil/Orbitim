import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ALL_BODIES, type BodyId } from '../lib/ephemeris/bodies';
import { useFlight } from '../flight/useFlight';
import { fetchSpaceWeather } from '../services/nasaDonki';
import { AsteroidBelt } from './AsteroidBelt';
import { Comets } from './Comets';
import { MinorBodies } from './MinorBodies';
import { Spacecraft } from './Spacecraft';
import { Body } from './Body';
import { BodyLabels } from './BodyLabels';
import { OrbitPath } from './OrbitPath';
import { Starfield } from './Starfield';
import { CameraRig } from './CameraRig';
import { SatelliteLayer } from './SatelliteLayer';
import { LaplaceResonance } from './LaplaceResonance';
import { DsnLinks } from './DsnLinks';
import { DeepSkyMarkers } from './DeepSkyMarkers';
import { createPositionRegistry, updatePositions } from './bodyPositions';
import { useMinorObjectSelection } from './minorObjectSelection';
import { useSpacecraftSelection } from './spacecraftSelection';
import { useSolarActivity } from './solarActivity';
import { useSimTime } from './useSimTime';
import { useViewSettings } from './viewSettings';

/** Bodies with a heliocentric orbit worth tracing: the eight planets and the
 *  element-carried dwarf planets (Ceres, Pluto). Moons trace around their host. */
const ORBIT_WORLDS = ALL_BODIES.filter((b) => b.kind === 'planet' || b.kind === 'dwarf');

/**
 * Scene root. Owns the per-frame clock and the position registry; every other
 * scene component reads from them instead of touching the ephemeris directly.
 */
export function SolarSystem() {
  const registry = useMemo(() => createPositionRegistry(), []);
  const epoch = useRef(new Date());
  const target = useFlight((s) => s.target);
  const flyTo = useFlight((s) => s.flyTo);
  const orbitsVisible = useViewSettings((s) => s.orbitsVisible);
  const light = useViewSettings((s) => s.theme === 'light');
  const scientific = useViewSettings((s) => s.mode === 'scientific');

  // Seed solar corona/prominence activity from the DONKI snapshot on startup so
  // the Sun responds to observed activity in every experience mode, not only Now.
  useEffect(() => {
    if (useSolarActivity.getState().updatedAt) return;
    const controller = new AbortController();
    void fetchSpaceWeather(controller.signal)
      .then((snapshot) => {
        if (!controller.signal.aborted) useSolarActivity.getState().setSnapshot(snapshot);
      })
      .catch(() => {
        // Quiet solar baseline remains active when offline.
      });
    return () => controller.abort();
  }, []);

  useFrame((_, delta) => {
    useSimTime.getState().advance(delta);
    updatePositions(registry, useSimTime.getState().date, useViewSettings.getState().scaleMode);
  });

  return (
    <>
      {/* The star field is the space the scene sits in; the light theme replaces
          it with a plain field, so it is dropped rather than drawn over. */}
      {!light && <Starfield registry={registry} />}

      {/* The Sun is a 5772 K G2V star: in space its light is pure neutral white
          (#fffdf9), keeping clouds, ice rings and lunar regolith free of any
          artificial yellow atmospheric tint. Falloff uses a compressed exponent
          matched to log-compressed orbital distances, calibrated for AgX. */}
      <pointLight position={[0, 0, 0]} intensity={scientific ? 20 : 18.5} decay={0.55} color="#fffdf9" />
      {/* Deep-space night sides stay dark so terminators read with real Apollo/
          Cassini contrast (subtle secondary planetshine on moons is added in
          surfaceShading.ts). Light theme lifts fill for legibility on white. */}
      <ambientLight intensity={light ? 0.55 : scientific ? 0.005 : 0.015} />

      {orbitsVisible &&
        ORBIT_WORLDS.map((world) => (
          <OrbitPath key={world.id} id={world.id} date={epoch.current} highlighted={target === world.id} registry={registry} />
        ))}

      <AsteroidBelt />

      <MinorBodies registry={registry} />

      <Spacecraft />

      <Comets registry={registry} />

      {ALL_BODIES.map((body) => (
        <Body
          key={body.id}
          id={body.id}
          registry={registry}
          onSelect={(id: BodyId) => {
            useSpacecraftSelection.getState().clear();
            useMinorObjectSelection.getState().clear();
            flyTo(id);
          }}
        />
      ))}

      <BodyLabels
        registry={registry}
        onSelect={(id: BodyId) => {
          useSpacecraftSelection.getState().clear();
          useMinorObjectSelection.getState().clear();
          flyTo(id);
        }}
      />

      <SatelliteLayer registry={registry} />

      <LaplaceResonance registry={registry} />

      <DsnLinks registry={registry} />

      <DeepSkyMarkers />

      <CameraRig registry={registry} />
    </>
  );
}
