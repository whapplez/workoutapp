import {
  applySnapshotLWW,
  clearDirtyIfUnchanged,
  getMeta,
  loadDirtyRows,
  loadLocalSnapshot,
  setMeta,
} from '../db/localDb';
import { bootstrapWorkout, syncWorkout } from './api';
import type { WorkoutSnapshot } from '../types';

export async function performInitialBootstrap(): Promise<WorkoutSnapshot> {
  const lastSync = await getMeta<number>('last_sync_ms', 0);
  if (lastSync > 0) {
    return loadLocalSnapshot();
  }
  const resp = await bootstrapWorkout();
  await applySnapshotLWW(resp);
  await setMeta('last_sync_ms', resp.server_time);
  return loadLocalSnapshot();
}

let inFlightSync: Promise<WorkoutSnapshot> | null = null;
let pendingResync = false;

/**
 * Clock-skew-proof delta sync (serialized with coalesced trailing resync):
 * - Pushes ONLY explicitly dirty local rows (tracked in IndexedDB `dirty` table).
 * - Pulls rows whose server-assigned `synced_at > last_sync_ms`.
 * - Clears only the pushed dirty rows that weren't edited again mid-flight.
 */
async function _runSyncOnce(): Promise<WorkoutSnapshot> {
  const lastSync = await getMeta<number>('last_sync_ms', 0);
  const dirtyRows = await loadDirtyRows();
  const current = await loadLocalSnapshot();

  const dirtySet = new Map<string, Set<string>>();
  for (const d of dirtyRows) {
    const s = dirtySet.get(d.table) ?? new Set<string>();
    s.add(d.record_id);
    dirtySet.set(d.table, s);
  }

  const pick = <T extends { id: string }>(table: string, items: T[]): T[] => {
    const ids = dirtySet.get(table);
    if (!ids || ids.size === 0) return [];
    return items.filter((item) => ids.has(item.id));
  };

  const payload: WorkoutSnapshot = {
    exercises: pick('exercises', current.exercises),
    templates: pick('templates', current.templates),
    template_exercises: pick('template_exercises', current.template_exercises),
    calendar_entries: pick('calendar_entries', current.calendar_entries),
    entry_exercises: pick('entry_exercises', current.entry_exercises),
    sets: pick('sets', current.sets),
  };

  const resp = await syncWorkout(lastSync, payload);
  await clearDirtyIfUnchanged(dirtyRows);
  await applySnapshotLWW(resp);
  await setMeta('last_sync_ms', resp.server_time);
  return loadLocalSnapshot();
}

export function pushAndPullSync(): Promise<WorkoutSnapshot> {
  if (inFlightSync) {
    pendingResync = true;
    return inFlightSync;
  }
  const run = (async (): Promise<WorkoutSnapshot> => {
    let latest: WorkoutSnapshot;
    do {
      pendingResync = false;
      latest = await _runSyncOnce();
    } while (pendingResync);
    return latest;
  })();
  inFlightSync = run.finally(() => {
    inFlightSync = null;
  });
  return inFlightSync;
}
