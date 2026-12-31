import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { propagate } from 'satellite.js';
import type { SatelliteData } from '../services/tle';
import { assetUrl } from '../lib/assets';
import { getSpinAxis } from '../lib/ephemeris/rotation';
import { useFlight } from '../flight/useFlight';
import { useSimTime } from './useSimTime';
import { useViewSettings } from './viewSettings';
import { getSatelliteGroup, useSatelliteGroups } from './satelliteGroups';
import { useSatelliteSelection } from './satelliteSelection';
import { useSiteSelection } from './siteSelection';
import { SatelliteFocus } from './SatelliteFocus';
import { EARTH_SCENE_RADIUS, KM_TO_SCENE, SGP4_EARTH_RADIUS_KM } from './satelliteFrame';
import { graphicsTier, isTouchPrimary } from '../lib/device';
import type { PositionRegistry } from './bodyPositions';

/**
 * Shared off-main-thread SGP4 propagator worker for all active Earth satellite
 * constellations. Positions arrive via Transferable Float32Arrays so the main
 * WebGL thread never runs thousands of SGP4 evaluations per frame.
 */
interface WorkerPositionsEvent {
  type: 'positions';
  groupId: string;
  positions: Float32Array;
}

const workerListeners = new Map<string, (positions: Float32Array) => void>();
let sharedPropagator: Worker | null = null;
let workerUnavailable = false;

function getPropagatorWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === 'undefined') return null;
  if (!sharedPropagator) {
    try {
      sharedPropagator = new Worker(
        new URL('../workers/satellitePropagator.worker.ts', import.meta.url),
        { type: 'module' }
      );
      sharedPropagator.onmessage = ({ data }: MessageEvent<WorkerPositionsEvent>) => {
        if (data?.type !== 'positions') return;
        workerListeners.get(data.groupId)?.(data.positions);
      };
      sharedPropagator.onerror = () => {
        workerUnavailable = true;
        sharedPropagator?.terminate();
        sharedPropagator = null;
      };
    } catch {
      workerUnavailable = true;
      return null;
    }
  }
  return sharedPropagator;
}

/** Fallback slicing only if Web Workers are unavailable in the environment. */
const FALLBACK_SLICES = graphicsTier === 'low' ? 8 : 4;
/** Minimum interval between worker propagation dispatches per group (ms). */
const WORKER_STEP_MS = graphicsTier === 'low' ? 90 : 32;

const PICK_FRACTION = isTouchPrimary ? 0.016 : 0.007;

const SATELLITE_VERTEX_DECLARATIONS = /* glsl */ `
  attribute float aPhase;
  uniform float uTime;
  varying float vPulse;
`;

const SATELLITE_POINT_SIZE = /* glsl */ `
  vPulse = 0.8 + sin( uTime * ( 1.4 + aPhase * 0.9 ) + aPhase * 6.2831853 ) * 0.2;
  gl_PointSize = size * vPulse;
`;

const SATELLITE_POINT_COLOR = /* glsl */ `
  #include <color_fragment>
  diffuseColor.rgb *= 0.7 + vPulse * 0.6;
`;

function satelliteGlowPatch(uniforms: { uTime: { value: number } }) {
  return {
    onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `${SATELLITE_VERTEX_DECLARATIONS}\nvoid main() {`)
        .replace('gl_PointSize = size;', SATELLITE_POINT_SIZE);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying float vPulse;\nvoid main() {')
        .replace('#include <color_fragment>', SATELLITE_POINT_COLOR);
    },
    customProgramCacheKey: () => 'orbitim-satellite-points'
  };
}

interface SatelliteLayerProps {
  registry: PositionRegistry;
}

interface HoveredSatellite {
  key: string;
  groupId: string;
  name: string;
  color: string;
  index: number;
  attribute: THREE.BufferAttribute;
}

