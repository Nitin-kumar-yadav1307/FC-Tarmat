import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCountdown, getIstSchedule } from './schedule';

test('getIstSchedule handles POLL_OPEN before 17:00 IST on same day', () => {
  // 2026-12-18 16:30:00 IST = 2026-12-18 11:00:00 UTC
  const nowMs = Date.UTC(2026, 11, 18, 11, 0, 0);
  const snap = getIstSchedule(nowMs);
  assert.equal(snap.istHour, 16);
  assert.equal(snap.istMinute, 30);
  assert.equal(snap.cycleDateIst, '2026-12-18');
  assert.equal(snap.phase, 'POLL_OPEN');
  assert.equal(snap.countdownLabel, 'Teams lock in');
  // 30 minutes remaining until 17:00 IST
  assert.equal(formatCountdown(snap.nextTransitionMs - nowMs), '00:30:00');
});

test('getIstSchedule handles TEAMS_LOCKED between 17:00 and 18:00 IST', () => {
  // 2026-12-18 17:15:00 IST = 2026-12-18 11:45:00 UTC
  const nowMs = Date.UTC(2026, 11, 18, 11, 45, 0);
  const snap = getIstSchedule(nowMs);
  assert.equal(snap.istHour, 17);
  assert.equal(snap.cycleDateIst, '2026-12-18');
  assert.equal(snap.phase, 'TEAMS_LOCKED');
  assert.equal(snap.countdownLabel, 'Next poll opens in');
  assert.equal(formatCountdown(snap.nextTransitionMs - nowMs), '00:45:00');
});

test('getIstSchedule rolls over to next matchday cycle at 18:00 IST', () => {
  // 2026-12-18 18:00:00 IST = 2026-12-18 12:30:00 UTC
  const nowMs = Date.UTC(2026, 11, 18, 12, 30, 0);
  const snap = getIstSchedule(nowMs);
  assert.equal(snap.istHour, 18);
  assert.equal(snap.cycleDateIst, '2026-12-19');
  assert.equal(snap.phase, 'POLL_OPEN');
  assert.equal(snap.countdownLabel, 'Teams lock in');
  // 23 hours until next day 17:00 IST
  assert.equal(formatCountdown(snap.nextTransitionMs - nowMs), '23:00:00');
});
