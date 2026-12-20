import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHiddenWeights, generateBalancedTeams } from './teamBalancer';

test('computeHiddenWeights defaults all weights to 1 when no dream teams exist', () => {
  const weights = computeHiddenWeights([1, 2, 3, 4], [
    { player_id: 1, picked_player_ids: [], mvp_player_id: null },
    { player_id: 2, picked_player_ids: [], mvp_player_id: null },
  ]);
  assert.equal(weights.get(1), 1);
  assert.equal(weights.get(2), 1);
  assert.equal(weights.get(3), 1);
  assert.equal(weights.get(4), 1);
});

test('computeHiddenWeights applies +2 MVP bonus per mvp_player_id selection', () => {
  const weights = computeHiddenWeights([1, 2, 3], [
    { player_id: 4, picked_player_ids: [1, 2], mvp_player_id: 2 },
    { player_id: 5, picked_player_ids: [1, 2], mvp_player_id: 2 },
    { player_id: 6, picked_player_ids: [1, 3], mvp_player_id: 99 }, // invalid mvp not in picks ignored
  ]);
  // Player 1: 3 base + 0 mvp = 3
  // Player 2: 2 base + 4 mvp = 6
  // Player 3: 1 base + 0 mvp = 1
  assert.equal(weights.get(1), 3);
  assert.equal(weights.get(2), 6);
  assert.equal(weights.get(3), 1);
});

test('generateBalancedTeams returns enoughPlayers=false when fewer than 2 attendees', () => {
  const res = generateBalancedTeams([{ id: 1, name: 'Aarav' }], []);
  assert.equal(res.enoughPlayers, false);
  assert.deepEqual(res.teamA, []);
  assert.deepEqual(res.teamB, []);
});

test('even N splits into N/2 vs N/2 with minimum final_weight difference', () => {
  const attendees = [
    { id: 1, name: 'Ace' },    // base 4, mvp 1 -> final 6
    { id: 2, name: 'Vikram' }, // base 4, mvp 1 -> final 6
    { id: 3, name: 'Rohan' },  // base 1 -> final 1
    { id: 4, name: 'Karan' },  // base 1 -> final 1
  ];
  const dreamTeams = [
    { player_id: 5, picked_player_ids: [1, 2, 3], mvp_player_id: 1 },
    { player_id: 6, picked_player_ids: [1, 2, 4], mvp_player_id: 2 },
    { player_id: 7, picked_player_ids: [1, 2], mvp_player_id: null },
    { player_id: 8, picked_player_ids: [1, 2], mvp_player_id: null },
  ];

  const res = generateBalancedTeams(attendees, dreamTeams, () => 0);
  assert.equal(res.enoughPlayers, true);
  assert.equal(res.teamA.length, 2);
  assert.equal(res.teamB.length, 2);
  assert.equal(res.scoreDiff, 0);
  const aceInA = res.teamA.includes('Ace');
  const vikramInA = res.teamA.includes('Vikram');
  assert.notEqual(aceInA, vikramInA);
});

test('odd N uses MVP tie-breaker to place highest final_weight player on Smaller Team', () => {
  const attendees = [
    { id: 1, name: 'Popular' }, // base 3, mvp 0 -> final 3
    { id: 2, name: 'Captain' }, // base 2, mvp 2 -> final 6 (highest via MVP bonus!)
    { id: 3, name: 'P3' },      // base 2 -> final 2
    { id: 4, name: 'P4' },      // base 1 -> final 1
    { id: 5, name: 'P5' },      // base 1 -> final 1
  ];
  const dreamTeams = [
    { player_id: 6, picked_player_ids: [1, 2, 3], mvp_player_id: 2 },
    { player_id: 7, picked_player_ids: [1, 2, 4], mvp_player_id: 2 },
    { player_id: 8, picked_player_ids: [1, 3, 5], mvp_player_id: null },
  ];

  const res = generateBalancedTeams(attendees, dreamTeams, () => 0);
  assert.equal(res.enoughPlayers, true);
  assert.equal(res.teamA.length, 2); // Smaller Team
  assert.equal(res.teamB.length, 3); // Larger Team
  assert.equal(res.teamA.includes('Captain'), true);
});