export function SatelliteLayer({ registry }: SatelliteLayerProps) {
  const target = useFlight((s) => s.target);
  const phase = useFlight((s) => s.phase);
  const engaged = target === 'earth' && phase !== 'overview';
  const enabled = useSatelliteGroups((s) => s.enabled);
  const light = useViewSettings((s) => s.theme === 'light');
  const group = useRef<THREE.Group>(null);
  const hoverMarker = useRef<THREE.Group>(null);
  const pole = useMemo(() => new THREE.Vector3(), []);
  const north = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const { camera, raycaster } = useThree();
  const [hovered, setHovered] = useState<HoveredSatellite | null>(null);
  const hoveredKeyRef = useRef<string | null>(null);

  const handleHover = useCallback((next: HoveredSatellite) => {
    if (hoveredKeyRef.current === next.key) return;
    hoveredKeyRef.current = next.key;
    setHovered(next);
  }, []);

  const handleHoverEnd = useCallback((groupId: string) => {
    if (!hoveredKeyRef.current?.startsWith(`${groupId}:`)) return;
    hoveredKeyRef.current = null;
    setHovered(null);
  }, []);

  useEffect(() => {
    if (!engaged) {
      useSatelliteSelection.getState().clear();
      hoveredKeyRef.current = null;
      setHovered(null);
    }
  }, [engaged]);

  const hasHover = hovered !== null;
  useEffect(() => {
    if (!hasHover) return;
    document.body.style.cursor = 'pointer';
    return () => {
      document.body.style.cursor = '';
    };
  }, [hasHover]);

  useFrame(() => {
    if (!engaged || !group.current) return;
    const earth = registry.get('earth')!;
    group.current.position.copy(earth);
    const axis = getSpinAxis('earth', useSimTime.getState().date);
    pole.set(axis.x, axis.z, -axis.y).normalize();
    group.current.quaternion.setFromUnitVectors(north, pole);

    if (hovered && hoverMarker.current) {
      const x = hovered.attribute.getX(hovered.index);
      const y = hovered.attribute.getY(hovered.index);
      const z = hovered.attribute.getZ(hovered.index);
      if (x === 0 && y === 0 && z === 0) {
        hoveredKeyRef.current = null;
        setHovered(null);
      } else {
        hoverMarker.current.position.set(x, y, z);
      }
    }

    const height = Math.max(0.02, camera.position.distanceTo(earth) - EARTH_SCENE_RADIUS);
    raycaster.params.Points.threshold = height * PICK_FRACTION;
  });

  if (!engaged) return null;

  return (
    <group ref={group}>
      {enabled.map((id) => (
        <SatelliteGroupPoints key={id} groupId={id} onHover={handleHover} onHoverEnd={handleHoverEnd} />
      ))}

      {hovered && (
        <group
          ref={hoverMarker}
          position={[
            hovered.attribute.getX(hovered.index),
            hovered.attribute.getY(hovered.index),
            hovered.attribute.getZ(hovered.index)
          ]}
        >
          <Html center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div
              className={`pointer-events-none flex -translate-y-4 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] ${
                light ? 'apple-glass-light text-slate-800' : 'apple-glass-pill text-white/95'
              }`}
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: hovered.color }}
                aria-hidden
              />
              <span>{hovered.name}</span>
            </div>
          </Html>
        </group>
      )}

      <SatelliteFocus />
    </group>
  );
}

const spriteLoader = new THREE.TextureLoader();
const spriteCache = new Map<string, THREE.Texture>();

function useSatelliteSprite(glyph: string): THREE.Texture | null {
  const url = assetUrl(`/sprites/sat-${glyph}.webp`);
  const [texture, setTexture] = useState<THREE.Texture | null>(() => spriteCache.get(url) ?? null);

  useEffect(() => {
    const cached = spriteCache.get(url);
    if (cached) {
      setTexture(cached);
      return;
    }
    let live = true;
    spriteLoader.load(url, (loaded) => {
      loaded.colorSpace = THREE.SRGBColorSpace;
      spriteCache.set(url, loaded);
      if (live) setTexture(loaded);
    });
    return () => {
      live = false;
    };
  }, [url]);

  return texture;
}

/**
 * One constellation propagated off the main thread in `satellitePropagator.worker.ts`.
 * Falls back transparently to sliced main-thread propagation if Workers are unavailable.
 */
