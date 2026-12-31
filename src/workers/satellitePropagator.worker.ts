import * as satellite from 'satellite.js';

interface GroupEntry {
  satrec: satellite.SatRec;
}

type WorkerMessage =
  | {
      type: 'setGroup';
      groupId: string;
      tles: Array<{ line1: string; line2: string }>;
    }
  | {
      type: 'removeGroup';
      groupId: string;
    }
  | {
      type: 'propagate';
      groupId: string;
      timeMs: number;
      kmToScene: number;
    };

const groups = new Map<string, GroupEntry[]>();

self.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
  if (data.type === 'setGroup') {
    const parsed: GroupEntry[] = data.tles.map((tle) => ({
      satrec: satellite.twoline2satrec(tle.line1, tle.line2)
    }));
    groups.set(data.groupId, parsed);
    return;
  }

  if (data.type === 'removeGroup') {
    groups.delete(data.groupId);
    return;
  }

  if (data.type === 'propagate') {
    const entries = groups.get(data.groupId);
    if (!entries || entries.length === 0) return;

    const date = new Date(data.timeMs);
    const scale = data.kmToScene;
    const positions = new Float32Array(entries.length * 3);

    for (let i = 0; i < entries.length; i++) {
      const eci = satellite.propagate(entries[i].satrec, date)?.position;
      if (!eci) {
        // Decayed or unpropagatable element set stays parked at origin inside Earth.
        continue;
      }
      positions[i * 3 + 0] = eci.x * scale;
      positions[i * 3 + 1] = eci.z * scale;
      positions[i * 3 + 2] = -eci.y * scale;
    }

    (self as unknown as Worker).postMessage(
      { type: 'positions', groupId: data.groupId, positions },
      [positions.buffer]
    );
  }
};
