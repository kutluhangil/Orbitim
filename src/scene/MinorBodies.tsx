import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { MINOR_BODIES, type MinorBody, type MinorBodyClass } from '../data/minorBodies';
import { orbitSample, propagateElements } from '../lib/ephemeris/cometOrbit';
import { heliocentricToScene } from '../lib/scale';
import { useFlight } from '../flight/useFlight';
import { effectiveSceneRadiusOf, type PositionRegistry } from './bodyPositions';
import { useMinorObjectSelection, writeMinorObjectPosition } from './minorObjectSelection';
import { useSpacecraftSelection } from './spacecraftSelection';
import { useSimTime } from './useSimTime';
import { useViewSettings } from './viewSettings';

/**
 * The named minor planets — the dwarf planets and the largest asteroids —
 * placed by their real orbital elements. Each is a symbolic marker with its
 * orbit traced behind it, not drawn to true size: at true scale Ceres is far
 * below a pixel from anywhere a camera can sit, the same reason the belt and the
 * satellites are drawn as points.
 */

const CLASS_COLOR: Record<MinorBodyClass, string> = {
  'dwarf-planet': '#d8b4fe',
  asteroid: '#c9b18c',
  'near-earth': '#fb7a4a'
};

/** Marker size in scene units. Dwarf planets read a touch larger than rocks. */
const CLASS_SIZE: Record<MinorBodyClass, number> = {
  'dwarf-planet': 1.5,
  asteroid: 1.0,
  'near-earth': 0.9
};

/** A soft round dot, drawn once and shared by every marker. */
let dotTexture: THREE.Texture | null = null;
function getDotTexture(): THREE.Texture {
  if (dotTexture) return dotTexture;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  dotTexture = new THREE.CanvasTexture(canvas);
  dotTexture.colorSpace = THREE.SRGBColorSpace;
  return dotTexture;
}

export function MinorBodies({ registry }: { registry: PositionRegistry }) {
  const dot = useMemo(getDotTexture, []);
  return (
    <group>
      {MINOR_BODIES.map((body) => (
        <MinorBodyMarker key={body.id} body={body} dot={dot} registry={registry} />
      ))}
    </group>
  );
}

function MinorBodyMarker({ body, dot, registry }: { body: MinorBody; dot: THREE.Texture; registry: PositionRegistry }) {
  const group = useRef<THREE.Group>(null);
  const labelRef = useRef<HTMLButtonElement>(null);
  const { camera, size } = useThree();
  const color = CLASS_COLOR[body.klass];
  const sizeVal = CLASS_SIZE[body.klass];
  const orbitsVisible = useViewSettings((s) => s.orbitsVisible);
  const light = useViewSettings((s) => s.theme === 'light');
  const selected = useMinorObjectSelection((s) => s.selected);
  const isSelected = selected?.kind === 'minor' && selected.id === body.id;
  const scratch = useMemo(() => ({ projSelf: new THREE.Vector3(), projOcc: new THREE.Vector3() }), []);

  const inspect = () => {
    useSpacecraftSelection.getState().clear();
    useMinorObjectSelection.getState().select('minor', body.id);
    useFlight.getState().returnToOverview();
  };

  const orbitPoints = useMemo(
    () =>
      orbitSample(body.elements, 400).map((v) => {
        const [x, y, z] = heliocentricToScene(v);
        return new THREE.Vector3(x, y, z);
      }),
    [body]
  );

  useFrame(() => {
    if (!group.current) return;
    const [x, y, z] = heliocentricToScene(propagateElements(body.elements, useSimTime.getState().date));
    group.current.position.set(x, y, z);
    writeMinorObjectPosition('minor', body.id, group.current.position);

    if (labelRef.current) {
      const flight = useFlight.getState();
      const { scaleMode, hudHidden } = useViewSettings.getState();
      let occluded = hudHidden;
      if (!occluded && flight.target && flight.phase !== 'overview') {
        const occPos = registry.get(flight.target);
        if (occPos) {
          const distSelf = camera.position.distanceTo(group.current.position);
          const distOcc = camera.position.distanceTo(occPos);
          if (distSelf > distOcc) {
            const perspective = camera as THREE.PerspectiveCamera;
            const tangent = 2 * Math.tan((perspective.fov * Math.PI) / 360);
            const occPxRadius = effectiveSceneRadiusOf(flight.target, scaleMode) / ((tangent * distOcc) / size.height);
            scratch.projSelf.copy(group.current.position).project(camera);
            scratch.projOcc.copy(occPos).project(camera);
            const dx = (scratch.projSelf.x - scratch.projOcc.x) * 0.5 * size.width;
            const dy = (scratch.projSelf.y - scratch.projOcc.y) * 0.5 * size.height;
            occluded = Math.hypot(dx, dy) < occPxRadius;
          }
        }
      }
      labelRef.current.style.opacity = occluded ? '0' : '1';
      labelRef.current.style.pointerEvents = occluded ? 'none' : 'auto';
    }
  });

  return (
    <group>
      {/* The orbit is in absolute scene coordinates and must stay put; only the
          marker rides the body's moving position. */}
      {orbitsVisible && (
        <Line points={orbitPoints} color={color} transparent opacity={isSelected ? 0.35 : 0.045} lineWidth={isSelected ? 1.1 : 0.55} depthWrite={false} />
      )}

      <group
        ref={group}
        onClick={(event) => {
          if (event.delta > 4) return;
          event.stopPropagation();
          inspect();
        }}
        onPointerOver={() => {
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <mesh>
          <sphereGeometry args={[Math.max(0.85, sizeVal * 0.7), 10, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>

        <sprite scale={[sizeVal, sizeVal, sizeVal]}>
          <spriteMaterial map={dot} color={color} transparent depthWrite={false} />
        </sprite>

        <Html position={[0, 1.4, 0]} center distanceFactor={26} zIndexRange={[10, 0]}>
          <button
            ref={labelRef}
            type="button"
            onClick={inspect}
            className={`cursor-pointer whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9px] uppercase tracking-[0.18em] transition-colors ${
              isSelected ? 'bg-white/15' : 'hover:bg-black/30'
            }`}
            style={{ color: light ? '#475569' : color }}
          >
            {body.name}
          </button>
        </Html>
      </group>
    </group>
  );
}
