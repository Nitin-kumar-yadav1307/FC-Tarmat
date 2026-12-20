import { getIstSchedule } from '../lib/schedule';
import { generateBalancedTeams } from '../lib/teamBalancer';
import type {
  DemoTokenInfo,
  MatchPhase,
  MatchStatusResponse,
  PlayerMagicLink,
} from '../types/match';

export interface DemoDbState {
  players: { id: number; name: string | null; is_admin: boolean; secret_token: string }[];
  dreamTeams: {
    player_id: number;
    picked_player_ids: number[];
    mvp_player_id: number | null;
    updated_at: string;
  }[];
  matchState: {
    id: 1;
    cycle_date_ist: string;
    status: MatchPhase;
    manual_override: boolean;
    yes_player_ids: number[];
    team_a: string[];
    team_b: string[];
  };
  demoPhaseOverride: 'LIVE' | 'LOCKED_5PM';
}

export class DemoHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const DEMO_TOKENS = [
  'k9xM4pQ2vR8n',
  'w7Lt3bN6zJ5c',
  'h2Yf8dK4mP9q',
  'r6Vz1nX7sB3w',
  't4Gj9cH2kM5p',
  'p8Qd5wL3vN7x',
  'm3Rk7zF9bT2y',
  'n5Wc2jP8qX4v',
  'b8Hs6mK1dR9z',
  'f3Tn9vQ5pL2w',
  'y6Zp4xJ8cM7k',
  'd9Vb2rN5hK3q',
  'c7Xm5gT1wP8j',
  'z4Lq8kB3vF6n',
  'j2Np6yD9sR4m',
];

const SEED_NAMES: (string | null)[] = [
  'Aarav',
  'Rohan',
  'Vikram',
  'Kabir',
  'Dev',
  'Arjun',
  'Siddharth',
  'Nikhil',
  'Pranav',
  null,
  null,
  null,
  null,
  null,
  null,
];

const SEED_DREAM_TEAMS: Record<number, { picks: number[]; mvp: number | null }> = {
  1: { picks: [2, 3, 4, 5, 6, 7, 8], mvp: 3 },
  2: { picks: [1, 3, 4, 6, 7, 9], mvp: 1 },
  3: { picks: [1, 2, 5, 6, 8, 9], mvp: 1 },
  4: { picks: [1, 2, 3, 5, 7], mvp: 3 },
  5: { picks: [1, 3, 4, 6, 7], mvp: 1 },
  6: { picks: [1, 2, 3, 8, 9], mvp: 2 },
  7: { picks: [1, 2, 4, 5], mvp: 1 },
  8: { picks: [1, 3, 6, 9], mvp: 3 },
  9: { picks: [2, 3, 6, 8], mvp: 3 },
};

export function createInitialDemoDb(nowMs: number = Date.now()): DemoDbState {
  const ist = getIstSchedule(nowMs);
  const players = DEMO_TOKENS.map((secret_token, idx) => ({
    id: idx + 1,
    name: SEED_NAMES[idx] ?? null,
    is_admin: idx === 0, // Slot #1 is admin
    secret_token,
  }));

  const dreamTeams = players.map((p) => {
    const seed = SEED_DREAM_TEAMS[p.id];
    return {
      player_id: p.id,
      picked_player_ids: seed ? [...seed.picks] : [],
      mvp_player_id: seed ? seed.mvp : null,
      updated_at: new Date(nowMs).toISOString(),
    };
  });

  return {
    players,
    dreamTeams,
    matchState: {
      id: 1,
      cycle_date_ist: ist.cycleDateIst,
      status: 'POLL_OPEN',
      manual_override: false,
      yes_player_ids: [1, 2, 3, 4, 5, 6, 7],
      team_a: [],
      team_b: [],
    },
    demoPhaseOverride: 'LIVE',
  };
}

/**
 * Safely migrates any older v1 Demo DB persisted in localStorage so existing test data is preserved.
 */
export function migrateDemoDb(raw: DemoDbState): DemoDbState {
  return {
    ...raw,
    players: raw.players.map((p) => ({
      ...p,
      is_admin: typeof p.is_admin === 'boolean' ? p.is_admin : p.id === 1,
    })),
    dreamTeams: raw.dreamTeams.map((d) => {
      const picks = Array.isArray(d.picked_player_ids) ? d.picked_player_ids : [];
      const rawMvp =
        d.mvp_player_id !== undefined
          ? d.mvp_player_id
          : picks.length > 0
            ? SEED_DREAM_TEAMS[d.player_id]?.mvp ?? picks[0]
            : null;
      const validMvp = rawMvp != null && picks.includes(rawMvp) ? rawMvp : null;
      return {
        ...d,
        picked_player_ids: picks,
        mvp_player_id: validMvp,
      };
    }),
    matchState: {
      ...raw.matchState,
      manual_override: Boolean(raw.matchState.manual_override),
    },
  };
}

