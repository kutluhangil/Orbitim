import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { assetUrl } from '../lib/assets';

interface DeepSpaceCraftModelProps {
  id: string;
  /**
   * Deep-space vehicles are much too small to retain their physical scale in
   * the logarithmically compressed solar-system view. This is their legible
   * display radius; their position always remains the ephemeris position.
   */
  displayRadius: number;
  /** Load the full NASA GLB only during inspection; use a tiny 3D beacon in overview. */
  detailed?: boolean;
  /** Accent tint for the lightweight overview beacon. */
  color?: string;
}

interface NasaSpacecraftModelProps {
  url: string;
  displayRadius: number;
  rotation: [number, number, number];
}

function OverviewBeacon({ displayRadius, color }: { displayRadius: number; color: string }) {
  return (
    <group>
      <mesh rotation={[0, Math.PI / 4, Math.PI / 4]}>
        <octahedronGeometry args={[displayRadius * 0.48, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.45} roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[displayRadius * 0.72, displayRadius * 0.88, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * NASA VTAD spacecraft sources are centred and scaled from their own bounds,
 * so a changed authoring unit in a later source file cannot make a vehicle
 * vanish or overwhelm the scene.
 */
function NasaSpacecraftModel({ url, displayRadius, rotation }: NasaSpacecraftModelProps) {
  const { scene } = useGLTF(url, false, true);

  const model = useMemo(() => {
    const clone = scene.clone(true);
    clone.updateMatrixWorld(true);

    const bounds = new THREE.Box3().setFromObject(clone);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    if (sphere.radius <= 0) throw new Error(`NASA spacecraft model has no measurable bounds: ${url}`);

    const scale = displayRadius / sphere.radius;
    clone.scale.setScalar(scale);
    clone.position.copy(sphere.center).multiplyScalar(-scale);
    clone.rotation.set(...rotation);
    clone.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    return clone;
  }, [displayRadius, rotation, scene, url]);

  return <primitive object={model} />;
}

/**
 * A compact Webb renderer built from its public observatory architecture:
 * eighteen hexagonal primary-mirror segments, the five-layer sunshield,
 * spacecraft bus, deployed solar array and secondary-mirror support. It is a
 * visual interpretation, not an engineering/flight model, which keeps the
 * interactive scene light enough to load beside the live ephemeris.
 */
function JamesWebbModel({ displayRadius }: { displayRadius: number }) {
  const mirrorPositions = useMemo(
    () => [
      [-1.2, 1.55], [0, 1.55], [1.2, 1.55],
      [-1.8, 0.78], [-0.6, 0.78], [0.6, 0.78], [1.8, 0.78],
      [-1.8, 0], [-0.6, 0], [0.6, 0], [1.8, 0],
      [-1.8, -0.78], [-0.6, -0.78], [0.6, -0.78], [1.8, -0.78],
      [-1.2, -1.55], [0, -1.55], [1.2, -1.55]
    ] as const,
    []
  );

  const shieldLayers = useMemo(() => Array.from({ length: 5 }, (_, index) => index), []);
  const modelScale = displayRadius / 3.85;

  return (
    <group scale={modelScale} rotation={[0.28, -0.58, -0.1]}>
      <group position={[0, 0.48, 0]}>
        {mirrorPositions.map(([x, z], index) => (
          <mesh key={`${x}-${z}`} position={[x, 0, z]} castShadow receiveShadow>
            <cylinderGeometry args={[0.44, 0.44, 0.055, 6]} />
            <meshPhysicalMaterial
              color={index % 2 === 0 ? '#e7ba54' : '#f1ca68'}
              metalness={0.88}
              roughness={0.18}
              clearcoat={0.35}
              clearcoatRoughness={0.12}
            />
          </mesh>
        ))}

        <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.22, 0.22, 0.11, 32]} />
          <meshStandardMaterial color="#242a31" metalness={0.75} roughness={0.42} />
        </mesh>
      </group>

      <group position={[0, -0.06, 0]}>
        {shieldLayers.map((layer) => {
          const inset = layer * 0.16;
          return (
            <mesh
              key={layer}
              position={[0, -layer * 0.1, layer * 0.035]}
              rotation={[-Math.PI / 2 + 0.045, 0, 0]}
              castShadow
              receiveShadow
            >
              <planeGeometry args={[4.75 - inset, 3.2 - inset * 0.58]} />
              <meshPhysicalMaterial
                color={layer % 2 === 0 ? '#d1c6a5' : '#cab15e'}
                metalness={0.72}
                roughness={0.31}
                side={THREE.DoubleSide}
              />
            </mesh>
          );
        })}
      </group>

      <mesh position={[0, -0.86, 0.18]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.46, 0.92]} />
        <meshStandardMaterial color="#25303a" metalness={0.78} roughness={0.38} />
      </mesh>

      <mesh position={[-3.15, -0.53, 0.1]} rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <planeGeometry args={[1.2, 2.1]} />
        <meshStandardMaterial color="#16385e" metalness={0.28} roughness={0.52} side={THREE.DoubleSide} />
      </mesh>

      <mesh position={[0, 1.28, 0.12]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.06, 24]} />
        <meshStandardMaterial color="#c6d0d9" metalness={0.88} roughness={0.24} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.68, 0.89, 0.1]} rotation={[0, 0, side * 0.63]} castShadow receiveShadow>
          <cylinderGeometry args={[0.035, 0.035, 1.34, 8]} />
          <meshStandardMaterial color="#89949f" metalness={0.82} roughness={0.34} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Compact architectural silhouettes for modern deep-space cruisers without a
 * bundled NASA GLB (BepiColombo, Europa Clipper, JUICE, Psyche, MMX). Built
 * from each mission's distinctive bus, solar-array span and high-gain antenna.
 */
