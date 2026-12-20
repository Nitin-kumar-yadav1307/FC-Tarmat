export interface WeightedAttendee {
  id: number;
  name: string;
}

export interface DreamTeamRow {
  player_id: number;
  picked_player_ids: number[];
  mvp_player_id?: number | null;
}

export interface BalancedTeamsResult {
  enoughPlayers: boolean;
  teamA: string[];
  teamB: string[];
  scoreDiff: number;
}

/**
 * Computes hidden final weights strictly for server-side (or Demo Mode internal) team balancing.
 * Never expose these weights or MVP counts to the client UI.
 *
 * - base_weight = total times player appears in picked_player_ids across all saved Dream Teams
 * - mvp_bonus   = 2 * (total times player is selected as mvp_player_id)
 * - final_weight = base_weight + mvp_bonus (defaults to 1 if no Dream Teams are saved yet)
 */
export function computeHiddenWeights(
  playerIds: number[],
  dreamTeams: DreamTeamRow[]
): Map<number, number> {
  const weights = new Map<number, number>();
  for (const id of playerIds) {
    weights.set(id, 0);
  }

  let totalPicks = 0;
  for (const row of dreamTeams) {
    const uniquePicks = new Set(
      (row.picked_player_ids || []).filter((pid) => pid !== row.player_id)
    );
    for (const pid of uniquePicks) {
      totalPicks += 1;
      weights.set(pid, (weights.get(pid) ?? 0) + 1);
    }

    if (
      row.mvp_player_id != null &&
      row.mvp_player_id !== row.player_id &&
      uniquePicks.has(row.mvp_player_id)
    ) {
      weights.set(row.mvp_player_id, (weights.get(row.mvp_player_id) ?? 0) + 2);
    }
  }

  // Default every player's weight to 1 if no Dream Teams are saved yet.
  if (totalPicks === 0) {
    for (const id of playerIds) {
      weights.set(id, 1);
    }
  }

  return weights;
}

/**
 * Evaluates all valid 2-team splits for N <= 15 attendees using final_weight:
 * - If N < 2: not enough players.
 * - If N is even: N/2 vs N/2 minimizing |Sum(A) - Sum(B)|.
 * - If N is odd: floor(N/2) (Smaller) vs ceil(N/2) (Larger), with hard constraint
 *   that the player with the highest final_weight among today's attendees MUST be on
 *   the Smaller Team, minimizing |Sum(A) - Sum(B)|.
 * - Picks randomly among all splits within 0.5 of the minimum score difference.
 */
export function generateBalancedTeams(
  attendees: WeightedAttendee[],
  dreamTeams: DreamTeamRow[],
  rng: () => number = Math.random
): BalancedTeamsResult {
  const n = attendees.length;
  if (n < 2) {
    return {
      enoughPlayers: false,
      teamA: [],
      teamB: [],
      scoreDiff: 0,
    };
  }

  const attendeeIds = attendees.map((a) => a.id);
  const allKnownIds = Array.from(
    new Set([
      ...attendeeIds,
      ...dreamTeams.map((d) => d.player_id),
      ...dreamTeams.flatMap((d) => d.picked_player_ids || []),
      ...dreamTeams
        .map((d) => d.mvp_player_id)
        .filter((id): id is number => typeof id === 'number'),
    ])
  );
  const weightMap = computeHiddenWeights(allKnownIds, dreamTeams);
  const weights = attendees.map((a) => weightMap.get(a.id) ?? 1);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  const isOdd = n % 2 === 1;
  const targetSize = Math.floor(n / 2);
  const maxAttendeeWeight = Math.max(...weights);

  interface CandidateSplit {
    mask: number;
    diff: number;
  }

  const candidates: CandidateSplit[] = [];
  let minDiff = Infinity;

  function search(
    idx: number,
    chosenCount: number,
    mask: number,
    sumA: number,
    hasMaxOnSmaller: boolean
  ) {
    if (chosenCount === targetSize) {
      if (isOdd && !hasMaxOnSmaller) return;
      const sumB = totalWeight - sumA;
      const diff = Math.abs(sumA - sumB);
      if (diff < minDiff) {
        minDiff = diff;
      }
      candidates.push({ mask, diff });
      return;
    }

    if (idx >= n) return;
    if (chosenCount + (n - idx) < targetSize) return;

    search(
      idx + 1,
      chosenCount + 1,
      mask | (1 << idx),
      sumA + weights[idx],
      hasMaxOnSmaller || weights[idx] === maxAttendeeWeight
    );

    if (isOdd || idx > 0) {
      search(idx + 1, chosenCount, mask, sumA, hasMaxOnSmaller);
    }
  }

  search(0, 0, 0, 0, false);

  const nearOptimal = candidates.filter((c) => c.diff <= minDiff + 0.5);
  const chosen = nearOptimal[Math.floor(rng() * nearOptimal.length)] ?? candidates[0];

  const groupOne: string[] = [];
  const groupTwo: string[] = [];
  for (let i = 0; i < n; i++) {
    if ((chosen.mask & (1 << i)) !== 0) {
      groupOne.push(attendees[i].name);
    } else {
      groupTwo.push(attendees[i].name);
    }
  }

  // For even N, randomly assign which half is Team A vs Team B for variety
  const flipLabels = !isOdd && rng() < 0.5;
  return {
    enoughPlayers: true,
    teamA: flipLabels ? groupTwo : groupOne,
    teamB: flipLabels ? groupOne : groupTwo,
    scoreDiff: chosen.diff,
  };
}
