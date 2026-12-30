import { useMemo, useState } from 'react';
import type { CalendarEntry, EntryExercise, Exercise, Owner, WorkoutSet } from '../types';
import { formatElapsedMinutes, getElapsedMinutes, parseDateIso } from '../data/seedData';
import { WorkoutIcon } from '../data/icons';

interface RecordsViewProps {
  calendarEntries: CalendarEntry[];
  entryExercises: EntryExercise[];
  sets: WorkoutSet[];
  exercises: Exercise[];
  onOpenEntry: (entry: CalendarEntry) => void;
}

interface PRRecord {
  exerciseName: string;
  valueLabel: string;
  dateIso: string;
  sortScore: number;
}

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function formatDateShort(iso: string): string {
  const dt = parseDateIso(iso);
  return `${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`;
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return r === 0 ? `${m}m` : `${m}:${String(r).padStart(2, '0')}`;
}

export function RecordsView({
  calendarEntries,
  entryExercises,
  sets,
  exercises,
  onOpenEntry,
}: RecordsViewProps) {
  const [owner, setOwner] = useState<Owner>('me');
  const [ownerAnim, setOwnerAnim] = useState<'next' | 'prev' | null>(null);
  const selectOwner = (next: Owner) => {
    if (next === owner) return;
    setOwnerAnim(next === 'her' ? 'next' : 'prev');
    setOwner(next);
  };

  const exerciseById = useMemo(
    () => new Map(exercises.filter((e) => !e.deleted_at).map((e) => [e.id, e])),
    [exercises],
  );

  const completedEntries = useMemo(
    () =>
      calendarEntries
        .filter((e) => !e.deleted_at && e.owner === owner && e.status === 'done')
        .sort((a, b) => b.date_iso.localeCompare(a.date_iso) || (b.finished_at ?? 0) - (a.finished_at ?? 0)),
    [calendarEntries, owner],
  );

  const completedSetCountByEntry = useMemo(() => {
    const eeToEntry = new Map<string, string>();
    for (const ee of entryExercises) {
      if (!ee.deleted_at) eeToEntry.set(ee.id, ee.entry_id);
    }
    const counts = new Map<string, number>();
    for (const s of sets) {
      if (s.deleted_at || !s.completed) continue;
      const entryId = eeToEntry.get(s.entry_exercise_id);
      if (!entryId) continue;
      counts.set(entryId, (counts.get(entryId) ?? 0) + 1);
    }
    return counts;
  }, [entryExercises, sets]);

  const personalRecords = useMemo<PRRecord[]>(() => {
    const entryById = new Map(
      calendarEntries
        .filter((e) => !e.deleted_at && e.owner === owner)
        .map((e) => [e.id, e]),
    );
    const eeMap = new Map<string, EntryExercise>();
    for (const ee of entryExercises) {
      if (!ee.deleted_at && entryById.has(ee.entry_id)) {
        eeMap.set(ee.id, ee);
      }
    }

    const best = new Map<string, PRRecord>();

    for (const s of sets) {
      if (s.deleted_at || !s.completed) continue;
      const ee = eeMap.get(s.entry_exercise_id);
      if (!ee) continue;
      const entry = entryById.get(ee.entry_id);
      if (!entry) continue;
      const exDef = ee.exercise_id ? exerciseById.get(ee.exercise_id) : undefined;
      const mode = exDef?.set_mode ?? (s.duration_sec != null && s.weight_lbs == null ? 'duration' : s.weight_lbs != null ? 'weight_reps' : 'reps');

      let score = 0;
      let label = '';
      if (mode === 'duration' && s.duration_sec != null && s.duration_sec > 0) {
        score = s.duration_sec;
        label = formatDuration(s.duration_sec);
      } else if (mode === 'weight_reps' && s.weight_lbs != null) {
        const reps = s.reps ?? 0;
        score = s.weight_lbs * 1000 + reps;
        label = reps > 0 ? `${s.weight_lbs} lbs × ${reps}` : `${s.weight_lbs} lbs`;
      } else if (s.reps != null && s.reps > 0) {
        score = s.reps;
        label = `${s.reps} reps`;
      } else {
        continue;
      }

      const prev = best.get(ee.exercise_name);
      if (!prev || score > prev.sortScore || (score === prev.sortScore && entry.date_iso > prev.dateIso)) {
        best.set(ee.exercise_name, {
          exerciseName: ee.exercise_name,
          valueLabel: label,
          dateIso: entry.date_iso,
          sortScore: score,
        });
      }
    }

    return [...best.values()].sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));
  }, [calendarEntries, entryExercises, sets, exerciseById, owner]);

  return (
    <div className="flex flex-col flex-1 min-h-0 relative overflow-hidden">
      {/* Giuseppe Castiglione — Cranes under Shadow of Flowers (background bird painting) */}
      <img
        src="/art/castiglione-birds.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.22] mix-blend-multiply castiglione-ink castiglione-mask pointer-events-none select-none"
      />

      <header className="relative z-10 shrink-0 px-4 pt-3 pb-3 flex items-center justify-between">
        <h1 className="font-serif-display text-[24px] font-semibold text-[#171615]">Records</h1>
        <div className="relative grid grid-cols-2 p-[3px] rounded-lg bg-[#EAE4D9]/85">
          <span
            aria-hidden="true"
            className="absolute top-[3px] bottom-[3px] left-[3px] rounded-[6px] bg-[#FBF9F4] border border-[#D8D1C4] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
            style={{
              width: 'calc((100% - 6px) / 2)',
              transform: `translateX(${(owner === 'her' ? 1 : 0) * 100}%)`,
            }}
          />
          {(['me', 'her'] as Owner[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => selectOwner(m)}
              className={`relative z-10 px-3 py-1 rounded-[6px] text-[12px] font-semibold cursor-pointer transition-colors duration-150 ${
                owner === m ? 'text-[#171615]' : 'text-[#6E685F]'
              }`}
            >
              {m === 'me' ? 'Me' : 'Her'}
            </button>
          ))}
        </div>
      </header>

      <div className="relative z-10 flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
        <div
          key={owner}
          className={`space-y-6 ${
            ownerAnim === 'next' ? 'anim-owner-next' : ownerAnim === 'prev' ? 'anim-owner-prev' : ''
          }`}
        >
        {/* Personal Bests */}
        <section className="space-y-2">
          <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6E685F] px-0.5">
            Personal Bests
          </h2>
          {personalRecords.length > 0 ? (
            <div className="bg-[#FBF9F4]/86 backdrop-blur-[1px] border border-[#E3DDD2] rounded-[14px] divide-y divide-[#E3DDD2]">
              {personalRecords.map((pr) => (
                <div key={pr.exerciseName} className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[14px] font-medium text-[#171615] truncate">
                    {pr.exerciseName}
                  </span>
                  <div className="flex items-baseline gap-2.5 shrink-0">
                    <span className="font-mono-num text-[13.5px] font-semibold text-[#171615]">
                      {pr.valueLabel}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#8C857B] w-11 text-right">
                      {formatDateShort(pr.dateIso)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-[#FBF9F4]/80 border border-[#E3DDD2] rounded-[14px] px-4 py-5 text-[13px] text-[#6E685F]">
              No completed sets yet.
            </div>
          )}
        </section>

        {/* Completed Sessions */}
        <section className="space-y-2">
          <h2 className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6E685F] px-0.5">
            History
          </h2>
          {completedEntries.length > 0 ? (
            <div className="space-y-2">
              {completedEntries.map((entry) => {
                const count = completedSetCountByEntry.get(entry.id) ?? 0;
                const durLabel = formatElapsedMinutes(getElapsedMinutes(entry.started_at, entry.finished_at));
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onOpenEntry(entry)}
                    className="w-full bg-[#FBF9F4]/88 backdrop-blur-[1px] border border-[#E3DDD2] rounded-[14px] p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: entry.color_hex, color: '#FBF9F4' }}
                      >
                        <WorkoutIcon icon={entry.icon} size={17} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-[15.5px] font-semibold text-[#171615] truncate">
                          {entry.title}
                        </div>
                        <div className="text-[12px] text-[#6E685F]">
                          {formatDateShort(entry.date_iso)}
                          {durLabel ? ` · ${durLabel}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-[12px] text-[#6E685F] shrink-0">
                      {count} sets
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-[#FBF9F4]/80 border border-[#E3DDD2] rounded-[14px] px-4 py-5 text-[13px] text-[#6E685F]">
              No completed workouts yet.
            </div>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}