function ModernCruiserModel({
  displayRadius,
  variant
}: {
  displayRadius: number;
  variant: 'bepicolombo' | 'europaclipper' | 'juice' | 'psyche' | 'mmx';
}) {
  const s = displayRadius / 3.4;
  const isClipper = variant === 'europaclipper';
  const isJuice = variant === 'juice';
  const isPsyche = variant === 'psyche';
  const isBepi = variant === 'bepicolombo';
  const wingSpan = isClipper ? 3.25 : isJuice ? 2.85 : isPsyche ? 2.75 : isBepi ? 2.35 : 2.05;
  const wingChord = isClipper ? 0.82 : isJuice ? 0.95 : 0.72;
  const foilColor = isPsyche ? '#d9a441' : isBepi ? '#e5e7eb' : '#d4b46a';

  return (
    <group scale={s} rotation={[0.24, -0.52, -0.08]}>
      {/* Central spacecraft bus wrapped in multi-layer insulation (MLI) */}
      <mesh>
        <boxGeometry args={[1.1, 1.35, 1.05]} />
        <meshStandardMaterial color={foilColor} metalness={0.72} roughness={0.32} />
      </mesh>

      {/* High-gain parabolic dish */}
      <mesh position={[0, 0.92, 0.08]} rotation={[0.18, 0, 0]}>
        <cylinderGeometry args={[0.78, 0.16, 0.24, 24, 1, true]} />
        <meshStandardMaterial color="#e8eef5" metalness={0.4} roughness={0.38} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 1.08, 0.12]}>
        <cylinderGeometry args={[0.06, 0.06, 0.32, 12]} />
        <meshStandardMaterial color="#9aa4b2" metalness={0.85} roughness={0.28} />
      </mesh>

      {/* Dual deep-space solar arrays */}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * (0.62 + wingSpan * 0.5), 0, 0]}>
          <mesh rotation={[0.25, 0, 0]}>
            <boxGeometry args={[wingSpan, 0.04, wingChord]} />
            <meshStandardMaterial color="#102b4c" metalness={0.38} roughness={0.34} />
          </mesh>
          {/* JUICE's distinctive cross-shaped solar wings */}
          {isJuice && (
            <mesh position={[side * 0.15, 0, 0]} rotation={[0.25, 0, 0]}>
              <boxGeometry args={[0.82, 0.045, 2.05]} />
              <meshStandardMaterial color="#14355c" metalness={0.38} roughness={0.34} />
            </mesh>
          )}
          {/* Psyche's 5-panel X-shaped Hall-thruster wing tips */}
          {isPsyche && (
            <>
              <mesh position={[side * (wingSpan * 0.42), 0.34, 0]} rotation={[0.25, 0, side * 0.32]}>
                <boxGeometry args={[0.78, 0.04, 0.58]} />
                <meshStandardMaterial color="#123154" metalness={0.38} roughness={0.34} />
              </mesh>
              <mesh position={[side * (wingSpan * 0.42), -0.34, 0]} rotation={[0.25, 0, -side * 0.32]}>
                <boxGeometry args={[0.78, 0.04, 0.58]} />
                <meshStandardMaterial color="#123154" metalness={0.38} roughness={0.34} />
              </mesh>
            </>
          )}
        </group>
      ))}

      {/* Europa Clipper REASON ice-penetrating radar dipoles */}
      {isClipper && (
        <mesh position={[0, -0.1, 0.95]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.025, 0.025, 4.6, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.85} roughness={0.25} />
        </mesh>
      )}

      {/* Magnetometer / thruster boom */}
      <mesh position={[0, -1.25, -0.15]} rotation={[0.25, 0, 0]}>
        <cylinderGeometry args={[0.04, 0.06, 1.35, 10]} />
        <meshStandardMaterial color="#8a96a3" metalness={0.82} roughness={0.32} />
      </mesh>
    </group>
  );
}

/** The source-backed NASA spacecraft assets and Webb's deployed structure (loaded on demand). */
export function DeepSpaceCraftModel({ id, displayRadius, detailed = true, color = '#dbeafe' }: DeepSpaceCraftModelProps) {
  if (!detailed) {
    return <OverviewBeacon displayRadius={displayRadius} color={color} />;
  }
  if (id === 'parker') {
    return <NasaSpacecraftModel url={assetUrl('/models/parker-solar-probe.glb')} displayRadius={displayRadius} rotation={[0.18, -0.42, 0.08]} />;
  }
  if (id === 'voyager1' || id === 'voyager2') {
    return <NasaSpacecraftModel url={assetUrl('/models/voyager.glb')} displayRadius={displayRadius} rotation={[0.2, -0.58, 0.06]} />;
  }
  if (id === 'newhorizons') {
    return <NasaSpacecraftModel url={assetUrl('/models/new-horizons.glb')} displayRadius={displayRadius} rotation={[0.12, -0.48, -0.08]} />;
  }
  if (id === 'jwst') return <JamesWebbModel displayRadius={displayRadius} />;
  if (id === 'bepicolombo' || id === 'europaclipper' || id === 'juice' || id === 'psyche' || id === 'mmx') {
    return <ModernCruiserModel displayRadius={displayRadius} variant={id} />;
  }
  return <OverviewBeacon displayRadius={displayRadius} color={color} />;
}
