import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  CalendarEntry,
  Owner,
  OwnerView,
  TemplateExercise,
  WorkoutTemplate,
  Exercise,
} from '../types';
import { toDateIso, parseDateIso } from '../data/seedData';
import { CalendarTabIcon, ChevronLeft, ChevronRight, CloseIcon, PlusIcon, TrashIcon, WorkoutIcon } from '../data/icons';

interface CalendarViewProps {
  entries: CalendarEntry[];
  templates: WorkoutTemplate[];
  templateExercises: TemplateExercise[];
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
const COLLAPSED_SHEET_H = 118;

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

function formatShortDate(iso: string): string {
  const dt = parseDateIso(iso);
  return `${MONTH_NAMES[dt.getMonth()].slice(0, 3)} ${dt.getDate()}`;
}

export function CalendarView({
  entries,
  templates,
  templateExercises,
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
  accountSlot,
}: CalendarViewProps) {
  const [todayIso, setTodayIso] = useState(() => toDateIso(new Date()));
  const initialDate = useMemo(() => parseDateIso(selectedDate), []);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [monthDir, setMonthDir] = useState<'next' | 'prev' | null>(null);
  const [ownerAnim, setOwnerAnim] = useState<'next' | 'prev' | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Horizontal month swipe state
  const [monthSwipeX, setMonthSwipeX] = useState(0);
  const [monthSwiping, setMonthSwiping] = useState(false);
  const monthSwipeRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    locked: 'h' | 'v' | null;
  } | null>(null);

