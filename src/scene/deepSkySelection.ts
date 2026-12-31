import { create } from 'zustand';

interface DeepSkySelectionState {
  selectedId: string | null;
  select: (id: string) => void;
  clear: () => void;
}

export const useDeepSkySelection = create<DeepSkySelectionState>((set) => ({
  selectedId: null,
  select: (id) => set({ selectedId: id }),
  clear: () => set({ selectedId: null })
}));
