import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { COMETS, type Comet } from '../data/comets';
import { orbitSample, propagateElements, semiMajorAxisAU } from '../lib/ephemeris/cometOrbit';
import { heliocentricToScene } from '../lib/scale';
import { useFlight } from '../flight/useFlight';
import { effectiveSceneRadiusOf, type PositionRegistry } from './bodyPositions';
import { useMinorObjectSelection, writeMinorObjectPosition } from './minorObjectSelection';
import { useSpacecraftSelection } from './spacecraftSelection';
import { useSimTime } from './useSimTime';
import { useViewSettings } from './viewSettings';
import { assetUrl } from '../lib/assets';

/**
 * Comets carried on their real orbits. The nucleus rides the published two-body
 * ellipse; the coma and tail are the two effect sprites, grown from the object's
 * heliocentric distance so a comet is a faint far point most of the time and
 * only unfurls a tail as it nears the Sun — the way the real ones behave.
 *
 * The tail always streams anti-sunward. The Sun sits at the scene origin, so the
 * anti-solar direction is simply the comet's own position vector, and the tail
 * plane is billboarded about that axis to keep its face toward the camera.
 */

/** Semi-major axis, AU, beyond which the full orbit ellipse is not drawn: a
 *  two-thousand-year comet's aphelion is off the edge of the whole scene. */
const ORBIT_DRAW_LIMIT_AU = 40;

/** Loaded effect textures, shared across every comet. */
const effectCache = new Map<string, THREE.Texture>();

function useEffectTexture(url: string): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(() => effectCache.get(url) ?? null);
  useEffect(() => {
    const cached = effectCache.get(url);
    if (cached) {
      setTexture(cached);
      return;
    }
    let live = true;
    new THREE.TextureLoader().load(url, (loaded) => {
      loaded.colorSpace = THREE.SRGBColorSpace;
      effectCache.set(url, loaded);
      if (live) setTexture(loaded);
    });
    return () => {
      live = false;
    };
  }, [url]);
  return texture;
}

export function Comets({ registry }: { registry: PositionRegistry }) {
  const coma = useEffectTexture(assetUrl('/effects/comet-coma.webp'));
  const tail = useEffectTexture(assetUrl('/effects/comet-tail.webp'));
  return (
    <group>
      {COMETS.map((comet) => (
        <CometBody key={comet.id} comet={comet} coma={coma} tail={tail} registry={registry} />
      ))}
    </group>
  );
}

interface CometBodyProps {
  comet: Comet;
  coma: THREE.Texture | null;
  tail: THREE.Texture | null;
  registry: PositionRegistry;
}

function CometBody({ comet, coma, tail, registry }: CometBodyProps) {
  const group = useRef<THREE.Group>(null);
  const comaRef = useRef<THREE.Sprite>(null);
  const tailRef = useRef<THREE.Mesh>(null);
  const labelRef = useRef<HTMLButtonElement>(null);
  const { camera, size } = useThree();
  const orbitsVisible = useViewSettings((s) => s.orbitsVisible);
  const light = useViewSettings((s) => s.theme === 'light');
  const selected = useMinorObjectSelection((s) => s.selected);
  const isSelected = selected?.kind === 'comet' && selected.id === comet.id;

  const inspect = () => {
    useSpacecraftSelection.getState().clear();
    useMinorObjectSelection.getState().select('comet', comet.id);
    useFlight.getState().returnToOverview();
  };

  // Plane translated so its near edge sits on the nucleus; the tail texture
  // streams to the right from that edge, so +x is the anti-sunward direction.
  const tailGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), []);
  useEffect(() => () => tailGeometry.dispose(), [tailGeometry]);

  const scratch = useMemo(
    () => ({
      antiSun: new THREE.Vector3(),
      toCam: new THREE.Vector3(),
      up: new THREE.Vector3(),
      side: new THREE.Vector3(),
      basis: new THREE.Matrix4(),
      projSelf: new THREE.Vector3(),
      projOcc: new THREE.Vector3()
    }),
    []
  );

  const orbitPoints = useMemo(() => {
    if (semiMajorAxisAU(comet.elements) >= ORBIT_DRAW_LIMIT_AU) return null;
    return orbitSample(comet.elements, 400).map((v) => {
      const [x, y, z] = heliocentricToScene(v);
      return new THREE.Vector3(x, y, z);
    });
  }, [comet]);

  useFrame(() => {
    if (!group.current) return;
    const date = useSimTime.getState().date;
    const helio = propagateElements(comet.elements, date);
    const rAU = Math.hypot(helio.x, helio.y, helio.z);
    const [x, y, z] = heliocentricToScene(helio);
    group.current.position.set(x, y, z);
    writeMinorObjectPosition('comet', comet.id, group.current.position);

    // Hide the flat screen-space label when behind the focused planet disc.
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

    // A rough activity curve: outgassing roughly follows the inverse square of
    // heliocentric distance, clamped to one. Far out a comet is a bare nucleus.
    const near = THREE.MathUtils.clamp(2.2 / (rAU * rAU), 0, 1);

    if (comaRef.current) {
      const size = 1.2 + 2.6 * near;
      comaRef.current.scale.setScalar(size);
      (comaRef.current.material as THREE.SpriteMaterial).opacity = 0.5 + 0.5 * near;
    }

    if (tailRef.current) {
      const active = near > 0.03;
      tailRef.current.visible = active;
      if (active) {
        const length = 70 * near;
        tailRef.current.scale.set(length, length * 0.28, 1);

        // Group carries no rotation, so its local axes equal the world axes and
        // the anti-solar direction is the comet's own unit position vector.
        scratch.antiSun.set(x, y, z).normalize();
        scratch.toCam.copy(camera.position).sub(group.current.position);
        scratch.up.copy(scratch.toCam).addScaledVector(scratch.antiSun, -scratch.toCam.dot(scratch.antiSun));
        if (scratch.up.lengthSq() < 1e-6) scratch.up.set(0, 1, 0);
        scratch.up.normalize();
        scratch.side.crossVectors(scratch.antiSun, scratch.up).normalize();
        scratch.basis.makeBasis(scratch.antiSun, scratch.up, scratch.side);
        tailRef.current.quaternion.setFromRotationMatrix(scratch.basis);
        (tailRef.current.material as THREE.MeshBasicMaterial).opacity = 0.85 * near;
      }
    }
  });

  return (
    <group>
      {/* The orbit is in absolute scene coordinates; only the nucleus, coma and
          tail ride the comet's moving position. */}
      {orbitsVisible && orbitPoints && (
        <Line points={orbitPoints} color="#8fb3c7" transparent opacity={0.055} lineWidth={0.65} depthWrite={false} />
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
        <sphereGeometry args={[1.1, 10, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {tail && (
        <mesh ref={tailRef} geometry={tailGeometry}>
          <meshBasicMaterial
            map={tail}
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {coma && (
        <sprite ref={comaRef}>
          <spriteMaterial map={coma} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
      )}

      <Html
        position={[0, 1.8, 0]}
        center
        distanceFactor={30}
        zIndexRange={[10, 0]}
      >
        <button
          ref={labelRef}
          type="button"
          onClick={inspect}
          className={`cursor-pointer whitespace-nowrap rounded-full px-1.5 py-0.5 text-[10px] uppercase tracking-[0.18em] transition-colors ${
            isSelected
              ? 'bg-sky-300/20 text-white'
              : light
                ? 'text-slate-600 hover:text-sky-700'
                : 'text-sky-100/70 hover:text-white'
          }`}
        >
          {comet.name}
        </button>
      </Html>
      </group>
    </group>
  );
}
