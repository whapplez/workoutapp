import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  CalendarEntry,
  EntryExercise,
  Owner,
  OwnerView,
  TemplateExercise,
  WorkoutIconKey,
  WorkoutTemplate,
  Exercise,
} from '../types';
import { formatElapsedMinutes, getElapsedMinutes, parseDateIso, toDateIso } from '../data/seedData';
import { ChevronLeft, ChevronRight, ChineseSealBg, ChineseSealSplitBg, CloseIcon, PlusIcon, TrashIcon, WorkoutIcon } from '../data/icons';

interface CalendarViewProps {
  entries: CalendarEntry[];
  templates: WorkoutTemplate[];
  templateExercises: TemplateExercise[];
  entryExercises: EntryExercise[];
  exercises: Exercise[];
  ownerView: OwnerView;
  onOwnerViewChange: (view: OwnerView) => void;
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onStartEntry: (entry: CalendarEntry) => void;
  onMoveEntry: (entryId: string, targetDateIso: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onUndoDelete: () => void;
  hasUndo: boolean;
  onScheduleTemplate: (dateIso: string, template: WorkoutTemplate) => void;
  onScheduleCustomEntry: (input: {
    dateIso: string;
    owner: Owner;
    title: string;
    icon: WorkoutIconKey;
    color_hex: string;
    tint_hex: string;
    startNow?: boolean;
  }) => void;
  onUpdateDuration: (entry: CalendarEntry, minutes: number) => void;
  accountSlot?: React.ReactNode;
}

interface DayCellInfo {
  iso: string;
  num: number;
  inMonth: boolean;
  isToday: boolean;
}

interface DragState {
  entry: CalendarEntry;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  hoveredIso: string | null;
  overTrash: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const OWNER_MODES: OwnerView[] = ['me', 'her', 'both'];
const OWNER_ORDER: Record<OwnerView, number> = { me: 0, her: 1, both: 2 };
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const SEAL_SWATCHES = [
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

function sealTiltDeg(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 45) - 22) / 10; // -2.2deg to +2.2deg
}

function sealVariant(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 17 + seed.charCodeAt(i)) | 0;
  return Math.abs(h) % 3;
}

function buildMonthGrid(year: number, month0: number, todayIso: string): DayCellInfo[] {
  const first = new Date(year, month0, 1);
  const startOffset = first.getDay() === 0 ? 6 : first.getDay() - 1; // Monday-start
  const gridStart = new Date(year, month0, 1 - startOffset);
  const cells: DayCellInfo[] = [];
  const totalDaysInMonth = new Date(year, month0 + 1, 0).getDate();
  const rowsNeeded = Math.ceil((startOffset + totalDaysInMonth) / 7);
  const totalCells = rowsNeeded * 7;

  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(gridStart);
    dt.setDate(gridStart.getDate() + i);
    const iso = toDateIso(dt);
    cells.push({
      iso,
      num: dt.getDate(),
      inMonth: dt.getMonth() === month0,
      isToday: iso === todayIso,
    });
  }
  return cells;
}

function formatWeekdayDate(iso: string): string {
  const dt = parseDateIso(iso);
  return `${WEEKDAY_SHORT[dt.getDay()]}, ${MONTH_NAMES[dt.getMonth()].slice(0, 3)} ${dt.getDate()}`;
}

