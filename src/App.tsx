import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuthState,
  CalendarEntry,
  EntryExercise,
  Exercise,
  Owner,
  OwnerView,
  SyncStatus,
  TemplateExercise,
  WorkoutIconKey,
  WorkoutSet,
  WorkoutSnapshot,
  WorkoutTemplate,
} from './types';
import { addDaysIso, buildDemoSnapshot, isoWeekdayMon0, toDateIso } from './data/seedData';
import {
  clearAllLocalData,
  getMeta,
  loadLocalSnapshot,
  localDb,
  markDirty,
  markManyDirty,
  setMeta,
} from './db/localDb';
import { checkAuth, getAdminSignInUrl, logout } from './services/api';
import { performInitialBootstrap, pushAndPullSync } from './services/syncEngine';
import { CalendarTabIcon, RecordsTabIcon, RoutinesTabIcon } from './data/icons';
import { DemoBanner } from './components/DemoBanner';
import { CalendarView } from './components/CalendarView';
import { LiveLoggerView } from './components/LiveLoggerView';
import { RoutinesView } from './components/RoutinesView';
import { RecordsView } from './components/RecordsView';

function uid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [auth, setAuth] = useState<AuthState>({ authenticated: false, username: null, totp_enabled: false, active_sessions: 0 });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('demo');
  const [snapshot, setSnapshot] = useState<WorkoutSnapshot>(() => buildDemoSnapshot());

  const [tab, setTab] = useState<'calendar' | 'routines' | 'records'>('calendar');
  const [tabDir, setTabDir] = useState<'next' | 'prev' | null>(null);
  const TAB_ORDER: Array<'calendar' | 'routines' | 'records'> = ['calendar', 'routines', 'records'];
  const switchTab = (next: 'calendar' | 'routines' | 'records') => {
    if (next === tab) return;
    setTabDir(TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(tab) ? 'next' : 'prev');
    setTab(next);
  };
  const tabSwipeRef = useRef<{ pointerId: number; startX: number; startY: number } | null>(null);
  const handleTabSwipeStart = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as HTMLElement;
    if (
      target.closest('[data-no-tab-swipe]') ||
      target.closest('input, select, textarea') ||
      target.closest('.fixed.inset-0')
    ) {
      return;
    }
    tabSwipeRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY };
  };
  const handleTabSwipeEnd = (e: React.PointerEvent) => {
    const start = tabSwipeRef.current;
    tabSwipeRef.current = null;
    if (!start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.startX;
    const dy = e.clientY - start.startY;
    if (Math.abs(dx) < 54 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    const idx = TAB_ORDER.indexOf(tab);
    if (dx < 0 && idx < TAB_ORDER.length - 1) {
      switchTab(TAB_ORDER[idx + 1]);
    } else if (dx > 0 && idx > 0) {
      switchTab(TAB_ORDER[idx - 1]);
    }
  };
  const handleTabSwipeCancel = () => {
    tabSwipeRef.current = null;
  };
  const [ownerView, setOwnerView] = useState<OwnerView>('me');
  const [selectedDate, setSelectedDate] = useState(() => toDateIso(new Date()));
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [undoEntry, setUndoEntry] = useState<CalendarEntry | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);

  const undoTimer = useRef<number | null>(null);
  const syncTimer = useRef<number | null>(null);
  const isAuthed = auth.authenticated;

  const scheduleSync = useCallback(() => {
    if (!isAuthed) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(async () => {
      setSyncStatus('syncing');
      try {
        const merged = await pushAndPullSync();
        setSnapshot(merged);
        setSyncStatus('synced');
      } catch {
        setSyncStatus('offline');
      }
    }, 650);
  }, [isAuthed]);

  // True offline-first boot:
  // 1. If a signed-in user already exists in IndexedDB, immediately load REAL local data
  //    so opening the iPhone PWA at the gym with zero reception NEVER dumps into Demo mode.
  // 2. Verify /v1/auth/me in the background with a 3.5s timeout:
  //    - 'authenticated'  -> sync cleanly
  //    - 'unreachable'    -> stay signed in offline (if cached) or show Demo (if never signed in)
  //    - 'unauthenticated' -> wipe local cache and show Demo
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cachedUser = await getMeta<string>('auth_username', '');
      const lastSync = await getMeta<number>('last_sync_ms', 0);
      const hasOfflineSession = Boolean(cachedUser && lastSync > 0);

      if (hasOfflineSession && !cancelled) {
        const localData = await loadLocalSnapshot();
        if (!cancelled) {
          setAuth({ authenticated: true, username: cachedUser, totp_enabled: true, active_sessions: 1 });
          setSnapshot(localData);
          setSyncStatus('syncing');
          setReady(true);
        }
      }

      const result = await checkAuth(3500);
      if (cancelled) return;

      if (result.status === 'authenticated') {
        try {
          if (!hasOfflineSession) {
            const initial = await performInitialBootstrap();
            if (cancelled) return;
            await setMeta('auth_username', result.auth.username ?? 'admin');
            setSnapshot(initial);
            setAuth(result.auth);
            setBootError(null);
          } else {
            await setMeta('auth_username', result.auth.username ?? cachedUser);
            setAuth(result.auth);
            setBootError(null);
          }
          const synced = await pushAndPullSync();
          if (!cancelled) {
            setSnapshot(synced);
            setSyncStatus('synced');
          }
        } catch (err) {
          if (!cancelled) {
            if (hasOfflineSession) {
              setSyncStatus('offline');
            } else {
              // Surface bootstrap failure clearly instead of pretending the user is signed out
              setAuth(result.auth);
              setBootError(err instanceof Error ? err.message : 'Failed to load workout data.');
              setSyncStatus('offline');
            }
          }
        }
      } else if (result.status === 'unreachable') {
        if (hasOfflineSession) {
          setSyncStatus('offline');
        } else {
          setSnapshot(buildDemoSnapshot());
          setSyncStatus('demo');
        }
      } else {
        // Explicit 401 or authenticated: false -> wipe any stale local cache and enter Demo
        if (hasOfflineSession) {
          await clearAllLocalData();
        }
        setAuth({ authenticated: false, username: null, totp_enabled: false, active_sessions: 0 });
        setSnapshot(buildDemoSnapshot());
        setSyncStatus('demo');
        setActiveEntryId(null);
      }

      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Re-sync automatically when coming back online
  useEffect(() => {
    if (!isAuthed) return;
    const onOnline = () => scheduleSync();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [isAuthed, scheduleSync]);

  // ── Persistence helpers (IndexedDB + dirty queue when authed, memory-only when demo) ──
  const putCalendarEntry = async (entry: CalendarEntry) => {
    setSnapshot((prev) => ({
      ...prev,
      calendar_entries: [...prev.calendar_entries.filter((e) => e.id !== entry.id), entry],
    }));
    if (isAuthed) {
      await localDb.calendar_entries.put(entry);
      await markDirty('calendar_entries', entry.id, entry.updated_at);
      scheduleSync();
    }
  };

  const putEntryExercise = async (ee: EntryExercise) => {
    setSnapshot((prev) => ({
      ...prev,
      entry_exercises: [...prev.entry_exercises.filter((e) => e.id !== ee.id), ee],
    }));
    if (isAuthed) {
      await localDb.entry_exercises.put(ee);
      await markDirty('entry_exercises', ee.id, ee.updated_at);
      scheduleSync();
    }
  };

  const putSet = async (s: WorkoutSet) => {
    setSnapshot((prev) => ({
      ...prev,
      sets: [...prev.sets.filter((x) => x.id !== s.id), s],
    }));
    if (isAuthed) {
      await localDb.sets.put(s);
      await markDirty('sets', s.id, s.updated_at);
      scheduleSync();
    }
  };

  const putTemplate = async (t: WorkoutTemplate) => {
    setSnapshot((prev) => ({
      ...prev,
      templates: [...prev.templates.filter((x) => x.id !== t.id), t],
    }));
    if (isAuthed) {
      await localDb.templates.put(t);
      await markDirty('templates', t.id, t.updated_at);
      scheduleSync();
    }
  };

  const putTemplateExercise = async (te: TemplateExercise) => {
    setSnapshot((prev) => ({
      ...prev,
      template_exercises: [...prev.template_exercises.filter((x) => x.id !== te.id), te],
    }));
    if (isAuthed) {
      await localDb.template_exercises.put(te);
      await markDirty('template_exercises', te.id, te.updated_at);
      scheduleSync();
    }
  };

  const putExercise = async (ex: Exercise) => {
    setSnapshot((prev) => ({
      ...prev,
      exercises: [...prev.exercises.filter((x) => x.id !== ex.id), ex],
    }));
    if (isAuthed) {
      await localDb.exercises.put(ex);
      await markDirty('exercises', ex.id, ex.updated_at);
      scheduleSync();
    }
  };

  // Instantiate exercises + blank sets for a calendar entry from its template if missing
  const ensureEntryPopulated = async (entry: CalendarEntry) => {
    const existing = snapshot.entry_exercises.filter(
      (ee) => ee.entry_id === entry.id && !ee.deleted_at,
    );
    if (existing.length > 0 || !entry.template_id) return;

    const now = Date.now();
    const tplItems = snapshot.template_exercises
      .filter((te) => te.template_id === entry.template_id && !te.deleted_at)
      .sort((a, b) => a.order_index - b.order_index);
    const exMap = new Map(snapshot.exercises.map((e) => [e.id, e]));

    const newEes: EntryExercise[] = [];
    const newSets: WorkoutSet[] = [];

    tplItems.forEach((te, idx) => {
      const ex = exMap.get(te.exercise_id);
      if (!ex) return;
      const eeId = uid();
      newEes.push({
        id: eeId,
        entry_id: entry.id,
        exercise_id: ex.id,
        exercise_name: ex.name,
        muscle_group: ex.muscle_group,
        order_index: idx,
        notes: te.notes,
        updated_at: now,
        deleted_at: null,
      });
      for (let s = 1; s <= te.default_sets; s++) {
        newSets.push({
          id: uid(),
          entry_exercise_id: eeId,
          set_number: s,
          weight_lbs: null,
          reps: null,
          duration_sec: null,
          completed: false,
          updated_at: now,
          deleted_at: null,
        });
      }
    });

    setSnapshot((prev) => ({
      ...prev,
      entry_exercises: [...prev.entry_exercises, ...newEes],
      sets: [...prev.sets, ...newSets],
    }));

    if (isAuthed) {
      await localDb.entry_exercises.bulkPut(newEes);
      await localDb.sets.bulkPut(newSets);
      await markManyDirty('entry_exercises', newEes);
      await markManyDirty('sets', newSets);
      scheduleSync();
    }
  };

  // ── Calendar Handlers ──────────────────────────────────────────────────────
  const handleStartEntry = async (entry: CalendarEntry) => {
    await ensureEntryPopulated(entry);
    if (entry.status === 'planned') {
      await putCalendarEntry({
        ...entry,
        status: 'active',
        started_at: entry.started_at ?? Date.now(),
        updated_at: Date.now(),
      });
    }
    setActiveEntryId(entry.id);
  };

  const handleMoveEntry = async (entryId: string, targetDateIso: string) => {
    const moving = snapshot.calendar_entries.find((e) => e.id === entryId);
    if (!moving) return;
    const now = Date.now();
    const occupant = snapshot.calendar_entries.find(
      (e) =>
        !e.deleted_at &&
        e.id !== entryId &&
        e.owner === moving.owner &&
        e.date_iso === targetDateIso,
    );

    const updates: CalendarEntry[] = [{ ...moving, date_iso: targetDateIso, updated_at: now }];
    if (occupant) {
      updates.push({ ...occupant, date_iso: moving.date_iso, updated_at: now });
    }
    setSnapshot((prev) => {
      const ids = new Set(updates.map((u) => u.id));
      return {
        ...prev,
        calendar_entries: [...prev.calendar_entries.filter((e) => !ids.has(e.id)), ...updates],
      };
    });
    if (isAuthed) {
      await localDb.calendar_entries.bulkPut(updates);
      await markManyDirty('calendar_entries', updates);
      scheduleSync();
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    const target = snapshot.calendar_entries.find((e) => e.id === entryId);
    if (!target) return;
    const now = Date.now();
    await putCalendarEntry({ ...target, deleted_at: now, updated_at: now });
    setUndoEntry(target);
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => setUndoEntry(null), 3500);
  };

  const handleUndoDelete = async () => {
    if (!undoEntry) return;
    const restored: CalendarEntry = { ...undoEntry, deleted_at: null, updated_at: Date.now() };
    setUndoEntry(null);
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    await putCalendarEntry(restored);
  };

  const handleUpdateEntryDuration = async (entry: CalendarEntry, minutes: number) => {
    const clamped = Math.max(1, Math.min(1440, Math.round(minutes)));
    const now = Date.now();
    const baseStart = entry.started_at ?? (entry.finished_at ? entry.finished_at - clamped * 60000 : now - clamped * 60000);
    await putCalendarEntry({
      ...entry,
      started_at: baseStart,
      finished_at: baseStart + clamped * 60000,
      updated_at: now,
    });
  };

  const handleScheduleTemplate = async (dateIso: string, tpl: WorkoutTemplate) => {
    const now = Date.now();
    const entry: CalendarEntry = {
      id: uid(),
      owner: tpl.owner,
      date_iso: dateIso,
      template_id: tpl.id,
      title: tpl.name,
      icon: tpl.icon,
      color_hex: tpl.color_hex,
      tint_hex: tpl.tint_hex,
      status: 'planned',
      started_at: null,
      finished_at: null,
      notes: null,
      updated_at: now,
      deleted_at: null,
    };
    await putCalendarEntry(entry);
    await ensureEntryPopulated(entry);
  };

  const handleScheduleCustomEntry = async (input: {
    dateIso: string;
    owner: Owner;
    title: string;
    icon: WorkoutIconKey;
    color_hex: string;
    tint_hex: string;
    startNow?: boolean;
  }) => {
    const now = Date.now();
    const entry: CalendarEntry = {
      id: uid(),
      owner: input.owner,
      date_iso: input.dateIso,
      template_id: null,
      title: input.title,
      icon: input.icon,
      color_hex: input.color_hex,
      tint_hex: input.tint_hex,
      status: input.startNow ? 'active' : 'planned',
      started_at: input.startNow ? now : null,
      finished_at: null,
      notes: null,
      updated_at: now,
      deleted_at: null,
    };
    await putCalendarEntry(entry);
    if (input.startNow) {
      setActiveEntryId(entry.id);
    }
  };

  const handleMoveWeekdayTemplate = async (
    targetOwner: Owner,
    fromWeekday: number,
    toWeekday: number,
  ) => {
    if (fromWeekday === toWeekday) return;
    const now = Date.now();
    const fromTpl = snapshot.templates.find(
      (t) => !t.deleted_at && t.owner === targetOwner && t.default_weekday === fromWeekday,
    );
    if (!fromTpl) return;
    const toTpl = snapshot.templates.find(
      (t) => !t.deleted_at && t.owner === targetOwner && t.default_weekday === toWeekday,
    );
    const updates: WorkoutTemplate[] = [
      { ...fromTpl, default_weekday: toWeekday, updated_at: now },
    ];
    if (toTpl) {
      updates.push({ ...toTpl, default_weekday: fromWeekday, updated_at: now });
    }
    setSnapshot((prev) => {
      const ids = new Set(updates.map((u) => u.id));
      return {
        ...prev,
        templates: [...prev.templates.filter((t) => !ids.has(t.id)), ...updates],
      };
    });
    if (isAuthed) {
      await localDb.templates.bulkPut(updates);
      await markManyDirty('templates', updates);
      scheduleSync();
    }
  };

  const handleStartTemplateToday = async (tpl: WorkoutTemplate) => {
    const todayIso = toDateIso(new Date());
    const existing = snapshot.calendar_entries.find(
      (e) => !e.deleted_at && e.owner === tpl.owner && e.date_iso === todayIso && e.template_id === tpl.id,
    );
    if (existing) {
      await handleStartEntry(existing);
      return;
    }
    const now = Date.now();
    const entry: CalendarEntry = {
      id: uid(),
      owner: tpl.owner,
      date_iso: todayIso,
      template_id: tpl.id,
      title: tpl.name,
      icon: tpl.icon,
      color_hex: tpl.color_hex,
      tint_hex: tpl.tint_hex,
      status: 'active',
      started_at: now,
      finished_at: null,
      notes: null,
      updated_at: now,
      deleted_at: null,
    };
    await putCalendarEntry(entry);
    await ensureEntryPopulated(entry);
    setActiveEntryId(entry.id);
  };

  // ── Routine Auto-Fill & Explicit Weekday Assignment ────────────────────────
  const handleFillNext4Weeks = (targetOwner: Owner): number => {
    const todayIso = toDateIso(new Date());
    const byWd = new Map<number, WorkoutTemplate>();
    snapshot.templates.forEach((t) => {
      if (!t.deleted_at && t.owner === targetOwner && t.default_weekday != null) {
        byWd.set(t.default_weekday, t);
      }
    });
    const occupied = new Set(
      snapshot.calendar_entries
        .filter((e) => !e.deleted_at && e.owner === targetOwner)
        .map((e) => e.date_iso),
    );
    const created: CalendarEntry[] = [];
    const now = Date.now();
    for (let i = 0; i < 28; i++) {
      const iso = addDaysIso(todayIso, i);
      if (occupied.has(iso)) continue;
      const tpl = byWd.get(isoWeekdayMon0(iso));
      if (!tpl) continue;
      created.push({
        id: uid(),
        owner: targetOwner,
        date_iso: iso,
        template_id: tpl.id,
        title: tpl.name,
        icon: tpl.icon,
        color_hex: tpl.color_hex,
        tint_hex: tpl.tint_hex,
        status: 'planned',
        started_at: null,
        finished_at: null,
        notes: null,
        updated_at: now,
        deleted_at: null,
      });
    }
    if (created.length > 0) {
      setSnapshot((prev) => ({
        ...prev,
        calendar_entries: [...prev.calendar_entries, ...created],
      }));
      if (isAuthed) {
        localDb.calendar_entries.bulkPut(created)
          .then(() => markManyDirty('calendar_entries', created))
          .then(() => scheduleSync());
      }
    }
    return created.length;
  };

  const handleAssignWeekdayTemplate = async (
    targetOwner: Owner,
    weekday: number,
    templateId: string | null,
  ) => {
    const now = Date.now();
    const updates: WorkoutTemplate[] = [];
    for (const t of snapshot.templates) {
      if (t.deleted_at || t.owner !== targetOwner) continue;
      if (t.default_weekday === weekday && t.id !== templateId) {
        updates.push({ ...t, default_weekday: null, updated_at: now });
      } else if (t.id === templateId && t.default_weekday !== weekday) {
        updates.push({ ...t, default_weekday: weekday, updated_at: now });
      }
    }
    if (updates.length === 0) return;
    setSnapshot((prev) => {
      const ids = new Set(updates.map((u) => u.id));
      return {
        ...prev,
        templates: [...prev.templates.filter((t) => !ids.has(t.id)), ...updates],
      };
    });
    if (isAuthed) {
      await localDb.templates.bulkPut(updates);
      await markManyDirty('templates', updates);
      scheduleSync();
    }
  };

  const handleSignOut = async () => {
    await logout();
    await clearAllLocalData();
    setAuth({ authenticated: false, username: null, totp_enabled: false, active_sessions: 0 });
    setSnapshot(buildDemoSnapshot());
    setSyncStatus('demo');
    setActiveEntryId(null);
    setAccountOpen(false);
    setBootError(null);
  };

  const activeEntry = activeEntryId
    ? snapshot.calendar_entries.find((e) => e.id === activeEntryId && !e.deleted_at) ?? null
    : null;

  if (!ready) {
    return (
      <div className="min-h-full bg-[#F5F1E9] flex items-center justify-center">
        <div className="w-8 h-8 rounded-[9px] bg-[#171615] opacity-15 animate-pulse" />
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="min-h-full bg-[#F5F1E9] flex items-center justify-center p-6">
        <div className="w-full max-w-[348px] bg-[#FBF9F4] border border-[#E3DDD2] rounded-2xl p-6 space-y-4">
          <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#6E685F]">
            Signed in as {auth.username || 'admin'}
          </div>
          <h1 className="font-display text-[20px] font-semibold text-[#171615] leading-6">
            Couldn&apos;t load your workout data
          </h1>
          <p className="text-[13px] text-[#6E685F]">{bootError}</p>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 rounded-full bg-[#171615] text-[#FBF9F4] text-[13.5px] font-semibold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="h-11 rounded-full bg-[#EAE4D9] text-[#171615] text-[13.5px] font-semibold cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const accountButton = isAuthed ? (
    <button
      type="button"
      onClick={() => setAccountOpen(true)}
      className="w-8 h-8 rounded-lg bg-[#EAE4D9] flex items-center justify-center cursor-pointer"
      aria-label="Account and sync"
      title={`Sync: ${syncStatus}`}
    >
      <span
        className="w-2.5 h-2.5 rounded-full"
        style={{
          backgroundColor:
            syncStatus === 'synced'
              ? '#158B52'
              : syncStatus === 'syncing'
                ? '#E85D26'
                : '#8C857B',
        }}
      />
    </button>
  ) : undefined;

  return (
    <div className="h-full overflow-hidden bg-[#F5F1E9] flex flex-col max-w-[480px] mx-auto w-full relative">
      {!isAuthed && !activeEntry && <DemoBanner />}

      {activeEntry ? (
        <div key={activeEntry.id} className="anim-push-enter flex flex-col flex-1 min-h-0">
        <LiveLoggerView
          entry={activeEntry}
          calendarEntries={snapshot.calendar_entries}
          entryExercises={snapshot.entry_exercises}
          sets={snapshot.sets}
          exercises={snapshot.exercises}
          allSets={snapshot.sets}
          allEntryExercises={snapshot.entry_exercises}
          onBack={() => setActiveEntryId(null)}
          onFinish={async (e) => {
            await putCalendarEntry({
              ...e,
              status: 'done',
              finished_at: e.finished_at ?? Date.now(),
              updated_at: Date.now(),
            });
            setActiveEntryId(null);
            setSelectedDate(e.date_iso);
            setTab('calendar');
          }}
          onUpdateDuration={handleUpdateEntryDuration}
          onUpdateSet={(s, patch) =>
            putSet({ ...s, ...patch, updated_at: Date.now() })
          }
          onAddSet={(ee, lastSet) => {
            const existing = snapshot.sets.filter(
              (s) => s.entry_exercise_id === ee.id && !s.deleted_at,
            );
            const maxNum = existing.reduce((m, s) => Math.max(m, s.set_number), 0);
            putSet({
              id: uid(),
              entry_exercise_id: ee.id,
              set_number: maxNum + 1,
              weight_lbs: lastSet?.weight_lbs ?? null,
              reps: lastSet?.reps ?? null,
              duration_sec: lastSet?.duration_sec ?? null,
              completed: false,
              updated_at: Date.now(),
              deleted_at: null,
            });
          }}
          onDeleteSet={(s) =>
            putSet({ ...s, deleted_at: Date.now(), updated_at: Date.now() })
          }
          onAddExercise={(ex) => {
            const now = Date.now();
            const existing = snapshot.entry_exercises.filter(
              (ee) => ee.entry_id === activeEntry.id && !ee.deleted_at,
            );
            const maxOrder = existing.reduce((m, ee) => Math.max(m, ee.order_index), -1);
            const eeId = uid();
            putEntryExercise({
              id: eeId,
              entry_id: activeEntry.id,
              exercise_id: ex.id,
              exercise_name: ex.name,
              muscle_group: ex.muscle_group,
              order_index: maxOrder + 1,
              notes: null,
              updated_at: now,
              deleted_at: null,
            });
            putSet({
              id: uid(),
              entry_exercise_id: eeId,
              set_number: 1,
              weight_lbs: null,
              reps: null,
              duration_sec: null,
              completed: false,
              updated_at: now,
              deleted_at: null,
            });
          }}
          onSwapExercise={async (ee, nextEx, modeChanged) => {
            const now = Date.now();
            await putEntryExercise({
              ...ee,
              exercise_id: nextEx.id,
              exercise_name: nextEx.name,
              muscle_group: nextEx.muscle_group,
              notes: null,
              updated_at: now,
            });
            if (modeChanged) {
              const resetSets = snapshot.sets
                .filter((s) => s.entry_exercise_id === ee.id && !s.deleted_at && !s.completed)
                .map((s) => ({
                  ...s,
                  weight_lbs: null,
                  reps: null,
                  duration_sec: null,
                  updated_at: now,
                }));
              if (resetSets.length > 0) {
                setSnapshot((prev) => {
                  const ids = new Set(resetSets.map((r) => r.id));
                  return {
                    ...prev,
                    sets: [...prev.sets.filter((s) => !ids.has(s.id)), ...resetSets],
                  };
                });
                if (isAuthed) {
                  await localDb.sets.bulkPut(resetSets);
                  await markManyDirty('sets', resetSets);
                  scheduleSync();
                }
              }
            }
          }}
          onRemoveExercise={(ee) => {
            putEntryExercise({ ...ee, deleted_at: Date.now(), updated_at: Date.now() });
          }}
          onCreateCustomExercise={(name, muscleGroup) => {
            const ex: Exercise = {
              id: uid(),
              name,
              muscle_group: muscleGroup,
              category: 'strength',
              description: null,
              set_mode: 'weight_reps',
              updated_at: Date.now(),
              deleted_at: null,
            };
            putExercise(ex);
            return ex;
          }}
        />
        </div>
      ) : (
        <>
          <div
            key={tab}
            onPointerDown={handleTabSwipeStart}
            onPointerUp={handleTabSwipeEnd}
            onPointerCancel={handleTabSwipeCancel}
            className={`${
              tabDir === 'next' ? 'anim-tab-next' : tabDir === 'prev' ? 'anim-tab-prev' : 'anim-tab-enter'
            } ${
              !isAuthed
                ? 'flex flex-col flex-1 min-h-0 overflow-hidden'
                : tab === 'calendar'
                  ? 'safe-top-flush flex flex-col flex-1 min-h-0 overflow-hidden'
                  : 'safe-top flex flex-col flex-1 min-h-0 overflow-hidden'
            }`}
          >
            {tab === 'calendar' ? (
              <CalendarView
                entries={snapshot.calendar_entries}
                templates={snapshot.templates}
                templateExercises={snapshot.template_exercises}
                entryExercises={snapshot.entry_exercises}
                exercises={snapshot.exercises}
                ownerView={ownerView}
                onOwnerViewChange={setOwnerView}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onStartEntry={handleStartEntry}
                onMoveEntry={handleMoveEntry}
                onDeleteEntry={handleDeleteEntry}
                onUndoDelete={handleUndoDelete}
                hasUndo={Boolean(undoEntry)}
                onScheduleTemplate={handleScheduleTemplate}
                onScheduleCustomEntry={handleScheduleCustomEntry}
                onUpdateDuration={handleUpdateEntryDuration}
                accountSlot={accountButton}
              />
            ) : tab === 'routines' ? (
              <RoutinesView
                templates={snapshot.templates}
                templateExercises={snapshot.template_exercises}
                exercises={snapshot.exercises}
                onStartTemplateToday={handleStartTemplateToday}
                onFillNext4Weeks={handleFillNext4Weeks}
                onAssignWeekdayTemplate={handleAssignWeekdayTemplate}
                onMoveWeekdayTemplate={handleMoveWeekdayTemplate}
                onCreateTemplate={({ owner, name, icon, color_hex, tint_hex }) => {
                  const maxSort = snapshot.templates.reduce((m, t) => Math.max(m, t.sort_order), 0);
                  const tpl: WorkoutTemplate = {
                    id: uid(),
                    owner,
                    name,
                    icon,
                    color_hex,
                    tint_hex,
                    default_weekday: null,
                    sort_order: maxSort + 1,
                    description: null,
                    updated_at: Date.now(),
                    deleted_at: null,
                  };
                  putTemplate(tpl);
                  return tpl;
                }}
                onDeleteTemplate={(tpl) => {
                  const now = Date.now();
                  putTemplate({
                    ...tpl,
                    default_weekday: null,
                    deleted_at: now,
                    updated_at: now,
                  });
                }}
                onUpdateTemplateExerciseSets={(te, delta) => {
                  const next = Math.max(1, Math.min(10, te.default_sets + delta));
                  putTemplateExercise({ ...te, default_sets: next, updated_at: Date.now() });
                }}
                onRemoveTemplateExercise={(te) =>
                  putTemplateExercise({ ...te, deleted_at: Date.now(), updated_at: Date.now() })
                }
                onAddTemplateExercise={(tplId, ex) => {
                  const existing = snapshot.template_exercises.filter(
                    (te) => te.template_id === tplId && !te.deleted_at,
                  );
                  const maxOrder = existing.reduce((m, te) => Math.max(m, te.order_index), -1);
                  putTemplateExercise({
                    id: uid(),
                    template_id: tplId,
                    exercise_id: ex.id,
                    order_index: maxOrder + 1,
                    default_sets: 3,
                    target_reps: '8-10',
                    notes: null,
                    updated_at: Date.now(),
                    deleted_at: null,
                  });
                }}
              />
            ) : (
              <RecordsView
                calendarEntries={snapshot.calendar_entries}
                entryExercises={snapshot.entry_exercises}
                sets={snapshot.sets}
                exercises={snapshot.exercises}
                onOpenEntry={handleStartEntry}
              />
            )}
          </div>

          {/* Minimal 3-Tab Bottom Bar */}
          <nav
            onPointerDown={handleTabSwipeStart}
            onPointerUp={handleTabSwipeEnd}
            onPointerCancel={handleTabSwipeCancel}
            className="safe-bottom-nav border-t border-[#E3DDD2] bg-[#F5F1E9] px-6 pt-2.5 flex justify-around shrink-0 relative z-20"
          >
            <button
              type="button"
              onClick={() => switchTab('calendar')}
              className={`flex flex-col items-center gap-0.5 cursor-pointer ${
                tab === 'calendar' ? 'text-[#171615]' : 'text-[#8C857B]'
              }`}
            >
              <CalendarTabIcon size={20} />
              <span className="text-[10.5px] font-semibold">Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('routines')}
              className={`flex flex-col items-center gap-0.5 cursor-pointer ${
                tab === 'routines' ? 'text-[#171615]' : 'text-[#8C857B]'
              }`}
            >
              <RoutinesTabIcon size={20} />
              <span className="text-[10.5px] font-semibold">Routines</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('records')}
              className={`flex flex-col items-center gap-0.5 cursor-pointer ${
                tab === 'records' ? 'text-[#171615]' : 'text-[#8C857B]'
              }`}
            >
              <RecordsTabIcon size={20} />
              <span className="text-[10.5px] font-semibold">Records</span>
            </button>
          </nav>
        </>
      )}

      {/* Account & Sync Sheet (signed in only) */}
      {accountOpen && (
        <div
          className="anim-backdrop fixed inset-0 z-50 bg-[#171615]/30 flex items-end sm:items-center justify-center p-4"
          onClick={() => setAccountOpen(false)}
        >
          <div
            className="anim-sheet-up w-full max-w-[340px] bg-[#FBF9F4] border border-[#E3DDD2] rounded-2xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#6E685F]">
                {auth.username} · {syncStatus}
              </div>
              <div className="text-[13px] text-[#6E685F] mt-1">
                {syncStatus === 'offline'
                  ? 'Changes are saved on this device and will sync when your API is reachable.'
                  : 'Connected to whapplez-api.'}
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                setSyncStatus('syncing');
                try {
                  const synced = await pushAndPullSync();
                  setSnapshot(synced);
                  setSyncStatus('synced');
                } catch {
                  setSyncStatus('offline');
                }
              }}
              className="w-full h-10 rounded-full bg-[#EAE4D9] text-[#171615] text-[13px] font-semibold cursor-pointer"
            >
              Sync Now
            </button>
            <a
              href={getAdminSignInUrl()}
              className="w-full h-10 rounded-full border border-[#E3DDD2] text-[#171615] text-[13px] font-semibold flex items-center justify-center no-underline"
            >
              Manage Sessions
            </a>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full h-10 rounded-full bg-[#171615] text-[#FBF9F4] text-[13px] font-semibold cursor-pointer"
            >
              Sign Out &amp; Wipe Local Cache
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
