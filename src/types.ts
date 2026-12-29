export type Owner = 'me' | 'her';
export type OwnerView = 'me' | 'her' | 'both';
export type EntryStatus = 'planned' | 'active' | 'done';
export type SetMode = 'weight_reps' | 'reps' | 'duration';
export type WorkoutIconKey =
  | 'bolt'
  | 'pull'
  | 'leg'
  | 'barbell'
  | 'star'
  | 'kettlebell'
  | 'dial20'
  | 'activity';

export interface Exercise {
  id: string;
  name: string;
  muscle_group: string;
  category: string;
  description: string | null;
  set_mode: SetMode;
  updated_at: number;
  deleted_at: number | null;
}

export interface WorkoutTemplate {
  id: string;
  owner: Owner;
  name: string;
  icon: WorkoutIconKey;
  color_hex: string;
  tint_hex: string;
  default_weekday: number | null; // 0=Mon .. 6=Sun
  sort_order: number;
  description: string | null;
  updated_at: number;
  deleted_at: number | null;
}

export interface TemplateExercise {
  id: string;
  template_id: string;
  exercise_id: string;
  order_index: number;
  default_sets: number;
  target_reps: string;
  notes: string | null;
  updated_at: number;
  deleted_at: number | null;
}

export interface CalendarEntry {
  id: string;
  owner: Owner;
  date_iso: string; // YYYY-MM-DD
  template_id: string | null;
  title: string;
  icon: WorkoutIconKey;
  color_hex: string;
  tint_hex: string;
  status: EntryStatus;
  started_at: number | null;
  finished_at: number | null;
  notes: string | null;
  updated_at: number;
  deleted_at: number | null;
}

export interface EntryExercise {
  id: string;
  entry_id: string;
  exercise_id: string | null;
  exercise_name: string;
  muscle_group: string;
  order_index: number;
  notes: string | null;
  updated_at: number;
  deleted_at: number | null;
}

export interface WorkoutSet {
  id: string;
  entry_exercise_id: string;
  set_number: number;
  weight_lbs: number | null;
  reps: number | null;
  duration_sec: number | null;
  completed: boolean;
  updated_at: number;
  deleted_at: number | null;
}

export interface WorkoutSnapshot {
  exercises: Exercise[];
  templates: WorkoutTemplate[];
  template_exercises: TemplateExercise[];
  calendar_entries: CalendarEntry[];
  entry_exercises: EntryExercise[];
  sets: WorkoutSet[];
}

export interface SyncResponse extends WorkoutSnapshot {
  server_time: number;
}

export interface AuthState {
  authenticated: boolean;
  username: string | null;
  totp_enabled: boolean;
  active_sessions: number;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'demo';
