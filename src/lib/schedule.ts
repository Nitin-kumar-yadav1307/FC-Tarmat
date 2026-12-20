import type { MatchPhase } from '../types/match';

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface IstScheduleSnapshot {
  cycleDateIst: string;
  phase: MatchPhase;
  nextTransitionMs: number;
  countdownLabel: string;
  istHour: number;
  istMinute: number;
  istSecond: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatYmdFromUtcDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/**
 * Computes IST (UTC+5:30) wall-clock state for lazy evaluation:
 * - 18:00 IST -> 17:00 IST (next day): POLL_OPEN
 * - 17:00 IST -> 18:00 IST: TEAMS_LOCKED
 * - 18:00 IST: AUTO_RESET (new cycleDateIst begins)
 */
export function getIstSchedule(nowMs: number = Date.now()): IstScheduleSnapshot {
  const istShifted = new Date(nowMs + IST_OFFSET_MS);
  const istHour = istShifted.getUTCHours();
  const istMinute = istShifted.getUTCMinutes();
  const istSecond = istShifted.getUTCSeconds();

  const istMidnightUtcMs = Date.UTC(
    istShifted.getUTCFullYear(),
    istShifted.getUTCMonth(),
    istShifted.getUTCDate(),
    0,
    0,
    0,
    0
  );

  // Cycle belongs to the matchday date on which the 17:00 IST lock occurs.
  // If >= 18:00 IST, we are in tomorrow's matchday cycle.
  const cycleDayBaseShiftedMs = istHour >= 18 ? istMidnightUtcMs + DAY_MS : istMidnightUtcMs;
  const cycleDateIst = formatYmdFromUtcDate(new Date(cycleDayBaseShiftedMs));

  const phase: MatchPhase = istHour === 17 ? 'TEAMS_LOCKED' : 'POLL_OPEN';

  // Target transition in IST-shifted epoch, then subtract IST_OFFSET_MS to get real UTC epoch ms.
  const targetHour = phase === 'POLL_OPEN' ? 17 : 18;
  const nextTransitionShiftedMs = cycleDayBaseShiftedMs + targetHour * 60 * 60 * 1000;
  const nextTransitionMs = nextTransitionShiftedMs - IST_OFFSET_MS;

  const countdownLabel =
    phase === 'POLL_OPEN' ? 'Teams lock in' : 'Next poll opens in';

  return {
    cycleDateIst,
    phase,
    nextTransitionMs,
    countdownLabel,
    istHour,
    istMinute,
    istSecond,
  };
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

export function formatIstCycleLabel(cycleDateIst: string): string {
  const parts = cycleDateIst.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return cycleDateIst;
  const [year, month, day] = parts;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}