  // Single fixed-height expandable bottom workout sheet
  const calendarRootRef = useRef<HTMLDivElement | null>(null);
  const sheetScrollRef = useRef<HTMLDivElement | null>(null);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [sheetDragH, setSheetDragH] = useState<number | null>(null);
  const sheetSuppressTapRef = useRef(false);
  const sheetGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseH: number;
    maxH: number;
    locked: 'v' | 'h' | null;
    fromHandle: boolean;
  } | null>(null);

  const getExpandedSheetH = () =>
    Math.max(300, Math.min(540, (calendarRootRef.current?.clientHeight ?? 620) - 72));

  // Dynamic month title sizing so every month fills the available header width
  const monthSlotRef = useRef<HTMLDivElement | null>(null);
  const monthMeasureRef = useRef<HTMLSpanElement | null>(null);
  const [monthFontSize, setMonthFontSize] = useState(28);

  useLayoutEffect(() => {
    const slot = monthSlotRef.current;
    const probe = monthMeasureRef.current;
    if (!slot || !probe) return;
    const recompute = () => {
      const naturalW = probe.getBoundingClientRect().width;
      const availW = Math.max(80, slot.clientWidth - 48); // subtract < (22px) + > (22px) + 4px margin
      if (naturalW <= 0) return;
      const next = Math.max(18, Math.min(32, Math.floor((availW / naturalW) * 32 * 10) / 10));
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

  const getWorkoutExercises = (entry: CalendarEntry) => {
    if (!entry.template_id) return [];
    return templateExercises
      .filter((te) => te.template_id === entry.template_id && !te.deleted_at)
      .sort((a, b) => a.order_index - b.order_index)
      .map((te) => ({
        name: exerciseById.get(te.exercise_id)?.name ?? '',
        sets: te.default_sets,
        reps: te.target_reps,
        notes: te.notes,
      }))
      .filter((x) => Boolean(x.name));
  };

  const getPreviewText = (entry: CalendarEntry): string => {
    return getWorkoutExercises(entry)
      .slice(0, 3)
      .map((x) => x.name.replace(/\s*\(.*?\)\s*/g, '').trim())
      .join(' · ');
  };

  const shiftMonth = (delta: number) => {
    setMonthDir(delta > 0 ? 'next' : 'prev');
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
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

  const handleSheetPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement;
    const fromHandle = Boolean(target.closest('[data-sheet-handle]'));
    if (!fromHandle && target.closest('button')) return;
    if (sheetExpanded && !fromHandle && (sheetScrollRef.current?.scrollTop ?? 0) > 2) return;
    const maxH = getExpandedSheetH();
    sheetGestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseH: sheetExpanded ? maxH : COLLAPSED_SHEET_H,
      maxH,
      locked: null,
      fromHandle,
    };
  };

  const handleSheetPointerMove = (e: React.PointerEvent) => {
    const g = sheetGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.locked === null && Math.hypot(dx, dy) > 8) {
      g.locked = Math.abs(dy) >= Math.abs(dx) ? 'v' : 'h';
      if (g.locked === 'v') {
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          // ignore capture failures on synthetic events
        }
      }
    }
    if (g.locked !== 'v') return;
    if (!sheetExpanded && dy < 0) {
      setSheetDragH(Math.max(COLLAPSED_SHEET_H, Math.min(g.maxH, g.baseH - dy)));
    } else if (sheetExpanded && (g.fromHandle || (sheetScrollRef.current?.scrollTop ?? 0) <= 0) && dy > 0) {
      setSheetDragH(Math.max(COLLAPSED_SHEET_H, Math.min(g.maxH, g.baseH - dy)));
    }
  };

  const finishSheetGesture = () => {
    const g = sheetGestureRef.current;
    if (!g) return;
    sheetGestureRef.current = null;
    if (sheetDragH !== null) {
      if (!sheetExpanded && sheetDragH - COLLAPSED_SHEET_H >= 34) {
        setSheetExpanded(true);
      } else if (sheetExpanded && g.maxH - sheetDragH >= 38) {
        setSheetExpanded(false);
      }
      sheetSuppressTapRef.current = true;
      window.setTimeout(() => {
        sheetSuppressTapRef.current = false;
      }, 180);
    }
    setSheetDragH(null);
  };

  const startDrag = (e: React.PointerEvent, entry: CalendarEntry) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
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
      cellRefs.current.forEach(({ el, inMonth }, iso) => {
        if (!inMonth) return; // Never drop onto invisible out-of-month cells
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
      onDeleteEntry(cur.entry.id);
    } else if (cur.hoveredIso && cur.hoveredIso !== cur.entry.date_iso) {
      onMoveEntry(cur.entry.id, cur.hoveredIso);
      onSelectDate(cur.hoveredIso);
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
    opts?: { splitSide?: 'left' | 'right'; extraCount?: number },
  ) => {
    const isDone = entry.status === 'done';
    const isDraggingThis = drag?.active && drag.entry.id === entry.id;
    const width = opts?.splitSide ? 18 : 34;
    const radius = opts?.splitSide === 'left'
      ? '9px 3px 3px 9px'
      : opts?.splitSide === 'right'
        ? '3px 9px 9px 3px'
        : '9px';
    const iconSize = opts?.splitSide ? 12 : 17;

    return (
      <div
        onPointerDown={(e) => startDrag(e, entry)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        style={{
          width,
          height: 34,
          borderRadius: radius,
          backgroundColor: isDone ? entry.color_hex : entry.tint_hex,
          color: isDone ? '#FBF9F4' : entry.color_hex,
          border: isDone ? '1.5px solid transparent' : `1.5px dashed ${entry.color_hex}`,
          opacity: isDraggingThis ? 0.25 : 1,
          touchAction: 'none',
        }}
        className="relative flex items-center justify-center cursor-grab active:cursor-grabbing select-none shrink-0"
      >
        <WorkoutIcon icon={entry.icon} size={iconSize} />
        {opts?.extraCount && opts.extraCount > 0 ? (
          <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#171615] ring-1 ring-[#F5F1E9]" />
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

  useEffect(() => {
    if (isDragging) setSheetExpanded(false);
  }, [isDragging]);

  const sheetTargetH = sheetDragH ?? (sheetExpanded ? getExpandedSheetH() : COLLAPSED_SHEET_H);

  return (
    <div ref={calendarRootRef} className="flex flex-col flex-1 relative min-h-0 overflow-hidden">
      {/* Huang Gongwang — Dwelling in the Fuchun Mountains (historical handscroll header) */}
      <div className="relative shrink-0">
        <img
          src="/art/fuchun-header.jpg"
          alt=""
          aria-hidden="true"
          className="w-full h-auto max-h-[16dvh] object-cover object-center opacity-[0.86] mix-blend-multiply fuchun-ink fuchun-mask pointer-events-none select-none block"
        />
        <span className="absolute left-4 bottom-0.5 z-10 font-mono-num text-[11px] font-semibold tracking-[0.14em] text-[#6E685F] select-none pointer-events-none">
          {viewYear}
        </span>
      </div>

      {/* Top Header: Month + Owner Switcher */}
      <header className="relative z-10 shrink-0 px-4 pt-0.5 pb-1.5 flex items-center justify-between gap-2">
        <span
          ref={monthMeasureRef}
          aria-hidden="true"
          style={{ fontSize: '32px' }}
          className="font-serif-display font-semibold whitespace-nowrap invisible absolute pointer-events-none"
        >
          {MONTH_NAMES[viewMonth]}
        </span>
        <div ref={monthSlotRef} className="flex items-center gap-0 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="w-[22px] h-8 shrink-0 flex items-center justify-center text-[#6E685F] hover:text-[#171615] cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft size={16} />
          </button>
          <h1
            style={{ fontSize: `${monthFontSize}px` }}
            className="font-serif-display font-semibold leading-none text-[#171615] whitespace-nowrap transition-[font-size] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            {MONTH_NAMES[viewMonth]}
          </h1>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="w-[22px] h-8 shrink-0 flex items-center justify-center text-[#6E685F] hover:text-[#171615] cursor-pointer"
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
      <div className="mx-4 grid grid-cols-7 gap-1 pb-2 border-b border-[#E3DDD2] text-center shrink-0">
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
        className="flex-1 min-h-0 flex flex-col justify-start overflow-hidden"
        style={{ touchAction: 'pan-y' }}
        onPointerDown={handleGridPointerDown}
        onPointerMove={handleGridPointerMove}
        onPointerUp={handleGridPointerUp}
        onPointerCancel={handleGridPointerCancel}
      >
        <div
          key={`${viewYear}-${viewMonth}`}
          style={{ transform: monthSwipeX ? `translateX(${monthSwipeX}px)` : undefined }}
          className={`px-4 pt-2.5 grid grid-cols-7 grid-rows-6 gap-x-1 gap-y-0.5 flex-1 min-h-0 max-h-[396px] ${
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
          if (cell.inMonth && slot) {
            if (ownerView === 'me' && slot.me.length > 0) {
              tileContent = renderTile(slot.me[0], { extraCount: slot.me.length - 1 });
            } else if (ownerView === 'her' && slot.her.length > 0) {
              tileContent = renderTile(slot.her[0], { extraCount: slot.her.length - 1 });
            } else if (ownerView === 'both') {
              if (slot.me.length > 0 && slot.her.length > 0) {
                tileContent = (
                  <div className="flex items-center gap-[2px]">
                    {renderTile(slot.me[0], { splitSide: 'left' })}
                    {renderTile(slot.her[0], { splitSide: 'right' })}
                  </div>
                );
              } else if (slot.me.length > 0) {
                tileContent = renderTile(slot.me[0], { extraCount: slot.me.length - 1 });
              } else if (slot.her.length > 0) {
                tileContent = renderTile(slot.her[0], { extraCount: slot.her.length - 1 });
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
                if (!cell.inMonth || suppressClickRef.current || dragRef.current?.active) return;
                onSelectDate(cell.iso);
              }}
              className="flex flex-col items-center justify-center gap-[5px] min-h-0 cursor-pointer select-none"
            >
              {/* Fixed 24×24px date container guarantees 0.0px vertical drift */}
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 font-mono-num text-[11.5px] font-semibold leading-none transition-colors duration-150"
                style={{
                  backgroundColor: cell.isToday ? '#171615' : 'transparent',
                  color: cell.isToday
                    ? '#F5F1E9'
                    : cell.inMonth
                      ? '#171615'
                      : '#BEB7AC',
                  border: !cell.isToday && isSelected ? '1.5px solid #171615' : '1.5px solid transparent',
                }}
              >
                {cell.num}
              </div>

              {/* Fixed 38×34px tile slot */}
              <div
                className="w-[38px] h-[34px] flex items-center justify-center shrink-0 rounded-[9px] transition-colors"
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

      {/* Fixed spacer reserving room for the collapsed 118px card strictly below row 6 */}
      <div className="h-[124px] shrink-0" />

      {/* Backdrop when workout card sheet is expanded */}
      {sheetExpanded && !isDragging && (
        <div
          className="anim-backdrop absolute inset-0 z-20 bg-[#171615]/18"
          onClick={() => setSheetExpanded(false)}
        />
      )}

      {/* Single Fixed-Height Expandable Workout Card (grounded flush to footer) */}
      <div
        onPointerDown={handleSheetPointerDown}
        onPointerMove={handleSheetPointerMove}
        onPointerUp={finishSheetGesture}
        onPointerCancel={finishSheetGesture}
        style={{
          height: sheetTargetH,
          opacity: isDragging ? 0 : 1,
          pointerEvents: isDragging ? 'none' : 'auto',
        }}
        className={`absolute left-0 right-0 bottom-0 z-30 flex flex-col bg-[#FBF9F4] border-t border-[#E3DDD2] rounded-t-[20px] shadow-[0_-4px_20px_rgba(23,22,21,0.06)] overflow-hidden ${
          sheetDragH === null
            ? 'transition-[height,opacity] duration-240 ease-[cubic-bezier(0.22,1,0.36,1)]'
            : ''
        }`}
      >
        {/* Drag Handle */}
        <button
          type="button"
          data-sheet-handle="true"
          onClick={() => {
            if (sheetSuppressTapRef.current) return;
            setSheetExpanded((prev) => !prev);
          }}
          aria-label={sheetExpanded ? 'Collapse workout details' : 'Expand workout details'}
          className="w-full pt-2 pb-1 flex items-center justify-center shrink-0 cursor-pointer touch-none"
        >
          <span className="w-9 h-[4px] rounded-full bg-[#D8D1C4]" />
        </button>

        {/* Scrollable Sheet Body */}
        <div
          ref={sheetScrollRef}
          style={{ touchAction: sheetExpanded ? 'pan-y' : 'none' }}
          className={`flex-1 min-h-0 px-4 pb-2.5 ${
            sheetExpanded ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden'
          }`}
        >
          <div key={`${selectedDate}-${ownerView}`} className="anim-card-swap divide-y divide-[#E3DDD2]">
            {visibleSelected.map((entry) => {
              const isDone = entry.status === 'done';
              const workoutItems = sheetExpanded ? getWorkoutExercises(entry) : [];
              const preview = !sheetExpanded ? getPreviewText(entry) : '';
              return (
                <div key={entry.id} className="py-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isDone ? entry.color_hex : entry.tint_hex,
                          color: isDone ? '#FBF9F4' : entry.color_hex,
                          border: isDone ? '1.5px solid transparent' : `1.5px dashed ${entry.color_hex}`,
                        }}
                      >
                        <WorkoutIcon icon={entry.icon} size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-[17px] font-semibold leading-5 text-[#171615] truncate">
                          {entry.title}
                        </div>
                        <div className="text-[12px] text-[#6E685F] mt-0.5">
                          {formatShortDate(entry.date_iso)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartEntry(entry)}
                      className="h-9 px-4 rounded-full bg-[#171615] text-[#FBF9F4] text-[13px] font-semibold shrink-0 cursor-pointer"
                    >
                      {isDone ? 'Edit' : 'Start'}
                    </button>
                  </div>

                  {!sheetExpanded && preview && (
                    <div className="mt-2 pt-1.5 border-t border-[#E3DDD2] text-[12px] text-[#6E685F] truncate">
                      {preview}
                    </div>
                  )}

                  {sheetExpanded && workoutItems.length > 0 && (
                    <div className="mt-2.5 pt-1 border-t border-[#E3DDD2] divide-y divide-[#E3DDD2]/70">
                      {workoutItems.map((item, idx) => (
                        <div
                          key={`${entry.id}-ex-${idx}`}
                          className="py-2 flex items-center justify-between gap-3"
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
                            {item.sets}×{item.reps}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {canAddMore && (
              <div
                className={`flex items-center justify-between ${
                  visibleSelected.length === 0 && !sheetExpanded ? 'min-h-[82px]' : 'py-2.5'
                }`}
              >
                <span className="font-display text-[15px] font-semibold text-[#171615]">
                  {formatShortDate(selectedDate)}
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="w-9 h-9 rounded-full bg-[#EAE4D9] text-[#171615] flex items-center justify-center cursor-pointer"
                  aria-label="Add workout"
                >
                  <PlusIcon size={17} />
                </button>
              </div>
            )}

            {sheetExpanded && visibleSelected.length === 0 && (
              <div className="min-h-[240px] flex flex-col items-center justify-center text-center px-6 py-8 gap-2.5">
                <div className="w-12 h-12 rounded-2xl bg-[#F5F1E9] border border-[#E3DDD2] flex items-center justify-center text-[#8C857B]">
                  <CalendarTabIcon size={22} />
                </div>
                <div className="font-display text-[15.5px] font-semibold text-[#171615]">
                  No workouts scheduled
                </div>
                <div className="text-[13px] text-[#6E685F]">
                  Nothing planned for {formatShortDate(selectedDate)}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Smooth Bottom White-Fade Trash Zone (shown only while dragging) */}
      <div
        className="trash-scrim fixed left-0 right-0 bottom-0 h-[176px] z-40 flex items-end justify-center pb-11 pointer-events-none transition-opacity duration-150"
        style={{ opacity: isDragging ? 1 : 0 }}
      >
        <div
          ref={trashRef}
          className={`w-14 h-14 rounded-full flex items-center justify-center border-[1.5px] transition-all duration-150 ${
            drag?.overTrash
              ? 'trash-armed scale-115 bg-[#C83E2B] border-[#C83E2B] text-white'
              : 'bg-white border-[#D5CEC2] text-[#171615]'
          }`}
        >
          <TrashIcon size={22} />
        </div>
      </div>

      {/* Floating Drag Ghost */}
      {drag?.active && (
        <div
          className="drag-ghost flex items-center justify-center rounded-[9px]"
          style={{
            left: drag.x,
            top: drag.y,
            width: 34,
            height: 34,
            backgroundColor: drag.entry.status === 'done' ? drag.entry.color_hex : drag.entry.tint_hex,
            color: drag.entry.status === 'done' ? '#FBF9F4' : drag.entry.color_hex,
            border: drag.entry.status === 'done'
              ? '1.5px solid transparent'
              : `1.5px dashed ${drag.entry.color_hex}`,
          }}
        >
          <WorkoutIcon icon={drag.entry.icon} size={17} />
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

      {/* Add Workout Picker Sheet (when tapping + on a day) */}
      {pickerOpen && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end justify-center"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="anim-sheet-up w-full max-w-[460px] bg-[#FBF9F4] rounded-t-2xl border-t border-[#E3DDD2] p-5 safe-bottom space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold text-[#171615]">
                {formatShortDate(selectedDate)}
              </h2>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="w-8 h-8 rounded-full bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
              >
                <CloseIcon size={15} />
              </button>
            </div>
            <div className="space-y-2 max-h-[55dvh] overflow-y-auto">
              {pickerTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onScheduleTemplate(selectedDate, tpl);
                    setPickerOpen(false);
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl bg-[#F5F1E9] hover:bg-[#EAE4D9] text-left cursor-pointer transition"
                >
                  <div
                    className="w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0"
                    style={{ backgroundColor: tpl.color_hex, color: '#FBF9F4' }}
                  >
                    <WorkoutIcon icon={tpl.icon} size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-[15px] font-semibold text-[#171615]">
                      {tpl.name}
                    </div>
                    {tpl.description && (
                      <div className="text-[12px] text-[#6E685F] truncate">{tpl.description}</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
