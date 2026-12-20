import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DemoTokenInfo, MatchStatusResponse, PlayerMagicLink } from '../types/match';
import {
  applyDemoAction,
  createInitialDemoDb,
  evaluateDemoStatus,
  getDemoAdminMagicLinks,
  getDemoTokenList,
  migrateDemoDb,
  type DemoDbState,
} from './demoStore';

const STORAGE_KEY_TOKEN = 'turf15_player_key';
const STORAGE_KEY_DEMO_DB = 'turf15_demo_db_v1';
const STORAGE_KEY_FORCE_DEMO = 'turf15_force_demo';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export function isUsingDemoMode(): boolean {
  if (!isSupabaseConfigured) return true;
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(STORAGE_KEY_FORCE_DEMO) === '1';
}

let supabaseClient: SupabaseClient | null = null;
function getSupabase(): SupabaseClient {
  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return supabaseClient;
}

/**
 * Extracts a token from either a full magic link URL (https://.../?key=abc) or a raw token string.
 */
export function extractTokenInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (trimmed.includes('key=')) {
    try {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://local.invalid/?${trimmed.replace(/^\?/, '')}`);
      const key = parsed.searchParams.get('key')?.trim();
      return key || null;
    } catch {
      const match = trimmed.match(/[?&]?key=([^&\s#]+)/);
      return match ? decodeURIComponent(match[1]).trim() : null;
    }
  }
  return trimmed;
}

/**
 * Extracts ?key= from URL, persists to localStorage, and strips ?key= via history.replaceState.
 * Supports ?demo=1 to preview locally inside the workspace even when Supabase env vars are set.
 */
export function resolvePlayerTokenFromUrlOrStorage(): string | null {
  const url = new URL(window.location.href);
  const urlDemo = url.searchParams.get('demo') === '1';
  const urlKey = url.searchParams.get('key')?.trim();

  if (urlDemo) {
    localStorage.setItem(STORAGE_KEY_FORCE_DEMO, '1');
    url.searchParams.delete('demo');
    if (!urlKey) {
      const db = loadDemoDb();
      const demoSlot = db.players[0]; // Admin Slot #1 for quick preview
      localStorage.setItem(STORAGE_KEY_TOKEN, demoSlot.secret_token);
      const nextSearch = url.searchParams.toString();
      const cleanUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
      window.history.replaceState({}, '', cleanUrl);
      return demoSlot.secret_token;
    }
  }

  if (urlKey) {
    // Opening a real magic link exits forced Demo Mode unless ?demo=1 was also passed
    if (!urlDemo) {
      localStorage.removeItem(STORAGE_KEY_FORCE_DEMO);
    }
    localStorage.setItem(STORAGE_KEY_TOKEN, urlKey);
    url.searchParams.delete('key');
    const nextSearch = url.searchParams.toString();
    const cleanUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    return urlKey;
  }

  const stored = localStorage.getItem(STORAGE_KEY_TOKEN)?.trim();
  if (stored) return stored;

  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const autostart = url.searchParams.get('autostart') === '1';
    const fallbackSlot = autostart ? db.players[0] : db.players[9];
    localStorage.setItem(STORAGE_KEY_TOKEN, fallbackSlot.secret_token);
    return fallbackSlot.secret_token;
  }

  return null;
}

export function enterLocalDemoMode(): string {
  localStorage.setItem(STORAGE_KEY_FORCE_DEMO, '1');
  const db = loadDemoDb();
  const adminSlot = db.players[0]; // Start on Slot #1 (Admin) so all features are immediately testable
  localStorage.setItem(STORAGE_KEY_TOKEN, adminSlot.secret_token);
  return adminSlot.secret_token;
}

export function exitLocalDemoMode(): void {
  localStorage.removeItem(STORAGE_KEY_FORCE_DEMO);
  localStorage.removeItem(STORAGE_KEY_TOKEN);
}

export function activateLiveToken(rawInput: string): string | null {
  const token = extractTokenInput(rawInput);
  if (!token) return null;
  localStorage.removeItem(STORAGE_KEY_FORCE_DEMO);
  localStorage.setItem(STORAGE_KEY_TOKEN, token);
  return token;
}

export function setActivePlayerToken(token: string) {
  localStorage.setItem(STORAGE_KEY_TOKEN, token.trim());
}

function loadDemoDb(): DemoDbState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DEMO_DB);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoDbState;
      if (Array.isArray(parsed.players) && parsed.players.length === 15) {
        const migrated = migrateDemoDb(parsed);
        localStorage.setItem(STORAGE_KEY_DEMO_DB, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch {
    // Fallback to fresh demo seed if storage is corrupt
  }
  const initial = createInitialDemoDb();
  localStorage.setItem(STORAGE_KEY_DEMO_DB, JSON.stringify(initial));
  return initial;
}

function saveDemoDb(db: DemoDbState) {
  localStorage.setItem(STORAGE_KEY_DEMO_DB, JSON.stringify(db));
}

export async function fetchMatchStatus(token: string): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = evaluateDemoStatus(db, token);
    saveDemoDb(result.db);
    return result.response;
  }

  const { data, error } = await getSupabase().functions.invoke<MatchStatusResponse>('get-status', {
    headers: { 'x-player-token': token },
  });

  if (error || !data) {
    throw new Error(error?.message || 'Unable to verify invite link.');
  }
  return data;
}