function getEffectiveNowMs(db: DemoDbState, realNowMs: number): number {
  if (db.demoPhaseOverride === 'LOCKED_5PM') {
    const ist = getIstSchedule(realNowMs);
    const [y, m, d] = ist.cycleDateIst.split('-').map(Number);
    const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
    return Date.UTC(y, m - 1, d, 17, 15, 0) - istOffsetMs;
  }
  return realNowMs;
}

function balanceCurrentAttendees(db: DemoDbState) {
  const playerById = new Map(db.players.map((p) => [p.id, p]));
  const attendees = db.matchState.yes_player_ids
    .map((id) => playerById.get(id))
    .filter((p): p is DemoDbState['players'][number] => Boolean(p))
    .map((p) => ({ id: p.id, name: p.name || `Player ${p.id}` }));
  return generateBalancedTeams(attendees, db.dreamTeams);
}

export function evaluateDemoStatus(
  db: DemoDbState,
  token: string,
  realNowMs: number = Date.now()
): { db: DemoDbState; response: MatchStatusResponse } {
  const meRow = db.players.find((p) => p.secret_token === token);
  if (!meRow) {
    throw new DemoHttpError('Invalid player token', 401);
  }

  const effectiveNow = getEffectiveNowMs(db, realNowMs);
  const ist = getIstSchedule(effectiveNow);
  let matchState = { ...db.matchState };

  if (matchState.cycle_date_ist !== ist.cycleDateIst) {
    matchState = {
      id: 1,
      cycle_date_ist: ist.cycleDateIst,
      status: 'POLL_OPEN',
      manual_override: false,
      yes_player_ids: [],
      team_a: [],
      team_b: [],
    };
  }

  if (
    ist.phase === 'TEAMS_LOCKED' &&
    matchState.status === 'POLL_OPEN' &&
    !matchState.manual_override
  ) {
    const balanced = balanceCurrentAttendees({ ...db, matchState });
    matchState = {
      ...matchState,
      status: 'TEAMS_LOCKED',
      team_a: balanced.teamA,
      team_b: balanced.teamB,
    };
  }

  const nextDb: DemoDbState = { ...db, matchState };
  const roster = nextDb.players.map((p) => ({ id: p.id, name: p.name }));
  const rosterById = new Map(roster.map((p) => [p.id, p]));
  const yesPlayers = matchState.yes_player_ids
    .map((id) => rosterById.get(id))
    .filter((p): p is { id: number; name: string | null } => Boolean(p));
  const myDream = nextDb.dreamTeams.find((d) => d.player_id === meRow.id);

  return {
    db: nextDb,
    response: {
      mode: 'demo',
      cycleDateIst: matchState.cycle_date_ist,
      status: matchState.status,
      serverNowMs: effectiveNow,
      nextTransitionMs: ist.nextTransitionMs,
      countdownLabel: matchState.status === 'POLL_OPEN' ? 'Teams lock in' : 'Next poll opens in',
      me: {
        id: meRow.id,
        name: meRow.name,
        is_admin: Boolean(meRow.is_admin),
        pickedPlayerIds: myDream ? [...myDream.picked_player_ids] : [],
        mvpPlayerId: myDream?.mvp_player_id ?? null,
      },
      roster,
      yesPlayers,
      teamA: [...matchState.team_a],
      teamB: [...matchState.team_b],
    },
  };
}

export type DemoActionInput =
  | { type: 'set_name'; name: string }
  | { type: 'set_attendance'; attending: boolean }
  | { type: 'set_dream_team'; pickedPlayerIds: number[]; mvpPlayerId: number | null }
  | { type: 'generate_now' }
  | { type: 'reopen_poll' }
  | { type: 'reset_poll' }
  | { type: 'toggle_player_attendance'; targetPlayerId: number };

const ADMIN_ACTION_TYPES = new Set([
  'generate_now',
  'reopen_poll',
  'reset_poll',
  'toggle_player_attendance',
]);

