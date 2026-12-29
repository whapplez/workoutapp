import Dexie, { type Table } from 'dexie';
import type {
  CalendarEntry,
  EntryExercise,
  Exercise,
  TemplateExercise,
  WorkoutSet,
  WorkoutSnapshot,
  WorkoutTemplate,
} from '../types';

export type SyncTableName =
  | 'exercises'
  | 'templates'
  | 'template_exercises'
  | 'calendar_entries'
  | 'entry_exercises'
  | 'sets';

interface MetaRow {
  key: string;
  value: string | number;
}

export interface DirtyRow {
  key: string; // `${table}:${record_id}`
  table: SyncTableName;
  record_id: string;
  updated_at: number;
}

class WorkoutLocalDB extends Dexie {
  exercises!: Table<Exercise, string>;
  templates!: Table<WorkoutTemplate, string>;
  template_exercises!: Table<TemplateExercise, string>;
  calendar_entries!: Table<CalendarEntry, string>;
  entry_exercises!: Table<EntryExercise, string>;
  sets!: Table<WorkoutSet, string>;
  meta!: Table<MetaRow, string>;
  dirty!: Table<DirtyRow, string>;

  constructor() {
    super('whapplez_workout_v1');
    this.version(1).stores({
      exercises: 'id, updated_at',
      templates: 'id, owner, updated_at',
      template_exercises: 'id, template_id, updated_at',
      calendar_entries: 'id, owner, date_iso, updated_at',
      entry_exercises: 'id, entry_id, updated_at',
      sets: 'id, entry_exercise_id, updated_at',
      meta: 'key',
    });
    this.version(2).stores({
      exercises: 'id, updated_at',
      templates: 'id, owner, updated_at',
      template_exercises: 'id, template_id, updated_at',
      calendar_entries: 'id, owner, date_iso, updated_at',
      entry_exercises: 'id, entry_id, updated_at',
      sets: 'id, entry_exercise_id, updated_at',
      meta: 'key',
      dirty: 'key, table',
    });
  }
}

export const localDb = new WorkoutLocalDB();

export async function getMeta<T extends string | number>(key: string, fallback: T): Promise<T> {
  const row = await localDb.meta.get(key);
  return (row ? row.value : fallback) as T;
}

export async function setMeta(key: string, value: string | number): Promise<void> {
  await localDb.meta.put({ key, value });
}

export async function markDirty(table: SyncTableName, record_id: string, updated_at: number): Promise<void> {
  await localDb.dirty.put({ key: `${table}:${record_id}`, table, record_id, updated_at });
}

export async function markManyDirty(
  table: SyncTableName,
  items: Array<{ id: string; updated_at: number }>,
): Promise<void> {
  if (items.length === 0) return;
  await localDb.dirty.bulkPut(
    items.map((item) => ({
      key: `${table}:${item.id}`,
      table,
      record_id: item.id,
      updated_at: item.updated_at,
    })),
  );
}

export async function loadDirtyRows(): Promise<DirtyRow[]> {
  return localDb.dirty.toArray();
}

export async function clearDirtyIfUnchanged(pushed: DirtyRow[]): Promise<void> {
  if (pushed.length === 0) return;
  await localDb.transaction('rw', localDb.dirty, async () => {
    for (const row of pushed) {
      const current = await localDb.dirty.get(row.key);
      // Only clear if the row wasn't edited again while sync was in flight
      if (current && current.updated_at <= row.updated_at) {
        await localDb.dirty.delete(row.key);
      }
    }
  });
}

export async function loadLocalSnapshot(): Promise<WorkoutSnapshot> {
  const [exercises, templates, template_exercises, calendar_entries, entry_exercises, sets] =
    await Promise.all([
      localDb.exercises.toArray(),
      localDb.templates.toArray(),
      localDb.template_exercises.toArray(),
      localDb.calendar_entries.toArray(),
      localDb.entry_exercises.toArray(),
      localDb.sets.toArray(),
    ]);
  return { exercises, templates, template_exercises, calendar_entries, entry_exercises, sets };
}

export async function applySnapshotLWW(data: WorkoutSnapshot): Promise<void> {
  await localDb.transaction(
    'rw',
    [
      localDb.exercises,
      localDb.templates,
      localDb.template_exercises,
      localDb.calendar_entries,
      localDb.entry_exercises,
      localDb.sets,
    ],
    async () => {
      const merge = async <T extends { id: string; updated_at: number }>(
        table: Table<T, string>,
        incoming: T[],
      ) => {
        for (const item of incoming) {
          const existing = await table.get(item.id);
          if (!existing || item.updated_at >= existing.updated_at) {
            await table.put(item);
          }
        }
      };

      await merge(localDb.exercises, data.exercises);
      await merge(localDb.templates, data.templates);
      await merge(localDb.template_exercises, data.template_exercises);
      await merge(localDb.calendar_entries, data.calendar_entries);
      await merge(localDb.entry_exercises, data.entry_exercises);
      await merge(localDb.sets, data.sets);
    },
  );
}

export async function clearAllLocalData(): Promise<void> {
  await localDb.transaction(
    'rw',
    [
      localDb.exercises,
      localDb.templates,
      localDb.template_exercises,
      localDb.calendar_entries,
      localDb.entry_exercises,
      localDb.sets,
      localDb.meta,
      localDb.dirty,
    ],
    async () => {
      await Promise.all([
        localDb.exercises.clear(),
        localDb.templates.clear(),
        localDb.template_exercises.clear(),
        localDb.calendar_entries.clear(),
        localDb.entry_exercises.clear(),
        localDb.sets.clear(),
        localDb.meta.clear(),
        localDb.dirty.clear(),
      ]);
    },
  );
}
