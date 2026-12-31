import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { DsnActiveLink } from '../services/dsnNow';
import { useDsnState } from './dsnState';
import { readSpacecraftPosition } from './spacecraftSelection';
import { useViewSettings } from './viewSettings';
import type { PositionRegistry } from './bodyPositions';

interface DsnLinksProps {
  registry: PositionRegistry;
}

const SEGMENTS = 24;
const PULSES_PER_LINK = 3;

function DsnBeam({ link, registry }: { link: DsnActiveLink; registry: PositionRegistry }) {
  const lineRef = useRef<THREE.Line>(null);
  const pulsesRef = useRef<THREE.InstancedMesh>(null);
  const duplex = link.hasUplink && link.hasDownlink;
  const colorHex = duplex ? '#34d399' : '#38bdf8';

  const { geometry, lineMaterial, pulseMaterial, dummy, start, end, ctrl, tmp } = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEGMENTS + 1) * 3), 3));
    return {
      geometry: geom,
      lineMaterial: new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      }),
      pulseMaterial: new THREE.MeshBasicMaterial({
        color: duplex ? '#a7f3d0' : '#bae6fd',
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false
      }),
      dummy: new THREE.Object3D(),
      start: new THREE.Vector3(),
      end: new THREE.Vector3(),
      ctrl: new THREE.Vector3(),
      tmp: new THREE.Vector3()
    };
  }, [colorHex, duplex]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      lineMaterial.dispose();
      pulseMaterial.dispose();
    };
  }, [geometry, lineMaterial, pulseMaterial]);

  const lineObject = useMemo(() => new THREE.Line(geometry, lineMaterial), [geometry, lineMaterial]);

  useFrame(({ clock }) => {
    const earth = registry.get('earth');
    const craft = link.orbitimSpacecraftId ? readSpacecraftPosition(link.orbitimSpacecraftId) : null;
    if (!earth || !craft) {
      lineObject.visible = false;
      if (pulsesRef.current) pulsesRef.current.visible = false;
      return;
    }

    lineObject.visible = true;
    if (pulsesRef.current) pulsesRef.current.visible = true;

    start.copy(earth);
    end.copy(craft);
    const span = start.distanceTo(end);
    // Lift the beam slightly perpendicular to the ecliptic so overlapping links
    // read cleanly in system overview without looking straight-line rigid.
    ctrl.lerpVectors(start, end, 0.5);
    ctrl.y += Math.min(28, span * 0.065);

    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      const omt = 1 - t;
      arr[i * 3] = omt * omt * start.x + 2 * omt * t * ctrl.x + t * t * end.x;
      arr[i * 3 + 1] = omt * omt * start.y + 2 * omt * t * ctrl.y + t * t * end.y;
      arr[i * 3 + 2] = omt * omt * start.z + 2 * omt * t * ctrl.z + t * t * end.z;
    }
    posAttr.needsUpdate = true;
    geometry.computeBoundingSphere();

    // Animate radio signal packets gliding along the active link (downlink:
    // spacecraft → Earth; duplex alternates uplink & downlink packets).
    if (pulsesRef.current) {
      const elapsed = clock.getElapsedTime();
      const packetRadius = THREE.MathUtils.clamp(span * 0.0055, 0.28, 1.35);
      for (let p = 0; p < PULSES_PER_LINK; p++) {
        const phase = (elapsed * 0.24 + p / PULSES_PER_LINK) % 1;
        // Downlink travels from end (spacecraft) -> start (Earth) => t = 1 - phase.
        const isUplinkPacket = duplex && p === 1;
        const t = isUplinkPacket ? phase : 1 - phase;
        const omt = 1 - t;
        tmp.set(
          omt * omt * start.x + 2 * omt * t * ctrl.x + t * t * end.x,
          omt * omt * start.y + 2 * omt * t * ctrl.y + t * t * end.y,
          omt * omt * start.z + 2 * omt * t * ctrl.z + t * t * end.z
        );
        dummy.position.copy(tmp);
        const fade = Math.sin(phase * Math.PI);
        dummy.scale.setScalar(packetRadius * (0.55 + 0.55 * fade));
        dummy.updateMatrix();
        pulsesRef.current.setMatrixAt(p, dummy.matrix);
      }
      pulsesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <primitive ref={lineRef} object={lineObject} frustumCulled={false} />
      <instancedMesh ref={pulsesRef} args={[undefined, undefined, PULSES_PER_LINK]} frustumCulled={false} material={pulseMaterial}>
        <sphereGeometry args={[1, 10, 8]} />
      </instancedMesh>
    </group>
  );
}

/**
 * Draws active NASA/JPL Deep Space Network radio links in 3D space while in
 * `Now` mode. Only genuine active spacecraft links from the live DSN XML feed
 * are rendered; nothing is ever inferred or fabricated.
 */
export function DsnLinks({ registry }: DsnLinksProps) {
  const mode = useViewSettings((s) => s.mode);
  const light = useViewSettings((s) => s.theme === 'light');
  const beamsVisible = useDsnState((s) => s.beamsVisible);
  const snapshot = useDsnState((s) => s.snapshot);
  const status = useDsnState((s) => s.status);
  const refresh = useDsnState((s) => s.refresh);

  useEffect(() => {
    if (mode !== 'now') return;
    if (status !== 'idle') return;
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [mode, refresh, status]);

  const trackedLinks = useMemo(() => {
    if (!snapshot) return [];
    // Deduplicate per tracked spacecraft so multi-dish arrays render one crisp link.
    const seen = new Set<string>();
    const out: DsnActiveLink[] = [];
    for (const link of snapshot.activeLinks) {
      if (!link.orbitimSpacecraftId) continue;
      if (seen.has(link.orbitimSpacecraftId)) continue;
      seen.add(link.orbitimSpacecraftId);
      out.push(link);
    }
    return out;
  }, [snapshot]);

  if (mode !== 'now' || !beamsVisible || light || trackedLinks.length === 0) return null;

  return (
    <group>
      {trackedLinks.map((link) => (
        <DsnBeam key={link.id} link={link} registry={registry} />
      ))}
    </group>
  );
}
