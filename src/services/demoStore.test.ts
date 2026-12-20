import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDemoAction,
  createInitialDemoDb,
  DemoHttpError,
  evaluateDemoStatus,
  getDemoAdminMagicLinks,
} from './demoStore';

test('demoStore never leaks hidden weights, vote counts, or other players dream teams/MVPs', () => {
  const nowMs = Date.UTC(2026, 11, 18, 9, 0, 0);
  const db = createInitialDemoDb(nowMs);
  const token1 = db.players[0].secret_token;
  const { response } = evaluateDemoStatus(db, token1, nowMs);

  const serialized = JSON.stringify(response);
  assert.equal(serialized.includes('secret_token'), false);
  assert.equal(serialized.includes('weight'), false);
  assert.equal('dreamTeams' in response, false);
  assert.equal(response.me.id, 1);
  assert.equal(response.me.is_admin, true);
  assert.deepEqual(response.me.pickedPlayerIds, [2, 3, 4, 5, 6, 7, 8]);
  assert.equal(response.me.mvpPlayerId, 3);
});

test('non-admin player has is_admin=false and gets 403 on all admin actions', () => {
  const nowMs = Date.UTC(2026, 11, 18, 9, 0, 0);
  const db = createInitialDemoDb(nowMs);
  const token2 = db.players[1].secret_token;
  const { response } = evaluateDemoStatus(db, token2, nowMs);
  assert.equal(response.me.is_admin, false);

  const check403 = (fn: () => unknown) => {
    assert.throws(fn, (err: unknown) => err instanceof DemoHttpError && err.status === 403);
  };

  check403(() => applyDemoAction(db, token2, { type: 'generate_now' }, nowMs));
  check403(() => applyDemoAction(db, token2, { type: 'reopen_poll' }, nowMs));
  check403(() => applyDemoAction(db, token2, { type: 'reset_poll' }, nowMs));
  check403(() =>
    applyDemoAction(db, token2, { type: 'toggle_player_attendance', targetPlayerId: 9 }, nowMs)
  );
  check403(() => getDemoAdminMagicLinks(db, token2, 'https://turf15.app'));
});

test('unclaimed player sets name, votes Yes, and must pick 1 MVP from picked Dream Team', () => {
  const nowMs = Date.UTC(2026, 11, 18, 9, 0, 0);
  let db = createInitialDemoDb(nowMs);
  const slot10Token = db.players[9].secret_token;

  let res = evaluateDemoStatus(db, slot10Token, nowMs);
  assert.equal(res.response.me.name, null);

  res = applyDemoAction(res.db, slot10Token, { type: 'set_name', name: 'Nitin Yadav' }, nowMs);
  assert.equal(res.response.me.name, 'Nitin Yadav');

  res = applyDemoAction(res.db, slot10Token, { type: 'set_attendance', attending: true }, nowMs);
  assert.equal(res.response.yesPlayers.some((p) => p.id === 10 && p.name === 'Nitin Yadav'), true);

  // Missing MVP when picks are non-empty must fail with 400
  assert.throws(
    () =>
      applyDemoAction(
        res.db,
        slot10Token,
        { type: 'set_dream_team', pickedPlayerIds: [1, 2, 3], mvpPlayerId: null },
        nowMs
      ),
    (err: unknown) => err instanceof DemoHttpError && err.status === 400
  );

  // Valid save with MVP inside sanitized picked list
  res = applyDemoAction(
    res.db,
    slot10Token,
    { type: 'set_dream_team', pickedPlayerIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15], mvpPlayerId: 3 },
    nowMs
  );
  assert.equal(res.response.me.pickedPlayerIds.length, 7);
  assert.equal(res.response.me.pickedPlayerIds.includes(10), false);
  assert.equal(res.response.me.pickedPlayerIds.includes(15), false);
  assert.equal(res.response.me.mvpPlayerId, 3);
});

test('admin can generate_now, toggle attendance, reopen_poll without clearing votes, reset_poll, and fetch magic links', () => {
  const lockTimeMs = Date.UTC(2026, 11, 18, 11, 35, 0); // 17:05 IST
  let db = createInitialDemoDb(lockTimeMs);
  const adminToken = db.players[0].secret_token;

  // Toggle player 8 In
  let res = applyDemoAction(
    db,
    adminToken,
    { type: 'toggle_player_attendance', targetPlayerId: 8 },
    lockTimeMs
  );
  assert.equal(res.response.yesPlayers.length, 8);

  // Generate teams immediately
  res = applyDemoAction(res.db, adminToken, { type: 'generate_now' }, lockTimeMs);
  assert.equal(res.response.status, 'TEAMS_LOCKED');
  assert.equal(res.response.teamA.length + res.response.teamB.length, 8);

  // Reopen poll keeps yes_player_ids intact AND stays open even during 5-6 PM IST
  res = applyDemoAction(res.db, adminToken, { type: 'reopen_poll' }, lockTimeMs);
  assert.equal(res.response.status, 'POLL_OPEN');
  assert.equal(res.response.yesPlayers.length, 8);

  // Confirm subsequent get-status does NOT immediately re-lock
  res = evaluateDemoStatus(res.db, adminToken, lockTimeMs);
  assert.equal(res.response.status, 'POLL_OPEN');

  // Reset poll clears votes and teams
  res = applyDemoAction(res.db, adminToken, { type: 'reset_poll' }, lockTimeMs);
  assert.equal(res.response.status, 'POLL_OPEN');
  assert.equal(res.response.yesPlayers.length, 0);
  assert.equal(res.response.teamA.length, 0);
  assert.equal(res.response.teamB.length, 0);

  // Admin can fetch all 15 magic links
  const links = getDemoAdminMagicLinks(res.db, adminToken, 'https://turf15.app');
  assert.equal(links.length, 15);
  assert.equal(links[0].is_admin, true);
  assert.equal(links[0].url, `https://turf15.app/?key=${adminToken}`);
});

test('auto reset clears votes, locked teams, and manual_override at 6:00 PM IST', () => {
  const lockTimeMs = Date.UTC(2026, 11, 18, 11, 35, 0); // 17:05 IST
  const db = createInitialDemoDb(lockTimeMs);
  const token1 = db.players[0].secret_token;
  const locked = evaluateDemoStatus(db, token1, lockTimeMs);
  assert.equal(locked.response.status, 'TEAMS_LOCKED');

  const resetTimeMs = Date.UTC(2026, 11, 18, 12, 35, 0); // 18:05 IST
  const afterReset = evaluateDemoStatus(locked.db, token1, resetTimeMs);
  assert.equal(afterReset.response.status, 'POLL_OPEN');
  assert.equal(afterReset.response.cycleDateIst, '2026-12-19');
  assert.equal(afterReset.response.yesPlayers.length, 0);
  assert.equal(afterReset.response.teamA.length, 0);
  assert.equal(afterReset.response.teamB.length, 0);
  assert.equal(afterReset.db.matchState.manual_override, false);
});
