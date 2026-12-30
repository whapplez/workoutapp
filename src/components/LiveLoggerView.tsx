import { useEffect, useMemo, useState } from 'react';
import type { CalendarEntry, EntryExercise, Exercise, WorkoutSet } from '../types';
import { formatElapsedMinutes, getElapsedMinutes } from '../data/seedData';
import {
  CheckIcon,
  ChevronLeft,
  CloseIcon,
  InfoIcon,
  PlusIcon,
  SwapIcon,
  WorkoutIcon,
} from '../data/icons';

interface LiveLoggerViewProps {
  entry: CalendarEntry;
  calendarEntries: CalendarEntry[];
  entryExercises: EntryExercise[];
  sets: WorkoutSet[];
  exercises: Exercise[];
  allSets: WorkoutSet[];
  allEntryExercises: EntryExercise[];
  onBack: () => void;
  onFinish: (entry: CalendarEntry) => void;
  onUpdateDuration: (entry: CalendarEntry, minutes: number) => void;
  onUpdateSet: (set: WorkoutSet, patch: Partial<WorkoutSet>) => void;
  onAddSet: (entryExercise: EntryExercise, lastSet?: WorkoutSet) => void;
  onDeleteSet: (set: WorkoutSet) => void;
  onAddExercise: (exercise: Exercise) => void;
  onSwapExercise: (entryExercise: EntryExercise, nextExercise: Exercise, modeChanged: boolean) => void;
  onRemoveExercise: (entryExercise: EntryExercise) => void;
  onCreateCustomExercise: (name: string, muscleGroup: string) => Exercise;
}

function formatSeconds(sec: number | null): string {
  if (sec == null) return '';
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return r === 0 ? `${m}m` : `${m}:${String(r).padStart(2, '0')}`;
}

function parseDurationToSeconds(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes(':')) {
    const [m, sec] = s.split(':').map((p) => parseInt(p, 10));
    if (Number.isNaN(m) || Number.isNaN(sec)) return null;
    return m * 60 + sec;
  }
  if (s.endsWith('m')) {
    const m = parseFloat(s.slice(0, -1));
    return Number.isNaN(m) ? null : Math.round(m * 60);
  }
  if (s.endsWith('s')) {
    const sec = parseInt(s.slice(0, -1), 10);
    return Number.isNaN(sec) ? null : sec;
  }
  const num = parseInt(s, 10);
  return Number.isNaN(num) ? null : num;
}

function DraftInput({
  value,
  placeholder,
  inputMode,
  widthClass,
  onCommit,
}: {
  value: string;
  placeholder: string;
  inputMode: 'decimal' | 'numeric' | 'text';
  widthClass: string;
  onCommit: (raw: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);

  return (
    <input
      type="text"
      inputMode={inputMode}
      className={`font-mono-num ${widthClass} text-right text-[18px] font-medium bg-transparent outline-none text-[#171615]`}
      value={focused ? draft : value}
      placeholder={placeholder}
      onFocus={() => {
        setFocused(true);
        setDraft(value);
      }}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        // Only commit immediately when valid & not mid-decimal (e.g. "12.")
        if (!next.endsWith('.')) {
          onCommit(next);
        }
      }}
      onBlur={() => {
        setFocused(false);
        onCommit(draft);
      }}
    />
  );
}

const AVAILABLE_DIAGRAMS = new Set(['atg-split-squat']);

const GROUP_ORDER = [
  'Chest',
  'Back',
  'Shoulders',
  'Legs',
  'Glutes',
  'Hamstrings',
  'Calves',
  'Biceps',
  'Triceps',
  'Forearms',
  'Core',
  'Power',
];

function exerciseDiagramSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function exerciseDiagramPath(name: string): string {
  return `/diagrams/${exerciseDiagramSlug(name)}.jpg`;
}

function formatPrev(prev: WorkoutSet | null, isDuration: boolean): string {
  if (!prev) return '';
  if (isDuration && prev.duration_sec) return formatSeconds(prev.duration_sec);
  if (prev.weight_lbs != null && prev.reps != null) return `${prev.weight_lbs} × ${prev.reps}`;
  if (prev.reps != null) return `${prev.reps} reps`;
  return '';
}

