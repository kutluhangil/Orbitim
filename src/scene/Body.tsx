import { Suspense, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { getBodyRecord, type BodyId } from '../lib/ephemeris/bodies';
import {
  getEarthCloudAngle,
  getEquatorialSceneFrame,
  getSpinAngle,
  getSpinAxis,
  getTidalLockAngle,
  getVisibleSurfaceAngle,
  isTidallyLockedMoon
} from '../lib/ephemeris/rotation';
import { useBodyTexture } from '../lib/textures/useBodyTexture';
import { lodFor, useFlight } from '../flight/useFlight';
import { useSimTime } from './useSimTime';
import { effectiveSceneRadiusOf, type PositionRegistry } from './bodyPositions';
import {
  EARTH_CLOUD_BASE_ALTITUDE_RATIO,
  EARTH_CLOUD_RELIEF_RATIO,
  mergePatches,
  useBodyShading
} from './surfaceShading';
import { useMoonRelief } from './moonRelief';
import { Rings } from './Rings';
import { SunGlow } from './SunGlow';
import { SunSurface } from './SunSurface';
import { SolarProminences } from './SolarProminences';
import { EnceladusPlume } from './EnceladusPlume';
import { Atmosphere } from './Atmosphere';
import { ATMOSPHERES } from './atmospheres';
import { AuroraLayer } from './AuroraLayer';
import { useViewSettings, type RenderQuality } from './viewSettings';
import { SurfaceSites } from './SurfaceSites';
import { NasaMoonModel } from './NasaMoonModel';
import { getExploration } from '../data/missions';
import { localizedBodyName, useTranslation } from '../ui/i18n';

interface BodyProps {
  id: BodyId;
  registry: PositionRegistry;
  onSelect: (id: BodyId) => void;
}

/** Segment count scales with level of detail and quality preset. */
const SEGMENTS: Record<RenderQuality, { far: number; near: number }> = {
  auto: { far: 48, near: 192 },
  '4k': { far: 64, near: 320 },
  '8k': { far: 96, near: 384 }
};

/**
 * Specular response by surface class. Regolith stays almost fully diffuse,
 * while deep cloud decks retain the broad, soft highlight seen in spacecraft
 * imagery. Earth supplies its own ocean/land roughness map.
 */
const SURFACE_ROUGHNESS: Partial<Record<BodyId, number>> = {
  mercury: 0.98,
  venus: 0.84,
  mars: 0.96,
  moon: 0.98,
  jupiter: 0.82,
  saturn: 0.84,
  uranus: 0.8,
  neptune: 0.78
};

/** Gentle physical normal-map scale per body (tangent-space relief). */
const NORMAL_SCALE: Partial<Record<BodyId, [number, number]>> = {
  moon: [0.85, 0.85],
  earth: [1.0, 1.0],
  mars: [0.95, 0.95]
};

/**
 * Elevation bounds from PDS MGS MOLA MEGT90N000EB: a global 16 px/degree
 * median-topography product in meters, converted to a linear 4K data map.
 * The actual height ratio is retained; the terrain is never artistically
 * amplified to make it read from system scale.
 */
const MARS_MOLA_MIN_KM = -8.206;
const MARS_MOLA_MAX_KM = 21.181;

export function Body({ id, registry, onSelect }: BodyProps) {
  const record = getBodyRecord(id);
  const group = useRef<THREE.Group>(null);
  const surface = useRef<THREE.Group>(null);
  const solidSurface = useRef<THREE.Group>(null);
  const clouds = useRef<THREE.Mesh>(null);
  const basisX = useMemo(() => new THREE.Vector3(), []);
  const basisY = useMemo(() => new THREE.Vector3(), []);
  const basisZ = useMemo(() => new THREE.Vector3(), []);
  const basisMatrix = useMemo(() => new THREE.Matrix4(), []);
  const tidallyLocked = isTidallyLockedMoon(id);

  // A pointer crossing a body flushes its name in for a couple of seconds. The
  // reveal removes itself when its own animation ends, so this is a single burst
  // per hover rather than a label that has to be dismissed.
  const [revealed, setRevealed] = useState(false);
  const { language } = useTranslation();

  const phase = useFlight((s) => s.phase);
  const target = useFlight((s) => s.target);
  const renderQuality = useViewSettings((s) => s.renderQuality);
  const venusRadar = useViewSettings((s) => s.venusRadar);
  const lightTheme = useViewSettings((s) => s.theme === 'light');
  const scaleMode = useViewSettings((s) => s.scaleMode);
  const hudHidden = useViewSettings((s) => s.hudHidden);
  const lod = lodFor(id, phase, target);
  const segments = SEGMENTS[renderQuality][lod];
  // NASA GLB assets are the close-inspection representation. Keeping each one
  // mounted in the overview eagerly parses every high-poly source model before
  // a visitor has chosen a moon, which competes with the live ephemeris and
  // first scene render for bandwidth and GPU memory.
  const nasaModelUrl = record.nasaModelUrl;
  const textures = useBodyTexture(id, lod);

  // A ringed planet takes its own ring's shadow across it. The ring lies in the
  // equatorial plane, so its world normal is the IAU north-pole direction in
  // the shared EQJ frame, mapped into scene axes. Radii are carried in scene
  // units for the shadow trace.
  const ringShadow = useMemo(() => {
    if (!record.rings) return null;
    const scale = effectiveSceneRadiusOf(id, scaleMode);
    const axis = getSpinAxis(id, useSimTime.getState().date);
    // Saturn's 8K radial opacity strip spans C/B/A (1.24–2.27 R_S); keep the
    // surface shadow lookup aligned to the strip bounds while the ring mesh
    // extends outward to the faint inner D and outer F rings.
    const innerR = id === 'saturn' ? 1.24 : record.rings.innerRadii;
    const outerR = id === 'saturn' ? 2.27 : record.rings.outerRadii;
    return {
      normal: new THREE.Vector3(axis.x, axis.z, -axis.y).normalize(),
      inner: scale * innerR,
      outer: scale * outerR,
      map: textures.ringMap
    };
  }, [id, record.rings, scaleMode, textures.ringMap]);

  // Irregular moons keep all three measured axes. Rapidly rotating planets keep
  // their equatorial bulge rather than being forced into a perfect sphere.
  const shapeScale = useMemo(
    () =>
      record.shapeAxesKm
        ? ([
            record.shapeAxesKm[0] / (2 * record.radiusKm),
            record.shapeAxesKm[1] / (2 * record.radiusKm),
            record.shapeAxesKm[2] / (2 * record.radiusKm)
          ] as const)
        : record.polarRadiusKm
          ? ([1, record.polarRadiusKm / record.radiusKm, 1] as const)
          : undefined,
    [record.polarRadiusKm, record.radiusKm, record.shapeAxesKm]
  );

  const shading = useBodyShading(
    id,
    registry,
    ATMOSPHERES[id]?.color ?? null,
    ATMOSPHERES[id]?.sunsetColor ?? null,
    textures.cloudMap,
    ringShadow,
    Boolean(textures.normalMap),
    shapeScale
  );
  const normalScale = useMemo(() => {
    const pair = NORMAL_SCALE[id] ?? [0.75, 0.75];
    return new THREE.Vector2(pair[0], pair[1]);
  }, [id]);
  const relief = useMoonRelief(id);
  const surfaceMaterial = useMemo(
    () => (relief ? mergePatches([shading.surface, relief]) : shading.surface),
    [shading.surface, relief]
  );

  const radius = effectiveSceneRadiusOf(id, scaleMode);
  const emissiveColor = useMemo(
    () => new THREE.Color(textures.emissiveMap ? '#ffcf87' : '#000000'),
    [textures.emissiveMap]
  );
  const displacementScale = id === 'mars' && textures.heightMap
    ? radius * (MARS_MOLA_MAX_KM - MARS_MOLA_MIN_KM) / record.radiusKm
    : 0;
  const displacementBias = id === 'mars' && textures.heightMap
    ? radius * MARS_MOLA_MIN_KM / record.radiusKm
    : 0;
  const isStar = record.kind === 'star';
  const atmosphere = id === 'venus' && venusRadar ? undefined : ATMOSPHERES[id];
  const worldPosition = registry.get(id)!;
  const sites = getExploration(id)?.sites ?? [];

  useFrame(() => {
    const position = registry.get(id);
    if (position && group.current) group.current.position.copy(position);

    const date = useSimTime.getState().date;
    const frame = getEquatorialSceneFrame(id, date);
    basisX.set(frame.xAxis.x, frame.xAxis.y, frame.xAxis.z);
    basisY.set(frame.yAxis.x, frame.yAxis.y, frame.yAxis.z);
    basisZ.set(frame.zAxis.x, frame.zAxis.y, frame.zAxis.z);
    basisMatrix.makeBasis(basisX, basisY, basisZ);
    if (group.current) group.current.quaternion.setFromRotationMatrix(basisMatrix);
    if (ringShadow) ringShadow.normal.copy(basisY);

    let solidSpin = getSpinAngle(id, date);
    if (tidallyLocked && position && record.parent) {
      const parentPos = registry.get(record.parent);
      if (parentPos) {
        solidSpin = getTidalLockAngle(position, parentPos, frame);
      }
    }
    const visibleSpin = tidallyLocked
      ? solidSpin
      : getVisibleSurfaceAngle(id, date, venusRadar);
    if (surface.current) surface.current.rotation.y = visibleSpin;
    if (solidSurface.current) solidSurface.current.rotation.y = solidSpin;
    if (clouds.current) clouds.current.rotation.y = getEarthCloudAngle(date);
  });

  return (
    <group ref={group}>
      <group
        ref={surface}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(id);
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          if (!revealed) setRevealed(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        {(() => {
          const sphereFallback = (
            <mesh scale={shapeScale}>
              <sphereGeometry args={[radius, segments, segments / 2]} />
              {isStar ? (
                <SunSurface map={textures.map} radius={radius} />
              ) : (
                <meshStandardMaterial
                  key={`${id}-${surfaceMaterial.customProgramCacheKey()}-${Boolean(textures.map)}-${Boolean(textures.normalMap)}-${Boolean(textures.emissiveMap)}-${Boolean(textures.roughnessMap)}-${Boolean(textures.heightMap)}`}
                  map={textures.map ?? undefined}
                  normalMap={textures.normalMap ?? undefined}
                  normalScale={normalScale}
                  /* The registry colour is the fallback for a body with neither a
                     published map nor a generated surface; anything that supplies its
                     own albedo must not be tinted by it a second time. */
                  color={textures.map || relief ? '#ffffff' : record.color}
                  emissiveMap={textures.emissiveMap ?? undefined}
                  emissive={emissiveColor}
                  /* Confined to the night side by the shading patch, the lights can
                     carry their real brightness instead of the dim average that kept
                     them from washing out the daylit hemisphere. */
                  emissiveIntensity={textures.emissiveMap ? 1.25 : 0}
                  /* Where a roughness map is supplied it carries the absolute value —
                     low over ocean for the sun-glint, matte over land — so the scalar
                     passes it through untouched. Everything else keeps the flat matte. */
                  roughnessMap={textures.roughnessMap ?? undefined}
                  roughness={textures.roughnessMap ? 1 : (SURFACE_ROUGHNESS[id] ?? 0.92)}
                  displacementMap={textures.heightMap ?? undefined}
                  displacementScale={displacementScale}
                  displacementBias={displacementBias}
                  metalness={0}
                  onBeforeCompile={surfaceMaterial.onBeforeCompile}
                  customProgramCacheKey={surfaceMaterial.customProgramCacheKey}
                />
              )}

              {isStar && <SolarProminences radius={radius} />}
              {id === 'enceladus' && <EnceladusPlume radius={radius} />}
            </mesh>
          );

          if (nasaModelUrl && lod === 'near') {
            return (
              <Suspense fallback={sphereFallback}>
                <NasaMoonModel url={nasaModelUrl} radius={radius} shading={shading.surface} />
              </Suspense>
            );
          }

          return sphereFallback;
        })()}
      </group>

      {/* Surface landing sites always ride the solid-crust rotation (important
          on Venus so Venera landers stay anchored to real crustal coordinates
          even when viewing the 4-day super-rotating cloud deck). */}
      <group ref={solidSurface}>
        {sites.length > 0 && phase === 'orbiting' && target === id && (
          <SurfaceSites sites={sites} radius={radius} />
        )}
      </group>

      {revealed && !hudHidden && (
        <Html center zIndexRange={[15, 5]} style={{ pointerEvents: 'none' }}>
          {/* Chrome pill, dark in both themes so the burst reads over a bright
              planet as clearly as over space. Lifted above the anchor so the
              name sits off the body rather than across its centre. */}
          <div
            onAnimationEnd={() => setRevealed(false)}
            className="body-name-reveal -translate-y-10 whitespace-nowrap rounded-full border border-sky-300/30 bg-black/60 px-3.5 py-1.5 text-[13px] font-light uppercase tracking-[0.28em] text-white shadow-lg shadow-black/40 backdrop-blur-md"
          >
            {localizedBodyName(language, id, record.name)}
          </div>
        </Html>
      )}

      {textures.cloudMap && (
        <mesh ref={clouds} scale={shapeScale}>
          <sphereGeometry
            args={[
              radius * (1 + EARTH_CLOUD_BASE_ALTITUDE_RATIO),
              segments,
              segments / 2
            ]}
          />
          {/* The grayscale plate is density, not colour. Feeding it to both the
              albedo and alpha slots attenuates thin clouds twice, so it only
              drives transparency and elevation while sunlight shades a clean
              white water-ice albedo. */}
          <meshStandardMaterial
            key={textures.cloudMap.uuid}
            alphaMap={textures.cloudMap}
            alphaTest={0.02}
            transparent
            opacity={0.96}
            color="#ffffff"
            roughness={1}
            metalness={0}
            displacementMap={textures.cloudMap}
            displacementScale={radius * EARTH_CLOUD_RELIEF_RATIO}
            depthWrite={false}
            onBeforeCompile={shading.clouds.onBeforeCompile}
            customProgramCacheKey={shading.clouds.customProgramCacheKey}
          />
        </mesh>
      )}

      {id === 'earth' && !lightTheme && lod === 'near' && (
        <AuroraLayer
          radius={radius}
          polarRatio={record.polarRadiusKm ? record.polarRadiusKm / record.radiusKm : 1}
          worldPosition={worldPosition}
        />
      )}

      {atmosphere && (
        <Atmosphere
          profile={atmosphere}
          radius={radius}
          polarRatio={record.polarRadiusKm ? record.polarRadiusKm / record.radiusKm : 1}
          worldPosition={worldPosition}
        />
      )}

      {record.rings && (
        <Rings record={record} radius={radius} map={textures.ringMap} worldPosition={worldPosition} />
      )}

      {isStar && <SunGlow radius={radius} />}
    </group>
  );
}
