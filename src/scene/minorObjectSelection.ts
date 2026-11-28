import * as THREE from 'three';
import { create } from 'zustand';

export type MinorObjectKind = 'comet' | 'minor';

export interface SelectedMinorObject {
  kind: MinorObjectKind;
  id: string;
}

interface MinorObjectSelectionState {
  selected: SelectedMinorObject | null;
  select: (kind: MinorObjectKind, id: string) => void;
  clear: () => void;
}

const positions = new Map<string, THREE.Vector3>();

function keyOf(kind: MinorObjectKind, id: string): string {
  return `${kind}:${id}`;
}

export function writeMinorObjectPosition(kind: MinorObjectKind, id: string, position: THREE.Vector3): void {
  const key = keyOf(kind, id);
  const tracked = positions.get(key) ?? new THREE.Vector3();
  tracked.copy(position);
  positions.set(key, tracked);
}

export function readMinorObjectPosition(target: SelectedMinorObject): THREE.Vector3 | null {
  return positions.get(keyOf(target.kind, target.id)) ?? null;
}

export const useMinorObjectSelection = create<MinorObjectSelectionState>((set) => ({
  selected: null,
  select: (kind, id) => set({ selected: { kind, id } }),
  clear: () => set({ selected: null })
}));
