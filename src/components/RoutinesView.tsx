import { useMemo, useState } from 'react';
import type { Exercise, Owner, TemplateExercise, WorkoutIconKey, WorkoutTemplate } from '../types';
import { CloseIcon, PlusIcon, WorkoutIcon } from '../data/icons';

interface RoutinesViewProps {
  templates: WorkoutTemplate[];
  templateExercises: TemplateExercise[];
  exercises: Exercise[];
  onStartTemplateToday: (tpl: WorkoutTemplate) => void;
  onFillNext4Weeks: () => number;
  onAssignWeekdayTemplate: (weekdayMon0: number, templateId: string | null) => void;
  onCreateTemplate: (input: {
    owner: Owner;
    name: string;
    icon: WorkoutIconKey;
    color_hex: string;
    tint_hex: string;
  }) => WorkoutTemplate;
  onDeleteTemplate: (tpl: WorkoutTemplate) => void;
  onUpdateTemplateExerciseSets: (te: TemplateExercise, delta: number) => void;
  onRemoveTemplateExercise: (te: TemplateExercise) => void;
  onAddTemplateExercise: (tplId: string, exercise: Exercise) => void;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const RISO_SWATCHES = [
  { color: '#C83E2B', tint: '#F7E3DF' }, // Cinnabar Vermilion
  { color: '#245B7A', tint: '#DFECF2' }, // Azurite Blue
  { color: '#2A6F55', tint: '#DFF0E8' }, // Malachite Pine
  { color: '#48426D', tint: '#E6E4F2' }, // Indigo-Plum
  { color: '#B8425E', tint: '#F6E2E7' }, // Begonia Rose
  { color: '#8C6A20', tint: '#F3EAD4' }, // Mineral Ochre
];

const ICON_CHOICES: WorkoutIconKey[] = [
  'bolt',
  'pull',
  'leg',
  'barbell',
  'star',
  'kettlebell',
  'dial20',
  'activity',
];

export function RoutinesView({
  templates,
  templateExercises,
  exercises,
  onStartTemplateToday,
  onFillNext4Weeks,
  onAssignWeekdayTemplate,
  onCreateTemplate,
  onDeleteTemplate,
  onUpdateTemplateExerciseSets,
  onRemoveTemplateExercise,
  onAddTemplateExercise,
}: RoutinesViewProps) {
  const [owner, setOwner] = useState<Owner>('me');
  const [ownerAnim, setOwnerAnim] = useState<'next' | 'prev' | null>(null);
  const selectOwner = (next: Owner) => {
    if (next === owner) return;
    setOwnerAnim(next === 'her' ? 'next' : 'prev');
    setOwner(next);
  };
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickingWeekday, setPickingWeekday] = useState<number | null>(null);
  const [fillMsg, setFillMsg] = useState('');
  const [search, setSearch] = useState('');