export async function updatePlayerName(token: string, name: string): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = applyDemoAction(db, token, { type: 'set_name', name });
    saveDemoDb(result.db);
    return result.response;
  }

  const { error } = await getSupabase().functions.invoke('player-action', {
    headers: { 'x-player-token': token },
    body: { action: 'set_name', name },
  });
  if (error) throw new Error(error.message);
  return fetchMatchStatus(token);
}

export async function updateAttendance(
  token: string,
  attending: boolean
): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = applyDemoAction(db, token, { type: 'set_attendance', attending });
    saveDemoDb(result.db);
    return result.response;
  }

  const { error } = await getSupabase().functions.invoke('player-action', {
    headers: { 'x-player-token': token },
    body: { action: 'set_attendance', attending },
  });
  if (error) throw new Error(error.message);
  return fetchMatchStatus(token);
}

export async function updateDreamTeam(
  token: string,
  pickedPlayerIds: number[],
  mvpPlayerId: number | null
): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = applyDemoAction(db, token, {
      type: 'set_dream_team',
      pickedPlayerIds,
      mvpPlayerId,
    });
    saveDemoDb(result.db);
    return result.response;
  }

  const { error } = await getSupabase().functions.invoke('player-action', {
    headers: { 'x-player-token': token },
    body: { action: 'set_dream_team', pickedPlayerIds, mvpPlayerId },
  });
  if (error) throw new Error(error.message);
  return fetchMatchStatus(token);
}

// Admin-only actions
export async function adminGenerateNow(token: string): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = applyDemoAction(db, token, { type: 'generate_now' });
    saveDemoDb(result.db);
    return result.response;
  }

  const { error } = await getSupabase().functions.invoke('player-action', {
    headers: { 'x-player-token': token },
    body: { action: 'generate_now' },
  });
  if (error) throw new Error(error.message);
  return fetchMatchStatus(token);
}

export async function adminReopenPoll(token: string): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = applyDemoAction(db, token, { type: 'reopen_poll' });
    saveDemoDb(result.db);
    return result.response;
  }

  const { error } = await getSupabase().functions.invoke('player-action', {
    headers: { 'x-player-token': token },
    body: { action: 'reopen_poll' },
  });
  if (error) throw new Error(error.message);
  return fetchMatchStatus(token);
}

export async function adminResetPoll(token: string): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = applyDemoAction(db, token, { type: 'reset_poll' });
    saveDemoDb(result.db);
    return result.response;
  }

  const { error } = await getSupabase().functions.invoke('player-action', {
    headers: { 'x-player-token': token },
    body: { action: 'reset_poll' },
  });
  if (error) throw new Error(error.message);
  return fetchMatchStatus(token);
}

export async function adminTogglePlayerAttendance(
  token: string,
  targetPlayerId: number
): Promise<MatchStatusResponse> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const result = applyDemoAction(db, token, {
      type: 'toggle_player_attendance',
      targetPlayerId,
    });
    saveDemoDb(result.db);
    return result.response;
  }

  const { error } = await getSupabase().functions.invoke('player-action', {
    headers: { 'x-player-token': token },
    body: { action: 'toggle_player_attendance', targetPlayerId },
  });
  if (error) throw new Error(error.message);
  return fetchMatchStatus(token);
}

export async function adminGetMagicLinks(token: string): Promise<PlayerMagicLink[]> {
  if (isUsingDemoMode()) {
    const db = loadDemoDb();
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app';
    return getDemoAdminMagicLinks(db, token, origin);
  }

  const { data, error } = await getSupabase().functions.invoke<{ links: PlayerMagicLink[] }>(
    'player-action',
    {
      headers: { 'x-player-token': token },
      body: { action: 'get_magic_links' },
    }
  );
  if (error || !data) {
    throw new Error(error?.message || 'Unable to load magic links.');
  }
  return data.links;
}

// Demo Mode helpers
export function getDemoPlayersList(): DemoTokenInfo[] {
  return getDemoTokenList(loadDemoDb());
}

export function getDemoPhaseOverride(): 'LIVE' | 'LOCKED_5PM' {
  return loadDemoDb().demoPhaseOverride;
}

export function setDemoPhaseOverride(
  token: string,
  override: 'LIVE' | 'LOCKED_5PM'
): MatchStatusResponse {
  const db = loadDemoDb();
  const nextDb: DemoDbState = {
    ...db,
    demoPhaseOverride: override,
    matchState: {
      ...db.matchState,
      status: 'POLL_OPEN',
      manual_override: false,
      team_a: [],
      team_b: [],
    },
  };
  const evaluated = evaluateDemoStatus(nextDb, token);
  saveDemoDb(evaluated.db);
  return evaluated.response;
}

export function resetDemoDatabase(): MatchStatusResponse {
  const fresh = createInitialDemoDb();
  saveDemoDb(fresh);
  const slot1 = fresh.players[0].secret_token;
  localStorage.setItem(STORAGE_KEY_TOKEN, slot1);
  return evaluateDemoStatus(fresh, slot1).response;
}
