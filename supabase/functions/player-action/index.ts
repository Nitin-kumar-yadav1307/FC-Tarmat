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
  return { cycleDateIst, phase };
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

const ADMIN_ACTIONS = new Set([
  'generate_now',
  'reopen_poll',
  'reset_poll',
  'toggle_player_attendance',
  'get_magic_links',
]);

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

    const body = await req.json();
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: meRow } = await supabase
      .from('players')
      .select('id, name, is_admin')
      .eq('secret_token', token)
      .maybeSingle();

    if (!meRow) {
      return new Response(JSON.stringify({ error: 'Invalid player token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Strict server-side authorization for all admin-only actions
    if (ADMIN_ACTIONS.has(String(body.action)) && !meRow.is_admin) {
      return new Response(JSON.stringify({ error: 'Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const ist = getIstSchedule(Date.now());
    const { data: matchRow } = await supabase
      .from('match_state')
      .select('*')
      .eq('id', 1)
      .single();

    // Ensure lazy auto-reset before applying mutations
    let currentState = matchRow;
    if (currentState.cycle_date_ist !== ist.cycleDateIst) {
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
      currentState = resetRow;
    }

    if (body.action === 'set_name') {
      const nextName = String(body.name ?? '').trim().slice(0, 32);
      if (!nextName) {
        return new Response(JSON.stringify({ error: 'Name cannot be empty' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      await supabase.from('players').update({ name: nextName }).eq('id', meRow.id);
    } else if (body.action === 'set_attendance') {
      if (currentState.status === 'TEAMS_LOCKED') {
        return new Response(JSON.stringify({ error: 'Poll is locked until 6:00 PM IST' }), {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      if (!meRow.name) {
        return new Response(JSON.stringify({ error: 'Set your name before voting' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const currentIds: number[] = currentState.yes_player_ids || [];
      const nextIds = body.attending
        ? Array.from(new Set([...currentIds, meRow.id]))
        : currentIds.filter((id) => id !== meRow.id);
      await supabase.from('match_state').update({ yes_player_ids: nextIds }).eq('id', 1);
    } else if (body.action === 'set_dream_team') {
      // Editable 24/7. Only allow claimed players, exclude self, max 7, require 1 MVP if non-empty.
      const { data: claimedPlayers } = await supabase
        .from('players')
        .select('id')
        .not('name', 'is', null);
      const validIds = new Set((claimedPlayers || []).map((p) => p.id));
      const rawIds: number[] = Array.isArray(body.pickedPlayerIds) ? body.pickedPlayerIds : [];
      const sanitized = Array.from(
        new Set(rawIds.map(Number).filter((id) => id !== meRow.id && validIds.has(id)))
      ).slice(0, 7);

      let mvpId: number | null = null;
      if (sanitized.length > 0) {
        const candidateMvp = Number(body.mvpPlayerId);
        if (!Number.isInteger(candidateMvp) || !sanitized.includes(candidateMvp)) {
          return new Response(
            JSON.stringify({ error: 'Select 1 Captain / MVP from your picked teammates.' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        mvpId = candidateMvp;
      }

      await supabase.from('dream_teams').upsert({
        player_id: meRow.id,
        picked_player_ids: sanitized,
        mvp_player_id: mvpId,
        updated_at: new Date().toISOString(),
      });
    } else if (body.action === 'generate_now') {
      const [{ data: players }, { data: allDreams }] = await Promise.all([
        supabase.from('players').select('id, name').order('id'),
        supabase.from('dream_teams').select('player_id, picked_player_ids, mvp_player_id'),
      ]);

      const playerById = new Map((players || []).map((p) => [p.id, p]));
      const attendees = (currentState.yes_player_ids || [])
        .map((id: number) => playerById.get(id))
        .filter((p): p is { id: number; name: string | null } => Boolean(p))
        .map((p) => ({ id: p.id, name: p.name || `Player ${p.id}` }));

      const { teamA, teamB } = generateBalancedTeams(attendees, allDreams || []);

      await supabase
        .from('match_state')
        .update({
          status: 'TEAMS_LOCKED',
          manual_override: true,
          team_a: teamA,
          team_b: teamB,
        })
        .eq('id', 1);
    } else if (body.action === 'reopen_poll') {
      await supabase
        .from('match_state')
        .update({
          status: 'POLL_OPEN',
          manual_override: true,
        })
        .eq('id', 1);
    } else if (body.action === 'reset_poll') {
      await supabase
        .from('match_state')
        .update({
          status: 'POLL_OPEN',
          manual_override: ist.phase === 'TEAMS_LOCKED',
          yes_player_ids: [],
          team_a: [],
          team_b: [],
        })
        .eq('id', 1);
    } else if (body.action === 'toggle_player_attendance') {
      const targetId = Number(body.targetPlayerId);
      if (!Number.isInteger(targetId) || targetId < 1 || targetId > 15) {
        return new Response(JSON.stringify({ error: 'Invalid player ID' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data: targetRow } = await supabase
        .from('players')
        .select('id, name')
        .eq('id', targetId)
        .maybeSingle();
      if (!targetRow) {
        return new Response(JSON.stringify({ error: 'Player not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const currentIds: number[] = currentState.yes_player_ids || [];
      const isCurrentlyIn = currentIds.includes(targetId);
      const nextIds = isCurrentlyIn
        ? currentIds.filter((id) => id !== targetId)
        : Array.from(new Set([...currentIds, targetId]));
      await supabase.from('match_state').update({ yes_player_ids: nextIds }).eq('id', 1);
    } else if (body.action === 'get_magic_links') {
      const { data: allPlayers } = await supabase
        .from('players')
        .select('id, name, is_admin, secret_token')
        .order('id');
      const origin =
        req.headers.get('Origin') || Deno.env.get('APP_URL') || 'https://your-app.vercel.app';
      const links = (allPlayers || []).map((p) => ({
        id: p.id,
        name: p.name,
        is_admin: Boolean(p.is_admin),
        secret_token: p.secret_token,
        url: `${origin}/?key=${p.secret_token}`,
      }));
      return new Response(JSON.stringify({ links }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } else {
      return new Response(JSON.stringify({ error: 'Unknown action' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