export function applyDemoAction(
  db: DemoDbState,
  token: string,
  action: DemoActionInput,
  realNowMs: number = Date.now()
): { db: DemoDbState; response: MatchStatusResponse } {
  const evaluated = evaluateDemoStatus(db, token, realNowMs);
  const currentDb = evaluated.db;
  const me = evaluated.response.me;

  if (ADMIN_ACTION_TYPES.has(action.type) && !me.is_admin) {
    throw new DemoHttpError('Admin access required', 403);
  }

  if (action.type === 'set_name') {
    const trimmed = action.name.trim().slice(0, 32);
    if (!trimmed) {
      throw new DemoHttpError('Please enter your name.', 400);
    }
    const nextPlayers = currentDb.players.map((p) =>
      p.id === me.id ? { ...p, name: trimmed } : p
    );
    return evaluateDemoStatus({ ...currentDb, players: nextPlayers }, token, realNowMs);
  }

  if (action.type === 'set_attendance') {
    if (currentDb.matchState.status === 'TEAMS_LOCKED') {
      throw new DemoHttpError('Poll is locked until 6:00 PM IST.', 409);
    }
    if (!me.name) {
      throw new DemoHttpError('Set your name before voting.', 400);
    }
    const currentYes = currentDb.matchState.yes_player_ids;
    const nextYes = action.attending
      ? Array.from(new Set([...currentYes, me.id]))
      : currentYes.filter((id) => id !== me.id);
    return evaluateDemoStatus(
      {
        ...currentDb,
        matchState: { ...currentDb.matchState, yes_player_ids: nextYes },
      },
      token,
      realNowMs
    );
  }

  if (action.type === 'set_dream_team') {
    const validClaimedIds = new Set(
      currentDb.players.filter((p) => Boolean(p.name)).map((p) => p.id)
    );
    const sanitized = Array.from(
      new Set(
        action.pickedPlayerIds
          .map(Number)
          .filter((id) => id !== me.id && validClaimedIds.has(id))
      )
    ).slice(0, 7);

    let mvpId: number | null = null;
    if (sanitized.length > 0) {
      if (action.mvpPlayerId == null || !sanitized.includes(action.mvpPlayerId)) {
        throw new DemoHttpError(
          'Select 1 Captain / MVP from your picked teammates before saving.',
          400
        );
      }
      mvpId = action.mvpPlayerId;
    }

    const nextDreamTeams = currentDb.dreamTeams.map((row) =>
      row.player_id === me.id
        ? {
            ...row,
            picked_player_ids: sanitized,
            mvp_player_id: mvpId,
            updated_at: new Date(realNowMs).toISOString(),
          }
        : row
    );

    return evaluateDemoStatus({ ...currentDb, dreamTeams: nextDreamTeams }, token, realNowMs);
  }

  if (action.type === 'generate_now') {
    const balanced = balanceCurrentAttendees(currentDb);
    return evaluateDemoStatus(
      {
        ...currentDb,
        matchState: {
          ...currentDb.matchState,
          status: 'TEAMS_LOCKED',
          manual_override: true,
          team_a: balanced.teamA,
          team_b: balanced.teamB,
        },
      },
      token,
      realNowMs
    );
  }

  if (action.type === 'reopen_poll') {
    return evaluateDemoStatus(
      {
        ...currentDb,
        matchState: {
          ...currentDb.matchState,
          status: 'POLL_OPEN',
          manual_override: true,
        },
      },
      token,
      realNowMs
    );
  }

  if (action.type === 'reset_poll') {
    const ist = getIstSchedule(getEffectiveNowMs(currentDb, realNowMs));
    return evaluateDemoStatus(
      {
        ...currentDb,
        matchState: {
          ...currentDb.matchState,
          status: 'POLL_OPEN',
          manual_override: ist.phase === 'TEAMS_LOCKED',
          yes_player_ids: [],
          team_a: [],
          team_b: [],
        },
      },
      token,
      realNowMs
    );
  }

  // toggle_player_attendance
  const target = currentDb.players.find((p) => p.id === action.targetPlayerId);
  if (!target) {
    throw new DemoHttpError('Player not found.', 404);
  }
  const currentYes = currentDb.matchState.yes_player_ids;
  const nextYes = currentYes.includes(target.id)
    ? currentYes.filter((id) => id !== target.id)
    : Array.from(new Set([...currentYes, target.id]));

  return evaluateDemoStatus(
    {
      ...currentDb,
      matchState: { ...currentDb.matchState, yes_player_ids: nextYes },
    },
    token,
    realNowMs
  );
}

export function getDemoAdminMagicLinks(
  db: DemoDbState,
  token: string,
  origin: string
): PlayerMagicLink[] {
  const me = db.players.find((p) => p.secret_token === token);
  if (!me) {
    throw new DemoHttpError('Invalid player token', 401);
  }
  if (!me.is_admin) {
    throw new DemoHttpError('Admin access required', 403);
  }
  return db.players.map((p) => ({
    id: p.id,
    name: p.name,
    is_admin: Boolean(p.is_admin),
    secret_token: p.secret_token,
    url: `${origin}/?key=${p.secret_token}`,
  }));
}

export function getDemoTokenList(db: DemoDbState): DemoTokenInfo[] {
  return db.players.map((p) => ({
    id: p.id,
    name: p.name,
    is_admin: Boolean(p.is_admin),
    secret_token: p.secret_token,
  }));
}