export function LiveLoggerView({
  entry,
  calendarEntries,
  entryExercises,
  sets,
  exercises,
  allSets,
  allEntryExercises,
  onBack,
  onFinish,
  onUpdateDuration,
  onUpdateSet,
  onAddSet,
  onDeleteSet,
  onAddExercise,
  onSwapExercise,
  onRemoveExercise,
  onCreateCustomExercise,
}: LiveLoggerViewProps) {
  const [infoExercise, setInfoExercise] = useState<Exercise | null>(null);
  const [diagramMissing, setDiagramMissing] = useState(false);
  const [pickerMode, setPickerMode] = useState<{ kind: 'add' } | { kind: 'swap'; target: EntryExercise } | null>(null);
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('All');
  const [customName, setCustomName] = useState('');
  const [customGroup, setCustomGroup] = useState('Legs');
  const [editingDuration, setEditingDuration] = useState(false);
  const [durationDraft, setDurationDraft] = useState('');
  const durMins = getElapsedMinutes(entry.started_at, entry.finished_at);
  const durLabel = formatElapsedMinutes(durMins);

  const activeEntryExercises = useMemo(
    () =>
      entryExercises
        .filter((ee) => ee.entry_id === entry.id && !ee.deleted_at)
        .sort((a, b) => a.order_index - b.order_index),
    [entryExercises, entry.id],
  );

  const exerciseById = useMemo(
    () => new Map(exercises.filter((e) => !e.deleted_at).map((e) => [e.id, e])),
    [exercises],
  );

  // Strictly isolate previous weights to the SAME owner and NON-DELETED calendar entries
  const prevByName = useMemo(() => {
    const validEntryIds = new Set(
      calendarEntries
        .filter((ce) => !ce.deleted_at && ce.owner === entry.owner && ce.id !== entry.id)
        .map((ce) => ce.id),
    );
    const eeToName = new Map<string, string>();
    for (const ee of allEntryExercises) {
      if (!ee.deleted_at && validEntryIds.has(ee.entry_id)) {
        eeToName.set(ee.id, ee.exercise_name);
      }
    }
    const map = new Map<string, WorkoutSet>();
    for (const s of allSets) {
      if (s.deleted_at || !s.completed) continue;
      const name = eeToName.get(s.entry_exercise_id);
      if (!name) continue;
      const existing = map.get(name);
      if (!existing || s.updated_at > existing.updated_at) {
        map.set(name, s);
      }
    }
    return map;
  }, [calendarEntries, allSets, allEntryExercises, entry.id, entry.owner]);

  const muscleGroups = useMemo(() => {
    const seen = new Set<string>();
    exercises.forEach((e) => {
      if (!e.deleted_at && e.muscle_group) seen.add(e.muscle_group);
    });
    const ordered = GROUP_ORDER.filter((g) => seen.has(g));
    const extras = [...seen].filter((g) => !GROUP_ORDER.includes(g)).sort();
    return ['All', ...ordered, ...extras];
  }, [exercises]);

  const pickerExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = exercises.filter(
      (e) =>
        !e.deleted_at &&
        (muscleFilter === 'All' || e.muscle_group === muscleFilter) &&
        (!q ||
          e.name.toLowerCase().includes(q) ||
          e.muscle_group.toLowerCase().includes(q) ||
          (e.description ?? '').toLowerCase().includes(q)),
    );
    if (pickerMode?.kind === 'swap') {
      const targetGroup = pickerMode.target.muscle_group;
      return [...list].sort((a, b) => {
        const aMatch = a.muscle_group === targetGroup ? 0 : 1;
        const bMatch = b.muscle_group === targetGroup ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
        return a.name.localeCompare(b.name);
      });
    }
    return [...list].sort((a, b) => a.muscle_group.localeCompare(b.muscle_group) || a.name.localeCompare(b.name));
  }, [exercises, search, muscleFilter, pickerMode]);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F5F1E9]">
      {/* Sticky Minimal Top Bar sitting cleanly below Dynamic Island */}
      <header className="safe-top shrink-0 z-20 px-4 pb-3 bg-[#F5F1E9] border-b border-[#E3DDD2] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 -ml-1 flex items-center justify-center text-[#171615] cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ChevronLeft size={20} />
          </button>
          <div
            className="w-6 h-6 rounded-[6px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: entry.color_hex, color: '#FBF9F4' }}
          >
            <WorkoutIcon icon={entry.icon} size={13} />
          </div>
          <h1 className="font-serif-display text-[19px] font-semibold text-[#171615] truncate">
            {entry.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onFinish(entry)}
          className="h-8 px-4 rounded-full bg-[#C83E2B] text-[#FBF9F4] text-[13px] font-semibold cursor-pointer shrink-0"
        >
          {entry.status === 'done' ? 'Done' : 'Finish'}
        </button>
      </header>

      {/* Borderless Hairline Exercise Sections directly on cream paper */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-24 safe-bottom">
        {entry.status === 'done' && (
          <div className="pt-3 pb-2.5 border-b border-[#E3DDD2] flex items-center justify-between gap-3">
            <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6E685F]">
              Duration
            </span>
            {!editingDuration ? (
              <button
                type="button"
                onClick={() => {
                  setDurationDraft(durMins != null ? String(durMins) : '');
                  setEditingDuration(true);
                }}
                className="font-mono-num text-[12.5px] font-semibold px-3 py-1 rounded-full bg-[#EAE4D9] text-[#171615] cursor-pointer"
              >
                {durLabel ?? 'Set time'}
              </button>
            ) : (
              <form
                className="flex items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = parseInt(durationDraft, 10);
                  if (!Number.isNaN(val) && val > 0) {
                    onUpdateDuration(entry, val);
                  }
                  setEditingDuration(false);
                }}
              >
                <input
                  type="text"
                  inputMode="numeric"
                  value={durationDraft}
                  onChange={(e) => setDurationDraft(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="min"
                  className="w-14 h-7 px-2 rounded-lg bg-white border border-[#D8D1C4] font-mono-num text-[12.5px] text-[#171615] text-center outline-none focus:border-[#171615]"
                />
                <span className="text-[12px] text-[#8C857B]">min</span>
                <button
                  type="submit"
                  className="h-7 px-3 rounded-full bg-[#171615] text-[#FBF9F4] text-[12px] font-semibold cursor-pointer"
                >
                  Save
                </button>
              </form>
            )}
          </div>
        )}
        {activeEntryExercises.map((ee, eeIdx) => {
          const exDef = ee.exercise_id ? exerciseById.get(ee.exercise_id) : undefined;
          const isDuration = exDef?.set_mode === 'duration';
          const isRepsOnly = exDef?.set_mode === 'reps';
          const eeSets = sets
            .filter((s) => s.entry_exercise_id === ee.id && !s.deleted_at)
            .sort((a, b) => a.set_number - b.set_number);
          const prevSet = prevByName.get(ee.exercise_name) ?? null;
          const prevLabel = formatPrev(prevSet, isDuration);

          return (
            <section key={ee.id} className={eeIdx === 0 ? 'pt-5' : 'pt-7'}>
              {/* Exercise Header */}
              <div className="flex items-start justify-between gap-2 pb-2">
                <button
                  type="button"
                  onClick={() => {
                    if (exDef) {
                      setDiagramMissing(false);
                      setInfoExercise(exDef);
                    }
                  }}
                  className="flex items-center gap-1.5 text-left min-w-0 cursor-pointer"
                >
                  <span className="font-display text-[16px] font-semibold leading-5 text-[#171615] truncate">
                    {ee.exercise_name}
                  </span>
                  {exDef && (
                    <span className="text-[#8C857B] shrink-0">
                      <InfoIcon size={14} />
                    </span>
                  )}
                </button>

                <div className="flex items-center gap-2.5 shrink-0">
                  {prevLabel && (
                    <span className="font-mono-num text-[12px] text-[#8C857B]">{prevLabel}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setPickerMode({ kind: 'swap', target: ee });
                    }}
                    className="text-[#6E685F] hover:text-[#171615] cursor-pointer"
                    aria-label="Swap exercise"
                  >
                    <SwapIcon size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveExercise(ee)}
                    className="text-[#ADA69B] hover:text-[#D92D20] cursor-pointer"
                    aria-label="Remove exercise"
                  >
                    <CloseIcon size={14} />
                  </button>
                </div>
              </div>

              {ee.notes && (
                <div className="text-[12px] text-[#6E685F] pb-2">{ee.notes}</div>
              )}

              {/* Set Rows (48px tall, 1px hairline dividers) */}
              <div className="border-b border-[#E3DDD2]">
                {eeSets.map((s, idx) => {
                  const rowTint = s.completed ? `${entry.color_hex}10` : 'transparent';
                  return (
                    <div
                      key={s.id}
                      className="h-12 flex items-center border-t border-[#E3DDD2] transition-colors"
                      style={{ backgroundColor: rowTint }}
                    >
                      <span className="font-mono-num w-7 text-[12px] font-semibold text-[#ADA69B] shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>

                      {isDuration ? (
                        <div className="flex-1 flex items-baseline justify-center gap-1.5">
                          <DraftInput
                            value={formatSeconds(s.duration_sec)}
                            placeholder={prevSet?.duration_sec ? formatSeconds(prevSet.duration_sec) : '30s'}
                            inputMode="text"
                            widthClass="w-16"
                            onCommit={(raw) => {
                              const sec = parseDurationToSeconds(raw);
                              onUpdateSet(s, { duration_sec: sec });
                            }}
                          />
                          <span className="text-[11.5px] text-[#8C857B]">time</span>
                        </div>
                      ) : isRepsOnly ? (
                        <div className="flex-1 flex items-baseline justify-center gap-1">
                          <DraftInput
                            value={s.reps != null ? String(s.reps) : ''}
                            placeholder={prevSet?.reps != null ? String(prevSet.reps) : '10'}
                            inputMode="numeric"
                            widthClass="w-14"
                            onCommit={(raw) => {
                              const val = raw.trim() === '' ? null : parseInt(raw, 10);
                              onUpdateSet(s, { reps: val != null && Number.isNaN(val) ? null : val });
                            }}
                          />
                          <span className="text-[12px] text-[#8C857B]">reps</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex-1 flex items-baseline justify-center gap-1">
                            <DraftInput
                              value={s.weight_lbs != null ? String(s.weight_lbs) : ''}
                              placeholder={prevSet?.weight_lbs != null ? String(prevSet.weight_lbs) : '—'}
                              inputMode="decimal"
                              widthClass="w-16"
                              onCommit={(raw) => {
                                const val = raw.trim() === '' ? null : parseFloat(raw);
                                onUpdateSet(s, { weight_lbs: val != null && Number.isNaN(val) ? null : val });
                              }}
                            />
                            <span className="text-[12px] text-[#8C857B]">lbs</span>
                          </div>
                          <span className="w-5 text-center text-[#ADA69B] text-[14px]">×</span>
                          <div className="flex-1 flex items-baseline justify-center gap-1">
                            <DraftInput
                              value={s.reps != null ? String(s.reps) : ''}
                              placeholder={prevSet?.reps != null ? String(prevSet.reps) : '—'}
                              inputMode="numeric"
                              widthClass="w-12"
                              onCommit={(raw) => {
                                const val = raw.trim() === '' ? null : parseInt(raw, 10);
                                onUpdateSet(s, { reps: val != null && Number.isNaN(val) ? null : val });
                              }}
                            />
                            <span className="text-[12px] text-[#8C857B]">reps</span>
                          </div>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteSet(s)}
                        className="w-7 h-7 flex items-center justify-center text-[#C5BEB2] hover:text-[#D92D20] text-[17px] leading-none cursor-pointer"
                        aria-label="Delete set"
                      >
                        −
                      </button>

                      <div className="w-9 flex justify-end shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            // Atomic autofill + toggle so ghost values are never overwritten
                            const patch: Partial<WorkoutSet> = { completed: !s.completed };
                            if (!s.completed && prevSet) {
                              if (!isDuration && !isRepsOnly && s.weight_lbs == null && prevSet.weight_lbs != null) {
                                patch.weight_lbs = prevSet.weight_lbs;
                              }
                              if (!isDuration && s.reps == null && prevSet.reps != null) {
                                patch.reps = prevSet.reps;
                              }
                              if (isDuration && s.duration_sec == null && prevSet.duration_sec != null) {
                                patch.duration_sec = prevSet.duration_sec;
                              }
                            }
                            onUpdateSet(s, patch);
                          }}
                          className="w-7 h-7 rounded-[7px] border-[1.5px] flex items-center justify-center cursor-pointer transition-colors"
                          style={{
                            backgroundColor: s.completed ? entry.color_hex : '#FBF9F4',
                            borderColor: s.completed ? entry.color_hex : '#CCC5B9',
                            color: s.completed ? '#FBF9F4' : 'transparent',
                          }}
                          aria-label={s.completed ? 'Uncheck set' : 'Complete set'}
                        >
                          <CheckIcon size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => onAddSet(ee, eeSets[eeSets.length - 1])}
                className="mt-2 py-1 text-[13px] font-medium text-[#6E685F] hover:text-[#171615] cursor-pointer"
              >
                + Set
              </button>
            </section>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setSearch('');
            setMuscleFilter('All');
            setPickerMode({ kind: 'add' });
          }}
          className="mt-7 w-full h-11 rounded-xl border-[1.5px] border-dashed border-[#C7C0B4] text-[13.5px] font-semibold text-[#6E685F] hover:text-[#171615] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <PlusIcon size={15} /> Add Exercise
        </button>
      </div>

      {/* Coaching / Rehab Cue + Ink-Wash Diagram Sheet */}
      {infoExercise && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/35 flex items-end justify-center"
          onClick={() => setInfoExercise(null)}
        >
          <div
            className="anim-sheet-up w-full max-w-[460px] bg-[#FBF9F4] rounded-t-2xl border-t border-[#E3DDD2] p-5 safe-bottom space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#6E685F]">
                  {infoExercise.muscle_group}
                </div>
                <h2 className="font-serif-display text-[20px] font-semibold text-[#171615] mt-0.5">
                  {infoExercise.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInfoExercise(null)}
                className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
              >
                <CloseIcon size={15} />
              </button>
            </div>
            {AVAILABLE_DIAGRAMS.has(exerciseDiagramSlug(infoExercise.name)) && !diagramMissing && (
              <div className="rounded-xl border border-[#E3DDD2] bg-[#FBF9F4] overflow-hidden aspect-[4/3]">
                <img
                  src={exerciseDiagramPath(infoExercise.name)}
                  alt={`${infoExercise.name} form diagram`}
                  className="w-full h-full object-contain block mix-blend-multiply"
                  onError={() => setDiagramMissing(true)}
                />
              </div>
            )}
            <p className="text-[14px] leading-relaxed text-[#4E4A44]">
              {infoExercise.description || 'No coaching notes yet.'}
            </p>
          </div>
        </div>
      )}

      {/* Add / Swap Exercise Picker Sheet */}
      {pickerMode && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end justify-center"
          onClick={() => setPickerMode(null)}
        >
          <div
            className="anim-sheet-up w-full max-w-[460px] h-[78dvh] bg-[#FBF9F4] rounded-t-2xl border-t border-[#E3DDD2] p-4 safe-bottom flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#171615]">
                {pickerMode.kind === 'swap' ? `Swap ${pickerMode.target.exercise_name}` : 'Add Exercise'}
              </h2>
              <button
                type="button"
                onClick={() => setPickerMode(null)}
                className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
              >
                <CloseIcon size={15} />
              </button>
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search exercises…"
              className="h-10 px-3 rounded-xl bg-white border border-[#E3DDD2] text-[14px] outline-none focus:border-[#171615] shrink-0"
            />

            <div
              data-no-tab-swipe="true"
              className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 shrink-0"
            >
              {muscleGroups.map((grp) => {
                const active = muscleFilter === grp;
                return (
                  <button
                    key={grp}
                    type="button"
                    onClick={() => setMuscleFilter(grp)}
                    className={`px-3 py-1 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#171615] text-[#FBF9F4]'
                        : 'bg-[#EAE4D9] text-[#5E5B55]'
                    }`}
                  >
                    {grp}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E3DDD2]">
              {pickerExercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => {
                    if (pickerMode.kind === 'swap') {
                      const prevMode = pickerMode.target.exercise_id
                        ? exerciseById.get(pickerMode.target.exercise_id)?.set_mode
                        : undefined;
                      onSwapExercise(pickerMode.target, ex, prevMode !== ex.set_mode);
                    } else {
                      onAddExercise(ex);
                    }
                    setPickerMode(null);
                  }}
                  className="w-full py-3 flex items-center justify-between text-left cursor-pointer hover:bg-[#F5F1E9] px-1"
                >
                  <span className="text-[14.5px] font-medium text-[#171615]">{ex.name}</span>
                  <span className="text-[11.5px] text-[#8C857B] shrink-0 ml-3">{ex.muscle_group}</span>
                </button>
              ))}
            </div>

            {/* Quick custom exercise creation */}
            <div className="pt-2 border-t border-[#E3DDD2] flex gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="New custom exercise"
                className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#E3DDD2] text-[13.5px] outline-none"
              />
              <select
                value={customGroup}
                onChange={(e) => setCustomGroup(e.target.value)}
                className="h-10 px-2 rounded-xl bg-[#EAE4D9] text-[12.5px] font-medium outline-none"
              >
                {['Legs', 'Glutes', 'Back', 'Chest', 'Shoulders', 'Arms', 'Core'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!customName.trim()) return;
                  const created = onCreateCustomExercise(customName.trim(), customGroup);
                  if (pickerMode.kind === 'swap') {
                    const prevMode = pickerMode.target.exercise_id
                      ? exerciseById.get(pickerMode.target.exercise_id)?.set_mode
                      : undefined;
                    onSwapExercise(pickerMode.target, created, prevMode !== created.set_mode);
                  } else {
                    onAddExercise(created);
                  }
                  setCustomName('');
                  setPickerMode(null);
                }}
                className="px-3 h-10 rounded-xl bg-[#171615] text-[#FBF9F4] text-[12.5px] font-semibold cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