function SatelliteGroupPoints({
  groupId,
  onHover,
  onHoverEnd
}: {
  groupId: string;
  onHover: (sat: HoveredSatellite) => void;
  onHoverEnd: (groupId: string) => void;
}) {
  const definition = getSatelliteGroup(groupId);
  const sprite = useSatelliteSprite(definition.glyph);
  const load = useSatelliteGroups((s) => s.load);
  const satellites = useSatelliteGroups((s) => s.sets[groupId]) as SatelliteData[] | undefined;
  const points = useRef<THREE.Points>(null);
  const select = useSatelliteSelection((s) => s.select);

  useEffect(() => {
    load(groupId);
  }, [groupId, load]);

  useEffect(() => () => onHoverEnd(groupId), [groupId, onHoverEnd]);

  const count = satellites?.length ?? 0;
  const positions = useMemo(() => new Float32Array(Math.max(count, 1) * 3), [count]);
  const phases = useMemo(
    () => Float32Array.from({ length: Math.max(count, 1) }, (_, index) => (Math.sin(index * 19.31 + 0.7) + 1) / 2),
    [count]
  );
  const cursor = useRef(0);
  const inFlight = useRef(false);
  const lastDispatchMs = useRef(0);
  const lastSimTimeMs = useRef<number | null>(null);
  const glowUniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const glowPatch = useMemo(() => satelliteGlowPatch(glowUniforms), [glowUniforms]);

  // Register this group's TLEs with the background SGP4 worker and bind its position receiver.
  useEffect(() => {
    if (!satellites || satellites.length === 0) return;
    const worker = getPropagatorWorker();
    if (!worker) return;

    inFlight.current = false;
    lastSimTimeMs.current = null;

    workerListeners.set(groupId, (incoming) => {
      inFlight.current = false;
      const geometry = points.current?.geometry;
      if (!geometry) return;
      const attribute = geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!attribute || attribute.array.length !== incoming.length) return;
      (attribute.array as Float32Array).set(incoming);
      attribute.needsUpdate = true;
    });

    worker.postMessage({
      type: 'setGroup',
      groupId,
      tles: satellites.map((s) => ({ line1: s.tleLine1, line2: s.tleLine2 }))
    });

    // Request an immediate first propagation so satellites appear on frame 1.
    inFlight.current = true;
    lastDispatchMs.current = performance.now();
    lastSimTimeMs.current = useSimTime.getState().date.getTime();
    worker.postMessage({
      type: 'propagate',
      groupId,
      timeMs: lastSimTimeMs.current,
      kmToScene: KM_TO_SCENE
    });

    return () => {
      workerListeners.delete(groupId);
      worker.postMessage({ type: 'removeGroup', groupId });
    };
  }, [groupId, satellites]);

  useEffect(() => {
    const geometry = points.current?.geometry;
    if (!geometry || !satellites || satellites.length === 0) return;

    let apogeeKm = 0;
    for (const item of satellites) {
      apogeeKm = Math.max(apogeeKm, (item.satrec.alta + 1) * SGP4_EARTH_RADIUS_KM);
    }
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), apogeeKm * KM_TO_SCENE);
  }, [satellites]);

  useFrame(({ clock }) => {
    if (!satellites || satellites.length === 0 || !points.current) return;
    glowUniforms.uTime.value = clock.elapsedTime;

    const date = useSimTime.getState().date;
    const simMs = date.getTime();
    const worker = getPropagatorWorker();

    if (worker) {
      const now = performance.now();
      if (!inFlight.current && simMs !== lastSimTimeMs.current && now - lastDispatchMs.current >= WORKER_STEP_MS) {
        inFlight.current = true;
        lastDispatchMs.current = now;
        lastSimTimeMs.current = simMs;
        worker.postMessage({
          type: 'propagate',
          groupId,
          timeMs: simMs,
          kmToScene: KM_TO_SCENE
        });
      }
      return;
    }

    // Main-thread fallback only when Workers are unsupported.
    const attribute = points.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const slice = Math.ceil(satellites.length / FALLBACK_SLICES);
    const start = cursor.current;
    const end = Math.min(start + slice, satellites.length);
    cursor.current = end >= satellites.length ? 0 : end;

    for (let i = start; i < end; i++) {
      const eci = propagate(satellites[i].satrec, date)?.position;
      if (!eci) {
        attribute.setXYZ(i, 0, 0, 0);
        continue;
      }
      attribute.setXYZ(i, eci.x * KM_TO_SCENE, eci.z * KM_TO_SCENE, -eci.y * KM_TO_SCENE);
    }
    attribute.needsUpdate = true;
  });

  if (!satellites || satellites.length === 0) return null;

  const onPick = (event: ThreeEvent<MouseEvent>) => {
    if (event.index === undefined) return;
    const data = satellites[event.index];
    if (!data) return;
    if (!propagate(data.satrec, useSimTime.getState().date)) return;

    event.stopPropagation();
    useSiteSelection.getState().clear();
    select({ groupId, data });
  };

  const onHoverMove = (event: ThreeEvent<PointerEvent>) => {
    if (event.index === undefined || !points.current) return;
    const data = satellites[event.index];
    if (!data) return;
    const attr = points.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const x = attr.getX(event.index);
    const y = attr.getY(event.index);
    const z = attr.getZ(event.index);
    if (x === 0 && y === 0 && z === 0) {
      onHoverEnd(groupId);
      return;
    }
    event.stopPropagation();
    onHover({
      key: `${groupId}:${event.index}`,
      groupId,
      name: data.name,
      color: definition.color,
      index: event.index,
      attribute: attr
    });
  };

  const onHoverOut = () => {
    onHoverEnd(groupId);
  };

  return (
    <points ref={points} onClick={onPick} onPointerMove={onHoverMove} onPointerOut={onHoverOut}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aPhase" args={[phases, 1]} />
      </bufferGeometry>
      <pointsMaterial
        color={definition.color}
        map={sprite ?? undefined}
        size={groupId === 'stations' ? 0.022 : 0.013}
        sizeAttenuation
        transparent
        opacity={0.86}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
        onBeforeCompile={glowPatch.onBeforeCompile}
        customProgramCacheKey={glowPatch.customProgramCacheKey}
      />
    </points>
  );
}