  // New routine sheet state
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSwatch, setNewSwatch] = useState(RISO_SWATCHES[0]);
  const [newIcon, setNewIcon] = useState<WorkoutIconKey>('bolt');

  const editingTpl = useMemo(
    () => (editingTplId ? templates.find((t) => t.id === editingTplId && !t.deleted_at) ?? null : null),
    [editingTplId, templates],
  );

  const ownerTemplates = useMemo(
    () =>
      templates
        .filter((t) => !t.deleted_at && t.owner === owner)
        .sort((a, b) => a.sort_order - b.sort_order),
    [templates, owner],
  );

  const hisSchedulable = useMemo(
    () =>
      templates
        .filter((t) => !t.deleted_at && t.owner === 'me')
        .sort((a, b) => a.sort_order - b.sort_order),
    [templates],
  );

  const exerciseById = useMemo(
    () => new Map(exercises.filter((e) => !e.deleted_at).map((e) => [e.id, e])),
    [exercises],
  );

  const weeklyPlan = useMemo(() => {
    const map = new Map<number, WorkoutTemplate>();
    templates.forEach((t) => {
      if (!t.deleted_at && t.owner === 'me' && t.default_weekday != null) {
        map.set(t.default_weekday, t);
      }
    });
    return map;
  }, [templates]);

  const handleAutoFill = () => {
    const count = onFillNext4Weeks();
    setFillMsg(count > 0 ? `Scheduled ${count}` : 'All set');
    setTimeout(() => setFillMsg(''), 2200);
  };

  const openNewSheet = () => {
    setNewName('');
    if (owner === 'her') {
      setNewSwatch(RISO_SWATCHES[4]); // Berry Pink
      setNewIcon('star');
    } else {
      setNewSwatch(RISO_SWATCHES[0]); // Signal Orange
      setNewIcon('bolt');
    }
    setCreating(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = onCreateTemplate({
      owner,
      name: trimmed,
      icon: newIcon,
      color_hex: newSwatch.color,
      tint_hex: newSwatch.tint,
    });
    setCreating(false);
    setNewName('');
    setSearch('');
    setConfirmDelete(false);
    setEditingTplId(created.id);
  };

  const editingItems = useMemo(() => {
    if (!editingTpl) return [];
    return templateExercises
      .filter((te) => te.template_id === editingTpl.id && !te.deleted_at)
      .sort((a, b) => a.order_index - b.order_index);
  }, [editingTpl, templateExercises]);

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises
      .filter((e) => !e.deleted_at && (!q || e.name.toLowerCase().includes(q) || e.muscle_group.toLowerCase().includes(q)))
      .slice(0, 20);
  }, [exercises, search]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <header className="shrink-0 px-4 pt-3 pb-3 flex items-center justify-between gap-2">
        <h1 className="font-serif-display text-[24px] font-semibold text-[#171615]">Routines</h1>
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative grid grid-cols-2 p-[3px] rounded-lg bg-[#EAE4D9]">
            <span
              aria-hidden="true"
              className="absolute top-[3px] bottom-[3px] left-[3px] rounded-[6px] bg-[#FBF9F4] border border-[#DDD6CA] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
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
          <button
            type="button"
            onClick={openNewSheet}
            className="w-8 h-8 rounded-lg bg-[#EAE4D9] text-[#171615] flex items-center justify-center cursor-pointer"
            aria-label="New routine"
          >
            <PlusIcon size={16} />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-6">
        <div
          key={owner}
          className={`space-y-5 ${
            ownerAnim === 'next' ? 'anim-owner-next' : ownerAnim === 'prev' ? 'anim-owner-prev' : ''
          }`}
        >
        {/* Weekly Auto-Fill Strip (Me only — Her is unscheduled drop-in) */}
        {owner === 'me' && (
          <div className="bg-[#FBF9F4] border border-[#E3DDD2] rounded-[14px] p-4 space-y-3">
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((wd, idx) => {
                const tpl = weeklyPlan.get(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPickingWeekday(idx)}
                    className="flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <span className="font-mono-num text-[11px] font-semibold text-[#6E685F]">
                      {wd}
                    </span>
                    <div
                      className="w-9 h-9 rounded-[9px] flex items-center justify-center"
                      style={
                        tpl
                          ? { backgroundColor: tpl.color_hex, color: '#FBF9F4' }
                          : { backgroundColor: '#F5F1E9', border: '1.5px dashed #D5CEC2', color: 'transparent' }
                      }
                    >
                      {tpl ? <WorkoutIcon icon={tpl.icon} size={17} /> : null}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAutoFill}
              className="w-full h-10 rounded-full bg-[#171615] text-[#FBF9F4] text-[13px] font-semibold cursor-pointer"
            >
              {fillMsg || 'Fill Next 4 Weeks'}
            </button>
          </div>
        )}

        {/* Template List */}
        <div className="space-y-2.5">
          {ownerTemplates.map((tpl) => {
            const count = templateExercises.filter(
              (te) => te.template_id === tpl.id && !te.deleted_at,
            ).length;
            return (
              <div
                key={tpl.id}
                className="bg-[#FBF9F4] border border-[#E3DDD2] rounded-[14px] p-4 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setConfirmDelete(false);
                    setEditingTplId(tpl.id);
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div
                    className="w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0"
                    style={{ backgroundColor: tpl.color_hex, color: '#FBF9F4' }}
                  >
                    <WorkoutIcon icon={tpl.icon} size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-[16px] font-semibold text-[#171615] truncate">
                      {tpl.name}
                    </div>
                    <div className="text-[12px] text-[#6E685F] truncate">
                      {count} exercises
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onStartTemplateToday(tpl)}
                  className="h-9 px-4 rounded-full bg-[#EAE4D9] text-[#171615] text-[12.5px] font-semibold shrink-0 cursor-pointer"
                >
                  Start
                </button>
              </div>
            );
          })}
        </div>
        </div>
      </div>

      {/* New Routine Bottom Sheet */}
      {creating && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end justify-center"
          onClick={() => setCreating(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            className="anim-sheet-up w-full max-w-[460px] bg-[#FBF9F4] rounded-t-2xl border-t border-[#E3DDD2] p-5 safe-bottom space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#171615]">
                New Routine ({owner === 'me' ? 'Me' : 'Her'})
              </h2>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
              >
                <CloseIcon size={15} />
              </button>
            </div>

            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Routine name"
              autoFocus
              required
              className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#E3DDD2] text-[15px] text-[#171615] outline-none focus:border-[#171615]"
            />

            {/* Color Swatches */}
            <div className="flex items-center justify-between px-1">
              {RISO_SWATCHES.map((sw) => {
                const selected = newSwatch.color === sw.color;
                return (
                  <button
                    key={sw.color}
                    type="button"
                    onClick={() => setNewSwatch(sw)}
                    className="w-7 h-7 rounded-full cursor-pointer transition-transform"
                    style={{
                      backgroundColor: sw.color,
                      outline: selected ? '2px solid #171615' : 'none',
                      outlineOffset: '2px',
                    }}
                    aria-label={`Color ${sw.color}`}
                  />
                );
              })}
            </div>

            {/* 4×2 Icon Grid */}
            <div className="grid grid-cols-4 gap-2">
              {ICON_CHOICES.map((ic) => {
                const selected = newIcon === ic;
                return (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setNewIcon(ic)}
                    className="h-10 rounded-[9px] flex items-center justify-center cursor-pointer transition-colors"
                    style={
                      selected
                        ? { backgroundColor: newSwatch.color, color: '#FBF9F4' }
                        : { backgroundColor: newSwatch.tint, color: newSwatch.color }
                    }
                    aria-label={`Icon ${ic}`}
                  >
                    <WorkoutIcon icon={ic} size={18} />
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={!newName.trim()}
              className="w-full h-11 rounded-full bg-[#171615] text-[#FBF9F4] text-[14px] font-semibold cursor-pointer disabled:opacity-40"
            >
              Create
            </button>
          </form>
        </div>
      )}

      {/* Explicit Weekday Assignment Sheet (no silent stealing!) */}
      {pickingWeekday !== null && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end justify-center"
          onClick={() => setPickingWeekday(null)}
        >
          <div
            className="anim-sheet-up w-full max-w-[460px] bg-[#FBF9F4] rounded-t-2xl border-t border-[#E3DDD2] p-5 safe-bottom space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-1">
              <h2 className="font-display text-[17px] font-semibold text-[#171615]">
                {WEEKDAY_NAMES[pickingWeekday]}
              </h2>
              <button
                type="button"
                onClick={() => setPickingWeekday(null)}
                className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
              >
                <CloseIcon size={15} />
              </button>
            </div>

            {hisSchedulable.map((tpl) => {
              const selected = weeklyPlan.get(pickingWeekday)?.id === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onAssignWeekdayTemplate(pickingWeekday, tpl.id);
                    setPickingWeekday(null);
                  }}
                  className={`w-full flex items-center justify-between p-3 rounded-xl cursor-pointer transition ${
                    selected ? 'bg-[#EAE4D9] border border-[#171615]' : 'bg-[#F5F1E9] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0"
                      style={{ backgroundColor: tpl.color_hex, color: '#FBF9F4' }}
                    >
                      <WorkoutIcon icon={tpl.icon} size={16} />
                    </div>
                    <span className="font-display text-[15px] font-semibold text-[#171615]">
                      {tpl.name}
                    </span>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                onAssignWeekdayTemplate(pickingWeekday, null);
                setPickingWeekday(null);
              }}
              className="w-full h-11 rounded-xl border border-[#E3DDD2] text-[13.5px] font-semibold text-[#6E685F] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Template Editor Sheet */}
      {editingTpl && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end justify-center"
          onClick={() => {
            setEditingTplId(null);
            setConfirmDelete(false);
          }}
        >
          <div
            className="anim-sheet-up w-full max-w-[460px] h-[82dvh] bg-[#FBF9F4] rounded-t-2xl border-t border-[#E3DDD2] p-4 safe-bottom flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-[7px] flex items-center justify-center"
                  style={{ backgroundColor: editingTpl.color_hex, color: '#FBF9F4' }}
                >
                  <WorkoutIcon icon={editingTpl.icon} size={15} />
                </div>
                <h2 className="font-display text-[17px] font-semibold text-[#171615]">
                  {editingTpl.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingTplId(null);
                  setConfirmDelete(false);
                }}
                className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
              >
                <CloseIcon size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E3DDD2]">
              {editingItems.map((te) => {
                const ex = exerciseById.get(te.exercise_id);
                return (
                  <div key={te.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-[#171615] truncate">
                        {ex?.name ?? 'Exercise'}
                      </div>
                      <div className="font-mono-num text-[11.5px] text-[#8C857B]">
                        {te.target_reps}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateTemplateExerciseSets(te, -1)}
                        className="w-7 h-7 rounded-lg bg-[#EAE4D9] text-[16px] leading-none cursor-pointer"
                      >
                        −
                      </button>
                      <span className="font-mono-num w-6 text-center text-[13px] font-semibold">
                        {te.default_sets}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateTemplateExerciseSets(te, 1)}
                        className="w-7 h-7 rounded-lg bg-[#EAE4D9] text-[16px] leading-none cursor-pointer"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveTemplateExercise(te)}
                        className="w-7 h-7 flex items-center justify-center text-[#ADA69B] hover:text-[#D92D20] cursor-pointer"
                      >
                        <CloseIcon size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}

              <div className="pt-4 space-y-2">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Add exercise…"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#E3DDD2] text-[13.5px] outline-none"
                />
                {search.trim().length > 0 && (
                  <div className="divide-y divide-[#E3DDD2]">
                    {filteredExercises.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => {
                          onAddTemplateExercise(editingTpl.id, ex);
                          setSearch('');
                        }}
                        className="w-full py-2.5 flex items-center justify-between text-left cursor-pointer"
                      >
                        <span className="text-[13.5px] text-[#171615]">{ex.name}</span>
                        <PlusIcon size={14} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Inline Two-Step Delete Footer */}
            <div className="pt-3 border-t border-[#E3DDD2]">
              {confirmDelete ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 h-10 rounded-full bg-[#EAE4D9] text-[#171615] text-[13px] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTemplate(editingTpl);
                      setConfirmDelete(false);
                      setEditingTplId(null);
                    }}
                    className="flex-1 h-10 rounded-full bg-[#D92D20] text-[#FBF9F4] text-[13px] font-semibold cursor-pointer"
                  >
                    Delete Routine
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full h-10 rounded-full border border-[#E3DDD2] text-[#D92D20] text-[13px] font-semibold cursor-pointer"
                >
                  Delete Routine
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
