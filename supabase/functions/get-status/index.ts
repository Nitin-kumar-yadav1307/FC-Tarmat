import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

function buildCorsHeaders(req: Request) {
  const allowedOrigin = Deno.env.get('ALLOWED_ORIGIN')?.trim();
  const reqOrigin = req.headers.get('Origin') || '*';
  return {
    'Access-Control-Allow-Origin': allowedOrigin ? allowedOrigin : reqOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-player-token',
    'Vary': 'Origin',
  };
}

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function getIstSchedule(nowMs: number) {
  const shifted = new Date(nowMs + IST_OFFSET_MS);
  const istHour = shifted.getUTCHours();
  const midnightShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate()
  );
  const cycleBase = istHour >= 18 ? midnightShifted + DAY_MS : midnightShifted;
  const d = new Date(cycleBase);
  const cycleDateIst = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  const phase = istHour === 17 ? 'TEAMS_LOCKED' : 'POLL_OPEN';
  const targetHour = phase === 'POLL_OPEN' ? 17 : 18;
  const nextTransitionMs = cycleBase + targetHour * 60 * 60 * 1000 - IST_OFFSET_MS;
  const countdownLabel = phase === 'POLL_OPEN' ? 'Teams lock in' : 'Next poll opens in';
  return { cycleDateIst, phase, nextTransitionMs, countdownLabel };
}

function generateBalancedTeams(
  attendees: { id: number; name: string }[],
  dreamTeams: { player_id: number; picked_player_ids: number[]; mvp_player_id?: number | null }[]
) {
  const n = attendees.length;
  if (n < 2) return { teamA: [] as string[], teamB: [] as string[] };

  const weightMap = new Map<number, number>();
  let totalPicks = 0;

  for (const row of dreamTeams) {
    const unique = new Set((row.picked_player_ids || []).filter((id) => id !== row.player_id));
    for (const pid of unique) {
      totalPicks += 1;
      weightMap.set(pid, (weightMap.get(pid) ?? 0) + 1);
    }
    if (
      row.mvp_player_id != null &&
      row.mvp_player_id !== row.player_id &&
      unique.has(row.mvp_player_id)
    ) {
      weightMap.set(row.mvp_player_id, (weightMap.get(row.mvp_player_id) ?? 0) + 2);
    }
  }

  const weights = attendees.map((a) => (totalPicks === 0 ? 1 : weightMap.get(a.id) ?? 0));
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  const isOdd = n % 2 === 1;
  const targetSize = Math.floor(n / 2);
  const maxWeight = Math.max(...weights);

  const candidates: { mask: number; diff: number }[] = [];
  let minDiff = Infinity;

  function search(idx: number, count: number, mask: number, sumA: number, hasMax: boolean) {
    if (count === targetSize) {
      if (isOdd && !hasMax) return;
      const diff = Math.abs(sumA - (totalWeight - sumA));
      if (diff < minDiff) minDiff = diff;
      candidates.push({ mask, diff });
      return;
    }
    if (idx >= n || count + (n - idx) < targetSize) return;
    search(
      idx + 1,
      count + 1,
      mask | (1 << idx),
      sumA + weights[idx],
      hasMax || weights[idx] === maxWeight
    );
    if (isOdd || idx > 0) search(idx + 1, count, mask, sumA, hasMax);
  }

  search(0, 0, 0, 0, false);
  const nearOptimal = candidates.filter((c) => c.diff <= minDiff + 0.5);
  const picked = nearOptimal[Math.floor(Math.random() * nearOptimal.length)] ?? candidates[0];

  const groupOne: string[] = [];
  const groupTwo: string[] = [];
  for (let i = 0; i < n; i++) {
    if ((picked.mask & (1 << i)) !== 0) groupOne.push(attendees[i].name);
    else groupTwo.push(attendees[i].name);
  }

  const flip = !isOdd && Math.random() < 0.5;
  return { teamA: flip ? groupTwo : groupOne, teamB: flip ? groupOne : groupTwo };
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req);
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const token = req.headers.get('x-player-token')?.trim();
    if (!token) {
      return new Response(JSON.stringify({ error: 'Missing player token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: meRow, error: meErr } = await supabase
      .from('players')
      .select('id, name, is_admin')
      .eq('secret_token', token)
      .maybeSingle();

    if (meErr || !meRow) {
      return new Response(JSON.stringify({ error: 'Invalid player token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const nowMs = Date.now();
    const ist = getIstSchedule(nowMs);

    const [{ data: players }, { data: matchRow }, { data: myDream }] = await Promise.all([
      supabase.from('players').select('id, name').order('id'),
      supabase.from('match_state').select('*').eq('id', 1).single(),
      supabase
        .from('dream_teams')
        .select('picked_player_ids, mvp_player_id')
        .eq('player_id', meRow.id)
        .maybeSingle(),
    ]);

    let state = matchRow;

    // 1. Auto-reset at or after 6:00 PM IST when cycle_date_ist rolls over
    if (state.cycle_date_ist !== ist.cycleDateIst) {
      const { data: resetRow } = await supabase
        .from('match_state')
        .update({
          cycle_date_ist: ist.cycleDateIst,
          status: 'POLL_OPEN',
          manual_override: false,
          yes_player_ids: [],
          team_a: [],
          team_b: [],
        })
        .eq('id', 1)
        .select('*')
        .single();
      state = resetRow;
    }

    // 2. Lazy lock & generate balanced teams at or after 5:00 PM IST (unless admin manually reopened)
    if (ist.phase === 'TEAMS_LOCKED' && state.status === 'POLL_OPEN' && !state.manual_override) {
      const { data: allDreams } = await supabase
        .from('dream_teams')
        .select('player_id, picked_player_ids, mvp_player_id');

      const playerById = new Map((players || []).map((p) => [p.id, p]));
      const attendees = (state.yes_player_ids || [])
        .map((id: number) => playerById.get(id))
        .filter((p): p is { id: number; name: string | null } => Boolean(p))
        .map((p) => ({ id: p.id, name: p.name || `Player ${p.id}` }));

      const { teamA, teamB } = generateBalancedTeams(attendees, allDreams || []);

      const { data: lockedRow } = await supabase
        .from('match_state')
        .update({
          status: 'TEAMS_LOCKED',
          team_a: teamA,
          team_b: teamB,
        })
        .eq('id', 1)
        .select('*')
        .single();
      state = lockedRow;
    }

    const roster = (players || []).map((p) => ({ id: p.id, name: p.name }));
    const rosterById = new Map(roster.map((p) => [p.id, p]));
    const yesPlayers = (state.yes_player_ids || [])
      .map((id: number) => rosterById.get(id))
      .filter(Boolean);

    return new Response(
      JSON.stringify({
        mode: 'supabase',
        cycleDateIst: state.cycle_date_ist,
        status: state.status,
        serverNowMs: nowMs,
        nextTransitionMs: ist.nextTransitionMs,
        countdownLabel: state.status === 'POLL_OPEN' ? 'Teams lock in' : 'Next poll opens in',
        me: {
          id: meRow.id,
          name: meRow.name,
          is_admin: Boolean(meRow.is_admin),
          pickedPlayerIds: myDream?.picked_player_ids || [],
          mvpPlayerId: myDream?.mvp_player_id ?? null,
        },
        roster,
        yesPlayers,
        teamA: state.team_a || [],
        teamB: state.team_b || [],
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