export function CalendarView({
  entries,
  templates,
  templateExercises,
  entryExercises,
  exercises,
  ownerView,
  onOwnerViewChange,
  selectedDate,
  onSelectDate,
  onStartEntry,
  onMoveEntry,
  onDeleteEntry,
  onUndoDelete,
  hasUndo,
  onScheduleTemplate,
  onScheduleCustomEntry,
  onUpdateDuration,
  accountSlot,
}: CalendarViewProps) {
  const [todayIso, setTodayIso] = useState(() => toDateIso(new Date()));
  const initialDate = useMemo(() => parseDateIso(selectedDate), []);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [monthDir, setMonthDir] = useState<'next' | 'prev' | null>(null);
  const [ownerAnim, setOwnerAnim] = useState<'next' | 'prev' | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [previewEntryId, setPreviewEntryId] = useState<string | null>(null);
  const [editingDuration, setEditingDuration] = useState(false);
  const [durationDraft, setDurationDraft] = useState('');

  // Ad-hoc custom workout creator state (inside the picker sheet)
  const [customMode, setCustomMode] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customOwner, setCustomOwner] = useState<Owner>('me');
  const [customSwatch, setCustomSwatch] = useState(SEAL_SWATCHES[0]);
  const [customIcon, setCustomIcon] = useState<WorkoutIconKey>('bolt');

  // Drop & trash release animation state
  type DropAnimState = {
    entry: CalendarEntry;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    kind: 'trash' | 'move' | 'cancel';
    active: boolean;
  };
  const [dropAnim, setDropAnim] = useState<DropAnimState | null>(null);
  const [trashGulp, setTrashGulp] = useState(false);
  const [landedEntryId, setLandedEntryId] = useState<string | null>(null);

  // Horizontal month swipe state
  const [monthSwipeX, setMonthSwipeX] = useState(0);
  const [monthSwiping, setMonthSwiping] = useState(false);
  const monthSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    locked: 'h' | 'v' | null;
  } | null>(null);

  // Dynamic month title sizing so every month fills the available header width
  const monthSlotRef = useRef<HTMLDivElement | null>(null);
  const monthMeasureRef = useRef<HTMLSpanElement | null>(null);
  const [monthFontSize, setMonthFontSize] = useState(24);

  useLayoutEffect(() => {
    const slot = monthSlotRef.current;
    const probe = monthMeasureRef.current;
    if (!slot || !probe) return;
    const recompute = () => {
      const naturalW = probe.getBoundingClientRect().width;
      const availW = Math.max(76, slot.clientWidth - 56); // subtract < (22px) + > (22px) + breathing margin
      if (naturalW <= 0) return;
      const next = Math.max(17, Math.min(26, Math.floor((availW / naturalW) * 26 * 10) / 10));
      setMonthFontSize((prev) => (Math.abs(prev - next) < 0.2 ? prev : next));
    };
    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(slot);
    return () => ro.disconnect();
  }, [viewMonth]);

  const selectOwnerView = (mode: OwnerView) => {
    if (mode === ownerView) return;
    setOwnerAnim(OWNER_ORDER[mode] > OWNER_ORDER[ownerView] ? 'next' : 'prev');
    onOwnerViewChange(mode);
  };

  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const trashRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<Map<string, { el: HTMLDivElement; inMonth: boolean }>>(new Map());
  const animTimersRef = useRef<number[]>([]);
  const animRafsRef = useRef<number[]>([]);

  const clearAnimHandles = () => {
    animTimersRef.current.forEach((id) => window.clearTimeout(id));
    animTimersRef.current = [];
    animRafsRef.current.forEach((id) => window.cancelAnimationFrame(id));
    animRafsRef.current = [];
  };

  useEffect(() => clearAnimHandles, []);

  // Refresh "today" highlight when the PWA returns from background overnight
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') {
        const next = toDateIso(new Date());
        setTodayIso((prev) => (prev === next ? prev : next));
      }
    };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  const activeEntries = useMemo(
    () => entries.filter((e) => !e.deleted_at),
    [entries],
  );

  // Store arrays per owner so multiple same-day sessions never hide each other
  const byDate = useMemo(() => {
    const map = new Map<string, { me: CalendarEntry[]; her: CalendarEntry[] }>();
    for (const e of activeEntries) {
      const slot = map.get(e.date_iso) ?? { me: [], her: [] };
      if (e.owner === 'me') slot.me.push(e);
      else slot.her.push(e);
      map.set(e.date_iso, slot);
    }
    return map;
  }, [activeEntries]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, todayIso),
    [viewYear, viewMonth, todayIso],
  );

  const exerciseById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises],
  );

  const getTemplateExerciseCount = (templateId: string | null): number => {
    if (!templateId) return 0;
    return templateExercises.filter((te) => te.template_id === templateId && !te.deleted_at).length;
  };

  const getEntryExerciseCount = (entry: CalendarEntry): number => {
    const actualCount = entryExercises.filter(
      (ee) => ee.entry_id === entry.id && !ee.deleted_at,
    ).length;
    if (actualCount > 0) return actualCount;
    return getTemplateExerciseCount(entry.template_id);
  };

  const getEntryExercises = (entry: CalendarEntry): Array<{ name: string; meta: string }> => {
    const actual = entryExercises
      .filter((ee) => ee.entry_id === entry.id && !ee.deleted_at)
      .sort((a, b) => a.order_index - b.order_index);
    if (actual.length > 0) {
      return actual.map((ee) => ({ name: ee.exercise_name, meta: ee.muscle_group }));
    }
    if (!entry.template_id) return [];
    return templateExercises
      .filter((te) => te.template_id === entry.template_id && !te.deleted_at)
      .sort((a, b) => a.order_index - b.order_index)
      .map((te) => ({
        name: exerciseById.get(te.exercise_id)?.name ?? '',
        meta: `${te.default_sets}×${te.target_reps}`,
      }))
      .filter((x) => Boolean(x.name));
  };

  const shiftMonth = (delta: number) => {
    setMonthDir(delta > 0 ? 'next' : 'prev');
    const dt = new Date(viewYear, viewMonth + delta, 1);
    const nextYear = dt.getFullYear();
    const nextMonth = dt.getMonth();
    setViewYear(nextYear);
    setViewMonth(nextMonth);

    // Jump selectedDate to the first workout in the target month (or the 1st if none)
    const prefix = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-`;
    const matches = activeEntries
      .filter((e) => e.date_iso.startsWith(prefix) && (ownerView === 'both' || e.owner === ownerView))
      .sort((a, b) => a.date_iso.localeCompare(b.date_iso));
    onSelectDate(matches.length > 0 ? matches[0].date_iso : `${prefix}01`);
  };

  const handleGridPointerDown = (e: React.PointerEvent) => {
    if (dragRef.current) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('button')) return;
    monthSwipeRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      locked: null,
    };
  };

  const handleGridPointerMove = (e: React.PointerEvent) => {
    const g = monthSwipeRef.current;
    if (!g || g.pointerId !== e.pointerId || dragRef.current) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.locked === null && Math.hypot(dx, dy) > 10) {
      g.locked = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'h' : 'v';
      if (g.locked === 'h') {
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // ignore capture failures on synthetic events
        }
      }
    }
    if (g.locked === 'h') {
      setMonthSwiping(true);
      setMonthSwipeX(Math.max(-56, Math.min(56, dx * 0.35)));
    }
  };

  const handleGridPointerUp = (e: React.PointerEvent) => {
    const g = monthSwipeRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const wasHorizontal = g.locked === 'h';
    monthSwipeRef.current = null;
    setMonthSwiping(false);
    setMonthSwipeX(0);
    if (wasHorizontal && Math.abs(dx) >= 44) {
      shiftMonth(dx < 0 ? 1 : -1);
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 180);
    }
  };

  const handleGridPointerCancel = () => {
    monthSwipeRef.current = null;
    setMonthSwiping(false);
    setMonthSwipeX(0);
  };

  const startDrag = (e: React.PointerEvent, entry: CalendarEntry) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    clearAnimHandles();
    setDropAnim(null);
    setTrashGulp(false);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const next: DragState = {
      entry,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      hoveredIso: null,
      overTrash: false,
    };
    dragRef.current = next;
    setDrag(next);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const cur = dragRef.current;
    if (!cur) return;

    const dist = Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY);
    const active = cur.active || dist >= 6;
    if (!active) return;

    let overTrash = false;
    if (trashRef.current) {
      const r = trashRef.current.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      overTrash = Math.hypot(e.clientX - cx, e.clientY - cy) < 76;
    }

    let hoveredIso: string | null = null;
    if (!overTrash) {
      cellRefs.current.forEach(({ el }, iso) => {
        const r = el.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
          hoveredIso = iso;
        }
      });
    }

    const updated: DragState = {
      ...cur,
      active: true,
      x: e.clientX,
      y: e.clientY,
      overTrash,
      hoveredIso,
    };
    dragRef.current = updated;
    setDrag(updated);
  };

  const handlePointerUp = () => {
    const cur = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!cur) return;

    if (!cur.active) {
      onSelectDate(cur.entry.date_iso);
      return;
    }

    // Suppress trailing synthesized click on iOS after a drag finishes
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 180);

    if (cur.overTrash) {
      const r = trashRef.current?.getBoundingClientRect();
      const toX = r ? r.left + r.width / 2 : window.innerWidth / 2;
      const toY = r ? r.top + r.height / 2 : window.innerHeight - 68;
      setDropAnim({
        entry: cur.entry,
        fromX: cur.x,
        fromY: cur.y,
        toX,
        toY,
        kind: 'trash',
        active: false,
      });
      const raf1 = window.requestAnimationFrame(() => {
        const raf2 = window.requestAnimationFrame(() => {
          setDropAnim((prev) => (prev ? { ...prev, active: true } : null));
        });
        animRafsRef.current.push(raf2);
      });
      animRafsRef.current.push(raf1);
      animTimersRef.current.push(window.setTimeout(() => setTrashGulp(true), 110));
      onDeleteEntry(cur.entry.id);
      animTimersRef.current.push(
        window.setTimeout(() => {
          setDropAnim(null);
          setTrashGulp(false);
        }, 260),
      );
    } else {
      const isMove = Boolean(cur.hoveredIso && cur.hoveredIso !== cur.entry.date_iso);
      const targetIso = isMove ? cur.hoveredIso! : cur.entry.date_iso;
      const cell = cellRefs.current.get(targetIso);
      const r = cell?.el.getBoundingClientRect();
      const toX = r ? r.left + r.width / 2 : cur.x;
      const toY = r ? r.top + r.height / 2 + 12 : cur.y;

      if (isMove) {
        onMoveEntry(cur.entry.id, targetIso);
        onSelectDate(targetIso);
      }

      setDropAnim({
        entry: cur.entry,
        fromX: cur.x,
        fromY: cur.y,
        toX,
        toY,
        kind: isMove ? 'move' : 'cancel',
        active: false,
      });
      const raf1 = window.requestAnimationFrame(() => {
        const raf2 = window.requestAnimationFrame(() => {
          setDropAnim((prev) => (prev ? { ...prev, active: true } : null));
        });
        animRafsRef.current.push(raf2);
      });
      animRafsRef.current.push(raf1);
      animTimersRef.current.push(
        window.setTimeout(() => {
          setDropAnim(null);
          setLandedEntryId(cur.entry.id);
          animTimersRef.current.push(window.setTimeout(() => setLandedEntryId(null), 200));
        }, 200),
      );
    }
  };

  // Dedicated cancel handler: iOS edge-swipes / notifications must NEVER delete or move a workout
  const handlePointerCancel = () => {
    dragRef.current = null;
    setDrag(null);
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 180);
  };

  const renderTile = (
    entry: CalendarEntry,
    opts?: { splitSide?: 'left' | 'right'; extraCount?: number; muted?: boolean },
  ) => {
    const isDone = entry.status === 'done';
    const isDraggingThis = drag?.active && drag.entry.id === entry.id;
    const isDroppingThis = dropAnim?.kind !== 'trash' && dropAnim?.entry.id === entry.id;
    const justLanded = landedEntryId === entry.id;
    const width = opts?.splitSide ? 16 : 30;
    const radius = isDone
      ? opts?.splitSide === 'left'
        ? '4px 1.5px 1.5px 4px'
        : opts?.splitSide === 'right'
          ? '1.5px 4px 4px 1.5px'
          : '4px'
      : opts?.splitSide === 'left'
        ? '8px 2px 2px 8px'
        : opts?.splitSide === 'right'
          ? '2px 8px 8px 2px'
          : '8px';
    const iconSize = opts?.splitSide ? 11 : 15;
    const tilt = isDone && !opts?.splitSide && !isDraggingThis ? `rotate(${sealTiltDeg(entry.date_iso)}deg)` : undefined;

    return (
      <div
        onPointerDown={(e) => startDrag(e, entry)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        style={{
          width,
          height: 30,
          borderRadius: isDone ? undefined : radius,
          backgroundColor: isDone ? 'transparent' : entry.tint_hex,
          color: isDone ? '#F5F1E9' : entry.color_hex,
          border: isDone ? 'none' : `1.5px dashed ${entry.color_hex}`,
          opacity: isDraggingThis ? 0.25 : isDroppingThis ? 0 : opts?.muted ? 0.58 : 1,
          transform: tilt,
          touchAction: 'none',
        }}
        className={`relative flex items-center justify-center cursor-grab active:cursor-grabbing select-none shrink-0 ${
          isDone ? 'mix-blend-multiply' : ''
        } ${justLanded ? 'anim-stamp-land' : ''}`}
      >
        {isDone && (
          opts?.splitSide ? (
            <ChineseSealSplitBg color={entry.color_hex} side={opts.splitSide} paperColor="#F5F1E9" />
          ) : (
            <ChineseSealBg color={entry.color_hex} paperColor="#F5F1E9" variant={sealVariant(entry.date_iso)} />
          )
        )}
        <WorkoutIcon icon={entry.icon} size={iconSize} className="relative z-10" />
        {opts?.extraCount && opts.extraCount > 0 ? (
          <span className="absolute -top-1 -right-1 z-20 w-2 h-2 rounded-full bg-[#171615] ring-1 ring-[#F5F1E9]" />
        ) : null}
      </div>
    );
  };

  const selectedSlot = byDate.get(selectedDate) ?? { me: [], her: [] };
  const visibleSelected: CalendarEntry[] = [];
  if (ownerView === 'me') visibleSelected.push(...selectedSlot.me);
  else if (ownerView === 'her') visibleSelected.push(...selectedSlot.her);
  else visibleSelected.push(...selectedSlot.me, ...selectedSlot.her);

  const canAddMore =
    visibleSelected.length === 0 ||
    (ownerView === 'both' && (selectedSlot.me.length === 0 || selectedSlot.her.length === 0));

  const pickerOwner: Owner = ownerView === 'her' ? 'her' : 'me';
  const pickerTemplates = templates
    .filter((t) => !t.deleted_at && (ownerView === 'both' ? true : t.owner === pickerOwner))
    .sort((a, b) => a.sort_order - b.sort_order);

  const isDragging = Boolean(drag?.active);
  const previewEntry = previewEntryId
    ? activeEntries.find((e) => e.id === previewEntryId) ?? null
    : null;

  return (
    <div className="flex flex-col flex-1 relative min-h-0 overflow-hidden">
      {/* Top Header: Month + Owner Switcher */}
      <header className="relative z-20 shrink-0 px-4 pt-2.5 pb-2.5 flex items-center justify-between gap-2">
        <span
          ref={monthMeasureRef}
          aria-hidden="true"
          style={{ fontSize: '26px' }}
          className="font-serif-display font-semibold whitespace-nowrap invisible absolute pointer-events-none"
        >
          {MONTH_NAMES[viewMonth]}
        </span>
        <div ref={monthSlotRef} className="flex items-end min-w-0 flex-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="w-[22px] h-[30px] shrink-0 flex items-center justify-center text-[#6E685F] hover:text-[#171615] cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="flex-1 min-w-0 flex justify-center overflow-visible">
            <div className="inline-flex flex-col items-center">
              <span className="self-start -ml-4 font-mono-num text-[11px] font-bold tracking-[0.16em] text-[#4E4A44] leading-none mb-0.5 select-none">
                {viewYear}
              </span>
              <h1
                style={{ fontSize: `${monthFontSize}px` }}
                className="font-serif-display font-semibold leading-[1.18] text-[#171615] whitespace-nowrap transition-[font-size] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                {MONTH_NAMES[viewMonth]}
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="w-[22px] h-[30px] shrink-0 flex items-center justify-center text-[#6E685F] hover:text-[#171615] cursor-pointer"
            aria-label="Next month"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative grid grid-cols-3 p-[3px] rounded-lg bg-[#EAE4D9]/90 backdrop-blur-[1px]">
            <span
              aria-hidden="true"
              className="absolute top-[3px] bottom-[3px] left-[3px] rounded-[6px] bg-[#FBF9F4] border border-[#D8D1C4] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
              style={{
                width: 'calc((100% - 6px) / 3)',
                transform: `translateX(${OWNER_ORDER[ownerView] * 100}%)`,
              }}
            />
            {OWNER_MODES.map((mode) => {
              const active = ownerView === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => selectOwnerView(mode)}
                  className={`relative z-10 px-2 py-1 rounded-[6px] text-[12px] font-semibold leading-4 cursor-pointer transition-colors duration-150 ${
                    active ? 'text-[#171615]' : 'text-[#6E685F]'
                  }`}
                >
                  {mode === 'me' ? 'Me' : mode === 'her' ? 'Her' : 'Both'}
                </button>
              );
            })}
          </div>
          {accountSlot}
        </div>
      </header>

      {/* Weekday Strip (Monday start) */}
      <div className="relative z-10 mx-4 grid grid-cols-7 gap-1 pb-2 border-b border-[#E3DDD2] text-center shrink-0">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span
            key={i}
            className="font-mono-num text-[11px] font-semibold tracking-[0.08em] text-[#6E685F]"
          >
            {d}
          </span>
        ))}
      </div>

      {/* Month Grid — Fixed 6-row slot so card never overlaps row 6 (e.g. May 2026) + horizontal swipe */}
      <div
        data-no-tab-swipe="true"
        className="relative z-10 flex-1 min-h-0 flex flex-col justify-start overflow-y-auto overflow-x-hidden overscroll-contain"
        style={{ touchAction: 'pan-y' }}
        onPointerDown={handleGridPointerDown}
        onPointerMove={handleGridPointerMove}
        onPointerUp={handleGridPointerUp}
        onPointerCancel={handleGridPointerCancel}
      >
        <div
          key={`${viewYear}-${viewMonth}`}
          style={{ transform: monthSwipeX ? `translateX(${monthSwipeX}px)` : undefined }}
          className={`px-4 pt-2 pb-1 grid grid-cols-7 grid-rows-6 gap-x-1 gap-y-1 flex-1 min-h-0 max-h-[388px] ${
            monthSwiping ? '' : 'transition-transform duration-150 ease-out'
          } ${
            monthDir === 'next'
              ? 'anim-month-next'
              : monthDir === 'prev'
                ? 'anim-month-prev'
                : ''
          }`}
        >
        {cells.map((cell) => {
          const slot = byDate.get(cell.iso);
          const isSelected = cell.iso === selectedDate;
          const isHovered = Boolean(drag?.active && drag.hoveredIso === cell.iso && cell.iso !== drag.entry.date_iso);

          let tileContent: React.ReactNode = null;
          if (slot) {
            const muted = !cell.inMonth;
            if (ownerView === 'me' && slot.me.length > 0) {
              tileContent = renderTile(slot.me[0], { extraCount: slot.me.length - 1, muted });
            } else if (ownerView === 'her' && slot.her.length > 0) {
              tileContent = renderTile(slot.her[0], { extraCount: slot.her.length - 1, muted });
            } else if (ownerView === 'both') {
              if (slot.me.length > 0 && slot.her.length > 0) {
                tileContent = (
                  <div className="flex items-center gap-[2px]">
                    {renderTile(slot.me[0], { splitSide: 'left', muted })}
                    {renderTile(slot.her[0], { splitSide: 'right', muted })}
                  </div>
                );
              } else if (slot.me.length > 0) {
                tileContent = renderTile(slot.me[0], { extraCount: slot.me.length - 1, muted });
              } else if (slot.her.length > 0) {
                tileContent = renderTile(slot.her[0], { extraCount: slot.her.length - 1, muted });
              }
            }
          }

          return (
            <div
              key={cell.iso}
              ref={(el) => {
                if (el) cellRefs.current.set(cell.iso, { el, inMonth: cell.inMonth });
                else cellRefs.current.delete(cell.iso);
              }}
              onClick={() => {
                if (suppressClickRef.current || dragRef.current?.active) return;
                onSelectDate(cell.iso);
              }}
              className="flex flex-col items-center justify-center gap-[4px] min-h-0 cursor-pointer select-none"
            >
              {/* Fixed 22×22px date container guarantees 0.0px vertical drift */}
              <div
                className="w-[22px] h-[22px] rounded-full flex items-center justify-center shrink-0 font-mono-num text-[11px] font-semibold leading-none transition-colors duration-150"
                style={{
                  backgroundColor: cell.isToday ? '#171615' : 'transparent',
                  color: cell.isToday
                    ? '#F5F1E9'
                    : cell.inMonth
                      ? '#171615'
                      : '#7A7368',
                  textShadow: cell.isToday
                    ? undefined
                    : '0 0 6px #F5F1E9, 0 0 3px #F5F1E9, 0 0 1px #F5F1E9',
                  border: !cell.isToday && isSelected ? '1.5px solid #171615' : '1.5px solid transparent',
                }}
              >
                {cell.num}
              </div>

              {/* Fixed 34×30px tile slot */}
              <div
                className="w-[34px] h-[30px] flex items-center justify-center shrink-0 rounded-[8px] transition-colors"
                style={{
                  backgroundColor: isHovered ? '#EAE4D9' : 'transparent',
                  outline: isHovered ? '1.5px solid #171615' : 'none',
                  outlineOffset: '-1.5px',
                }}
              >
                {tileContent ? (
                  <div
                    key={ownerView}
                    className={
                      ownerAnim === 'next'
                        ? 'anim-owner-next'
                        : ownerAnim === 'prev'
                          ? 'anim-owner-prev'
                          : ''
                    }
                  >
                    {tileContent}
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      </div>

      {/* Huang Gongwang — Remaining Mountain (soft static watermark, lowered so dissolve finishes halfway down floating card) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute left-0 right-0 bottom-[16px] z-0 overflow-hidden transition-opacity duration-200 ease-out"
        style={{
          height: 'clamp(205px, 31dvh, 268px)',
          opacity: isDragging ? 0 : 0.36,
        }}
      >
        <img
          src="/art/fuchun-header.jpg"
          alt=""
          className="w-full h-full object-cover object-top mix-blend-multiply fuchun-ink fuchun-mask block"
        />
      </div>

      {/* Floating Inset Day Card (fixed height, minimal copy, full picker on Add) */}
      <div
        className={`relative z-10 shrink-0 mx-4 mb-3 mt-1 h-[86px] rounded-[18px] bg-[#FBF9F4]/95 border border-[#DFD8CB] px-4 flex flex-col justify-center overflow-hidden transition-opacity duration-150 ${
          visibleSelected.length <= 1 ? 'cursor-pointer' : ''
        }`}
        style={{
          boxShadow: '0 4px 14px rgba(23, 22, 21, 0.05)',
          opacity: isDragging ? 0 : 1,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        onClick={() => {
          if (visibleSelected.length === 0) setPickerOpen(true);
          else if (visibleSelected.length === 1) setPreviewEntryId(visibleSelected[0].id);
        }}
      >
        <div key={`${selectedDate}-${ownerView}`} className="anim-card-swap">
          {visibleSelected.length === 0 ? (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-serif-display text-[20px] font-semibold leading-6 text-[#171615] truncate">
                  {formatWeekdayDate(selectedDate)}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPickerOpen(true);
                }}
                className="h-9 px-3.5 rounded-full bg-[#EAE4D9] text-[#171615] text-[13px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <PlusIcon size={14} />
                <span>Add</span>
              </button>
            </div>
          ) : visibleSelected.length === 1 ? (() => {
            const entry = visibleSelected[0];
            const isDone = entry.status === 'done';
            const isActive = entry.status === 'active';
            const exCount = getEntryExerciseCount(entry);
            const durLabel = isDone ? formatElapsedMinutes(getElapsedMinutes(entry.started_at, entry.finished_at)) : null;
            return (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`relative w-10 h-10 flex items-center justify-center shrink-0 ${
                      isDone ? 'mix-blend-multiply' : 'rounded-[10px]'
                    }`}
                    style={{
                      backgroundColor: isDone ? 'transparent' : entry.tint_hex,
                      color: isDone ? '#FBF9F4' : entry.color_hex,
                      border: isDone ? 'none' : `1.5px dashed ${entry.color_hex}`,
                      transform: isDone ? `rotate(${sealTiltDeg(entry.date_iso)}deg)` : undefined,
                    }}
                  >
                    {isDone && (
                      <ChineseSealBg color={entry.color_hex} paperColor="#FBF9F4" variant={sealVariant(entry.date_iso)} />
                    )}
                    <WorkoutIcon icon={entry.icon} size={18} className="relative z-10" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-serif-display text-[19px] font-semibold leading-5 text-[#171615] truncate">
                      {entry.title}
                    </div>
                    <div className="text-[12px] text-[#6E685F] mt-1 truncate">
                      {formatWeekdayDate(entry.date_iso)}
                      {exCount > 0 ? ` · ${exCount} exercises` : ''}
                      {durLabel ? ` · ${durLabel}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canAddMore && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPickerOpen(true);
                      }}
                      className="w-9 h-9 rounded-full bg-[#EAE4D9] text-[#171615] flex items-center justify-center cursor-pointer"
                      aria-label="Add workout"
                    >
                      <PlusIcon size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onStartEntry(entry);
                    }}
                    className={`h-9 px-4 rounded-full text-[13px] font-semibold cursor-pointer ${
                      isActive ? 'bg-[#C83E2B] text-[#FBF9F4]' : 'bg-[#171615] text-[#FBF9F4]'
                    }`}
                  >
                    {isDone ? 'Edit' : isActive ? 'Resume' : 'Start'}
                  </button>
                </div>
              </div>
            );
          })() : (
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 space-y-1.5 max-h-[70px] overflow-y-auto overscroll-contain">
                {visibleSelected.map((entry) => {
                  const isDone = entry.status === 'done';
                  const isActive = entry.status === 'active';
                  return (
                    <div key={entry.id} className="flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => setPreviewEntryId(entry.id)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div
                          className={`relative w-7 h-7 flex items-center justify-center shrink-0 ${
                            isDone ? 'mix-blend-multiply' : 'rounded-[7px]'
                          }`}
                          style={{
                            backgroundColor: isDone ? 'transparent' : entry.tint_hex,
                            color: isDone ? '#FBF9F4' : entry.color_hex,
                            border: isDone ? 'none' : `1.5px dashed ${entry.color_hex}`,
                            transform: isDone ? `rotate(${sealTiltDeg(entry.date_iso)}deg)` : undefined,
                          }}
                        >
                          {isDone && (
                            <ChineseSealBg color={entry.color_hex} paperColor="#FBF9F4" variant={sealVariant(entry.date_iso)} />
                          )}
                          <WorkoutIcon icon={entry.icon} size={13} className="relative z-10" />
                        </div>
                        <div className="font-serif-display text-[15.5px] font-semibold leading-5 text-[#171615] truncate">
                          {entry.title}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartEntry(entry)}
                        className={`h-7 px-3 rounded-full text-[11.5px] font-semibold shrink-0 cursor-pointer ${
                          isActive ? 'bg-[#C83E2B] text-[#FBF9F4]' : 'bg-[#171615] text-[#FBF9F4]'
                        }`}
                      >
                        {isDone ? 'Edit' : isActive ? 'Resume' : 'Start'}
                      </button>
                    </div>
                  );
                })}
              </div>
              {canAddMore && (
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="w-8 h-8 rounded-full bg-[#EAE4D9] text-[#171615] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Add workout"
                >
                  <PlusIcon size={15} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Smooth Bottom White-Fade Trash Zone (shown while dragging or completing a trash drop) */}
      <div
        className="trash-scrim fixed left-0 right-0 bottom-0 h-[176px] z-40 flex items-end justify-center pb-11 pointer-events-none transition-opacity duration-180"
        style={{ opacity: isDragging || dropAnim?.kind === 'trash' ? 1 : 0 }}
      >
        <div
          ref={trashRef}
          className={`w-14 h-14 rounded-full flex items-center justify-center border-[1.5px] transition-all duration-150 ${
            trashGulp
              ? 'trash-gulp bg-[#C83E2B] border-[#C83E2B] text-white'
              : drag?.overTrash
                ? 'trash-armed scale-115 bg-[#C83E2B] border-[#C83E2B] text-white'
                : 'bg-white border-[#D5CEC2] text-[#171615]'
          }`}
        >
          <TrashIcon size={22} />
        </div>
      </div>

      {/* Floating Drag Ghost (smoothly morphs when over trash) */}
      {drag?.active && (
        <div
          className={`drag-ghost flex items-center justify-center ${
            drag.entry.status === 'done' ? '' : 'rounded-[8px]'
          } ${drag.overTrash ? 'drag-ghost-trash' : ''}`}
          style={{
            left: drag.x,
            top: drag.y,
            width: 30,
            height: 30,
            backgroundColor: drag.entry.status === 'done' ? 'transparent' : drag.entry.tint_hex,
            color: drag.entry.status === 'done' ? '#F5F1E9' : drag.entry.color_hex,
            border: drag.entry.status === 'done'
              ? 'none'
              : `1.5px dashed ${drag.entry.color_hex}`,
          }}
        >
          {drag.entry.status === 'done' && (
            <ChineseSealBg color={drag.entry.color_hex} paperColor="#F5F1E9" variant={sealVariant(drag.entry.date_iso)} />
          )}
          <WorkoutIcon icon={drag.entry.icon} size={15} className="relative z-10" />
        </div>
      )}

      {/* Drop / Trash Release Flight Ghost */}
      {dropAnim && (
        <div
          className={`fixed z-60 pointer-events-none flex items-center justify-center ${
            dropAnim.entry.status === 'done' ? '' : 'rounded-[8px]'
          }`}
          style={{
            left: 0,
            top: 0,
            width: 30,
            height: 30,
            backgroundColor: dropAnim.entry.status === 'done' ? 'transparent' : dropAnim.entry.tint_hex,
            color: dropAnim.entry.status === 'done' ? '#F5F1E9' : dropAnim.entry.color_hex,
            border: dropAnim.entry.status === 'done'
              ? 'none'
              : `1.5px dashed ${dropAnim.entry.color_hex}`,
            opacity: dropAnim.kind === 'trash' && dropAnim.active ? 0 : 1,
            transform: dropAnim.active
              ? dropAnim.kind === 'trash'
                ? `translate(${dropAnim.toX}px, ${dropAnim.toY}px) translate(-50%, -50%) scale(0.15) rotate(24deg)`
                : `translate(${dropAnim.toX}px, ${dropAnim.toY}px) translate(-50%, -50%) scale(1) rotate(0deg)`
              : dropAnim.kind === 'trash'
                ? `translate(${dropAnim.fromX}px, ${dropAnim.fromY}px) translate(-50%, -50%) scale(0.8) rotate(10deg)`
                : `translate(${dropAnim.fromX}px, ${dropAnim.fromY}px) translate(-50%, -50%) scale(1.12) rotate(-2deg)`,
            transition: 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 190ms ease',
          }}
        >
          {dropAnim.entry.status === 'done' && (
            <ChineseSealBg color={dropAnim.entry.color_hex} paperColor="#F5F1E9" variant={sealVariant(dropAnim.entry.date_iso)} />
          )}
          <WorkoutIcon icon={dropAnim.entry.icon} size={15} className="relative z-10" />
        </div>
      )}

      {/* Undo Delete Pill */}
      {hasUndo && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-24 z-50 bg-[#171615] text-[#FBF9F4] rounded-full px-4 py-2 flex items-center gap-3 text-[12.5px] font-semibold">
          <span>Removed</span>
          <button
            type="button"
            onClick={onUndoDelete}
            className="text-[#F5A600] font-bold cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}

      {/* Content-Hugging Exercise Preview Sheet (tap routine card area, not Start/Edit) */}
      {previewEntry && (() => {
        const isDone = previewEntry.status === 'done';
        const isActive = previewEntry.status === 'active';
        const items = getEntryExercises(previewEntry);
        const durMins = getElapsedMinutes(previewEntry.started_at, previewEntry.finished_at);
        const durLabel = formatElapsedMinutes(durMins);
        const closePreview = () => {
          setEditingDuration(false);
          setPreviewEntryId(null);
        };
        return (
          <div
            className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end justify-center"
            onClick={closePreview}
          >
            <div
              className="anim-sheet-up w-full max-w-[460px] bg-[#FBF9F4] rounded-t-[20px] border-t border-[#E3DDD2] px-5 pt-2.5 pb-5 safe-bottom space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-9 h-[4px] rounded-full bg-[#D8D1C4] mx-auto" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`relative w-10 h-10 flex items-center justify-center shrink-0 ${
                      isDone ? 'mix-blend-multiply' : 'rounded-[10px]'
                    }`}
                    style={{
                      backgroundColor: isDone ? 'transparent' : previewEntry.tint_hex,
                      color: isDone ? '#FBF9F4' : previewEntry.color_hex,
                      border: isDone ? 'none' : `1.5px dashed ${previewEntry.color_hex}`,
                      transform: isDone ? `rotate(${sealTiltDeg(previewEntry.date_iso)}deg)` : undefined,
                    }}
                  >
                    {isDone && (
                      <ChineseSealBg color={previewEntry.color_hex} paperColor="#FBF9F4" variant={sealVariant(previewEntry.date_iso)} />
                    )}
                    <WorkoutIcon icon={previewEntry.icon} size={18} className="relative z-10" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-serif-display text-[20px] font-semibold leading-6 text-[#171615] truncate">
                      {previewEntry.title}
                    </h2>
                    <div className="flex items-center flex-wrap gap-1.5 text-[12px] text-[#6E685F] mt-0.5">
                      <span>
                        {formatWeekdayDate(previewEntry.date_iso)}
                        {items.length > 0 ? ` · ${items.length} exercises` : ''}
                      </span>
                      {isDone && !editingDuration && (
                        <button
                          type="button"
                          onClick={() => {
                            setDurationDraft(durMins != null ? String(durMins) : '');
                            setEditingDuration(true);
                          }}
                          className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EAE4D9] text-[#171615] cursor-pointer"
                        >
                          {durLabel ?? '+ time'}
                        </button>
                      )}
                      {isDone && editingDuration && (
                        <form
                          className="inline-flex items-center gap-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const val = parseInt(durationDraft, 10);
                            if (!Number.isNaN(val) && val > 0) {
                              onUpdateDuration(previewEntry, val);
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
                            className="w-12 h-6 px-1.5 rounded-md bg-white border border-[#D8D1C4] font-mono-num text-[11.5px] text-[#171615] text-center outline-none focus:border-[#171615]"
                          />
                          <span className="text-[11px] text-[#8C857B]">m</span>
                          <button
                            type="submit"
                            className="h-6 px-2 rounded-full bg-[#171615] text-[#FBF9F4] text-[11px] font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closePreview}
                  className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Close"
                >
                  <CloseIcon size={15} />
                </button>
              </div>

              {items.length > 0 ? (
                <div className="bg-[#F5F1E9]/80 rounded-xl px-3.5 max-h-[52dvh] overflow-y-auto overscroll-contain divide-y divide-[#E3DDD2]">
                  {items.map((item, idx) => (
                    <div
                      key={`${previewEntry.id}-preview-${idx}`}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex items-baseline gap-2">
                        <span className="font-mono-num text-[11px] text-[#8C857B] shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="text-[13.5px] font-medium text-[#171615] truncate">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-mono-num text-[12px] text-[#6E685F] shrink-0">
                        {item.meta}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-[#F5F1E9]/80 rounded-xl px-4 py-5 text-center text-[13px] text-[#6E685F]">
                  No exercises added yet.
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const target = previewEntry;
                  setPreviewEntryId(null);
                  onStartEntry(target);
                }}
                className={`w-full h-11 rounded-full text-[13.5px] font-semibold cursor-pointer ${
                  isActive ? 'bg-[#C83E2B] text-[#FBF9F4]' : 'bg-[#171615] text-[#FBF9F4]'
                }`}
              >
                {isDone ? 'Edit Workout' : isActive ? 'Resume Workout' : 'Start Workout'}
              </button>
            </div>
          </div>
        );
      })()}

      {/* Add Workout Picker Sheet (full routine list + ad-hoc custom workout creator) */}
      {pickerOpen && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end justify-center"
          onClick={() => {
            setPickerOpen(false);
            setCustomMode(false);
          }}
        >
          <div
            className="anim-sheet-up w-full max-w-[460px] bg-[#FBF9F4] rounded-t-[20px] border-t border-[#E3DDD2] px-5 pt-2.5 pb-5 safe-bottom space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-9 h-[4px] rounded-full bg-[#D8D1C4] mx-auto" />

            {!customMode ? (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="font-serif-display text-[20px] font-semibold text-[#171615]">
                    {formatWeekdayDate(selectedDate)}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      setCustomMode(false);
                    }}
                    className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
                  >
                    <CloseIcon size={15} />
                  </button>
                </div>
                <div className="space-y-2 max-h-[60dvh] overflow-y-auto overscroll-contain">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomName('');
                      setCustomOwner(pickerOwner);
                      setCustomSwatch(pickerOwner === 'her' ? SEAL_SWATCHES[4] : SEAL_SWATCHES[0]);
                      setCustomIcon(pickerOwner === 'her' ? 'star' : 'bolt');
                      setCustomMode(true);
                    }}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border-[1.5px] border-dashed border-[#C7C0B4] bg-[#F5F1E9]/60 hover:bg-[#EAE4D9]/70 text-left cursor-pointer transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-[9px] bg-[#EAE4D9] text-[#171615] flex items-center justify-center shrink-0">
                        <PlusIcon size={17} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-[15px] font-semibold text-[#171615] truncate">
                          Custom Workout
                        </div>
                        <div className="text-[12px] text-[#6E685F] truncate">
                          Empty ad-hoc session
                        </div>
                      </div>
                    </div>
                  </button>

                  {pickerTemplates.map((tpl) => {
                    const count = getTemplateExerciseCount(tpl.id);
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          onScheduleTemplate(selectedDate, tpl);
                          setPickerOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F5F1E9] hover:bg-[#EAE4D9] text-left cursor-pointer transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0"
                            style={{ backgroundColor: tpl.color_hex, color: '#FBF9F4' }}
                          >
                            <WorkoutIcon icon={tpl.icon} size={18} />
                          </div>
                          <div className="min-w-0">
                            <div className="font-display text-[15px] font-semibold text-[#171615] truncate">
                              {tpl.name}
                            </div>
                            <div className="text-[12px] text-[#6E685F] truncate">
                              {count} exercises{ownerView === 'both' && tpl.owner === 'her' ? ' · Her' : ''}
                            </div>
                          </div>
                        </div>
                        <span className="text-[#6E685F] shrink-0">
                          <PlusIcon size={15} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = customName.trim();
                  if (!title) return;
                  onScheduleCustomEntry({
                    dateIso: selectedDate,
                    owner: customOwner,
                    title,
                    icon: customIcon,
                    color_hex: customSwatch.color,
                    tint_hex: customSwatch.tint,
                    startNow: true,
                  });
                  setCustomMode(false);
                  setPickerOpen(false);
                }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setCustomMode(false)}
                      className="w-7 h-7 flex items-center justify-center text-[#6E685F] hover:text-[#171615] cursor-pointer"
                      aria-label="Back"
                    >
                      <ChevronLeft size={17} />
                    </button>
                    <h2 className="font-serif-display text-[19px] font-semibold text-[#171615] truncate">
                      Custom Workout
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      setCustomMode(false);
                    }}
                    className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
                  >
                    <CloseIcon size={15} />
                  </button>
                </div>

                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Workout name"
                  required
                  className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#E3DDD2] text-[15px] text-[#171615] outline-none focus:border-[#171615]"
                />

                {ownerView === 'both' && (
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EAE4D9]">
                    {(['me', 'her'] as Owner[]).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setCustomOwner(o)}
                        className={`h-8 rounded-lg text-[12.5px] font-semibold cursor-pointer transition ${
                          customOwner === o ? 'bg-[#FBF9F4] text-[#171615] border border-[#D8D1C4]' : 'text-[#6E685F]'
                        }`}
                      >
                        {o === 'me' ? 'Me' : 'Her'}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between px-1">
                  {SEAL_SWATCHES.map((sw) => {
                    const selected = customSwatch.color === sw.color;
                    return (
                      <button
                        key={sw.color}
                        type="button"
                        onClick={() => setCustomSwatch(sw)}
                        className="w-7 h-7 rounded-full cursor-pointer transition-transform"
                        style={{
                          backgroundColor: sw.color,
                          transform: selected ? 'scale(1.18)' : 'scale(1)',
                          boxShadow: selected ? '0 0 0 2px #FBF9F4, 0 0 0 3.5px #171615' : 'none',
                        }}
                        aria-label="Pick color"
                      />
                    );
                  })}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {ICON_CHOICES.map((ic) => {
                    const selected = customIcon === ic;
                    return (
                      <button
                        key={ic}
                        type="button"
                        onClick={() => setCustomIcon(ic)}
                        className="h-10 rounded-xl flex items-center justify-center cursor-pointer transition"
                        style={
                          selected
                            ? { backgroundColor: customSwatch.color, color: '#FBF9F4' }
                            : { backgroundColor: '#F5F1E9', color: '#6E685F' }
                        }
                        aria-label={`Pick ${ic} icon`}
                      >
                        <WorkoutIcon icon={ic} size={18} />
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!customName.trim()}
                    onClick={() => {
                      const title = customName.trim();
                      if (!title) return;
                      onScheduleCustomEntry({
                        dateIso: selectedDate,
                        owner: customOwner,
                        title,
                        icon: customIcon,
                        color_hex: customSwatch.color,
                        tint_hex: customSwatch.tint,
                        startNow: false,
                      });
                      setCustomMode(false);
                      setPickerOpen(false);
                    }}
                    className="flex-1 h-11 rounded-full bg-[#EAE4D9] text-[#171615] text-[13.5px] font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Schedule
                  </button>
                  <button
                    type="submit"
                    disabled={!customName.trim()}
                    className="flex-1 h-11 rounded-full bg-[#171615] text-[#FBF9F4] text-[13.5px] font-semibold cursor-pointer disabled:opacity-45"
                  >
                    Start Now
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
