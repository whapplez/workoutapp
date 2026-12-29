import type { AuthState, SyncResponse, WorkoutSnapshot } from '../types';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');
export const AUTH_URL = (import.meta.env.VITE_AUTH_URL || `${API_URL}/auth`).replace(/\/$/, '');

const BASE_HEADERS: Record<string, string> = {
  'X-Requested-With': 'whapplez',
};

export type AuthCheckResult =
  | { status: 'authenticated'; auth: AuthState }
  | { status: 'unauthenticated' }
  | { status: 'unreachable' };

export function getAdminSignInUrl(): string {
  const next = encodeURIComponent(window.location.href);
  return `${AUTH_URL}?next=${next}`;
}

export async function checkAuth(timeoutMs = 3500): Promise<AuthCheckResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}/v1/auth/me`, {
      method: 'GET',
      credentials: 'include',
      signal: controller.signal,
    });
    if (res.status === 401) {
      return { status: 'unauthenticated' };
    }
    if (!res.ok) {
      // 5xx / Cloudflare Tunnel asleep (502/530) -> treat as temporarily unreachable, keep offline session!
      return { status: 'unreachable' };
    }
    const data = (await res.json()) as AuthState;
    if (data.authenticated) {
      return { status: 'authenticated', auth: data };
    }
    return { status: 'unauthenticated' };
  } catch {
    return { status: 'unreachable' };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function bootstrapWorkout(): Promise<SyncResponse> {
  const res = await fetch(`${API_URL}/v1/workout/bootstrap`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`Bootstrap failed (${res.status})`);
  return (await res.json()) as SyncResponse;
}

export async function syncWorkout(
  since_ms: number,
  changes: WorkoutSnapshot,
): Promise<SyncResponse> {
  const res = await fetch(`${API_URL}/v1/workout/sync`, {
    method: 'POST',
    credentials: 'include',
    headers: { ...BASE_HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ since_ms, ...changes }),
  });
  if (!res.ok) throw new Error(`Sync failed (${res.status})`);
  return (await res.json()) as SyncResponse;
}

export async function logout(): Promise<void> {
  try {
    await fetch(`${API_URL}/v1/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: BASE_HEADERS,
    });
  } catch {
    // Still wipe local cache even if offline
  }
}
