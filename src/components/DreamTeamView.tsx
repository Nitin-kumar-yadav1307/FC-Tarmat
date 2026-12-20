import { useEffect, useState } from 'react';
import { Check, Crown, Info, Save, ShieldCheck } from 'lucide-react';
import type { MatchStatusResponse } from '../types/match';

interface DreamTeamViewProps {
  statusData: MatchStatusResponse;
  mutating: boolean;
  onUpdatePicks: (pickedIds: number[], mvpPlayerId: number | null) => Promise<void>;
}

const MAX_PICKS = 7;

function sameSet(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((id) => setA.has(id));
}

export function DreamTeamView({
  statusData,
  mutating,
  onUpdatePicks,
}: DreamTeamViewProps) {
  const [draftPicks, setDraftPicks] = useState<number[]>(() => [...statusData.me.pickedPlayerIds]);
  const [draftMvp, setDraftMvp] = useState<number | null>(() => statusData.me.mvpPlayerId);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  // Sync draft when server state or active player changes
  useEffect(() => {
    setDraftPicks([...statusData.me.pickedPlayerIds]);
    setDraftMvp(statusData.me.mvpPlayerId);
    setValidationError(null);
  }, [statusData.me.id, statusData.me.pickedPlayerIds, statusData.me.mvpPlayerId]);

  const pickedSet = new Set(draftPicks);
  const claimedPeers = statusData.roster.filter(
    (p) => p.id !== statusData.me.id && Boolean(p.name)
  );
  const unclaimedCount = statusData.roster.filter(
    (p) => p.id !== statusData.me.id && !p.name
  ).length;
  const isAtLimit = pickedSet.size >= MAX_PICKS;
  const isLockedToday = statusData.status === 'TEAMS_LOCKED';
  const mvpMissing = draftPicks.length > 0 && draftMvp === null;

  const isDirty =
    !sameSet(draftPicks, statusData.me.pickedPlayerIds) ||
    draftMvp !== statusData.me.mvpPlayerId;

  const mvpPlayerName =
    draftMvp != null
      ? claimedPeers.find((p) => p.id === draftMvp)?.name ?? null
      : null;

  const togglePlayer = (targetId: number) => {
    setJustSaved(false);
    setValidationError(null);
    if (pickedSet.has(targetId)) {
      const nextPicks = draftPicks.filter((id) => id !== targetId);
      setDraftPicks(nextPicks);
      // Clear MVP if the player unchecks their current Captain / MVP
      if (draftMvp === targetId) {
        setDraftMvp(null);
      }
    } else {
      if (draftPicks.length >= MAX_PICKS) return;
      setDraftPicks([...draftPicks, targetId]);
    }
  };

  const selectMvp = (targetId: number) => {
    if (!pickedSet.has(targetId)) return;
    setJustSaved(false);
    setValidationError(null);
    setDraftMvp(targetId);
  };

  const handleSave = async () => {
    if (draftPicks.length > 0 && draftMvp === null) {
      setValidationError('Pick 1 Captain / MVP by tapping the crown icon next to a selected teammate.');
      return;
    }
    setValidationError(null);
    await onUpdatePicks(draftPicks, draftPicks.length === 0 ? null : draftMvp);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2200);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">
            Private Squad · Editable 24/7
          </p>
          <span className="font-mono-tabular text-sm font-bold text-slate-900">
            {pickedSet.size} / {MAX_PICKS} picked
          </span>
        </div>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
          Your Dream Team
        </h1>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Pick up to {MAX_PICKS} teammates, then tap the crown next to 1 player to name your Captain / MVP before saving.
        </p>

        <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Crown
              className={`h-4 w-4 shrink-0 ${mvpPlayerName ? 'text-amber-500 fill-amber-400' : 'text-slate-400'}`}
              aria-hidden="true"
            />
            <span className="truncate">
              {mvpPlayerName ? (
                <>
                  Captain / MVP: <strong className="font-semibold text-slate-900">{mvpPlayerName}</strong>
                </>
              ) : draftPicks.length > 0 ? (
                <span className="text-amber-800 font-semibold">Tap a crown to pick your MVP</span>
              ) : (
                <span>No MVP selected yet</span>
              )}
            </span>
          </div>
          <span className="font-mono-tabular text-[11px] font-semibold text-slate-500 shrink-0">
            {draftMvp != null ? '1 / 1' : '0 / 1'}
          </span>
        </div>

        {validationError && (
          <p className="mt-3 text-xs font-semibold text-rose-600" role="alert">
            {validationError}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            disabled={mutating || mvpMissing || (!isDirty && !justSaved)}
            onClick={() => void handleSave()}
            className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
              justSaved && !isDirty
                ? 'bg-emerald-50 text-emerald-800'
                : mvpMissing || !isDirty || mutating
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {justSaved && !isDirty ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Dream Team Saved</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>{mutating ? 'Saving...' : 'Save Dream Team'}</span>
              </>
            )}
          </button>
          {mvpMissing && (
            <p className="text-[11px] text-amber-800 text-center font-medium">
              Select 1 Captain / MVP from your picked teammates to enable saving.
            </p>
          )}
        </div>

        {isLockedToday && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-amber-50 p-3.5 text-xs text-amber-900">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span>
              Today&apos;s teams are locked. Any edits saved now automatically apply to tomorrow&apos;s match.
            </span>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>
            Only you can view your picks and Captain. Vote counts, MVP counts, and weights stay hidden.
          </span>
        </div>
      </section>

      <section className="lg:col-span-7 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <h2 className="text-base font-bold text-slate-900">
            Claimed Players ({claimedPeers.length})
          </h2>
          {unclaimedCount > 0 && (
            <span className="text-xs text-slate-500">
              {unclaimedCount} unclaimed {unclaimedCount === 1 ? 'slot' : 'slots'} hidden
            </span>
          )}
        </div>

        {claimedPeers.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-slate-700">No teammates have claimed their names yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Once your friends open their magic links and set their names, they will appear here.
            </p>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="dream-team-roster">
            {claimedPeers.map((player) => {
              const selected = pickedSet.has(player.id);
              const isMvp = selected && draftMvp === player.id;
              const disabled = mutating || (!selected && isAtLimit);

              return (
                <div
                  key={player.id}
                  className={`min-h-[52px] flex items-center rounded-xl transition-colors ${
                    selected
                      ? isMvp
                        ? 'bg-amber-50/90 text-slate-900'
                        : 'bg-emerald-50 text-emerald-950'
                      : disabled
                        ? 'bg-slate-50/70 text-slate-400'
                        : 'bg-slate-100/75 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => togglePlayer(player.id)}
                    aria-pressed={selected}
                    className={`flex-1 min-h-[52px] flex items-center gap-3 px-3.5 py-3 text-left rounded-l-xl focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                      disabled ? 'cursor-not-allowed' : ''
                    } ${selected ? '' : 'rounded-r-xl'}`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        selected
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-semibold truncate">{player.name}</span>
                  </button>

                  {selected && (
                    <button
                      type="button"
                      disabled={mutating}
                      onClick={() => selectMvp(player.id)}
                      aria-label={
                        isMvp
                          ? `${player.name} is your Captain / MVP`
                          : `Set ${player.name} as Captain / MVP`
                      }
                      aria-pressed={isMvp}
                      title={isMvp ? 'Captain / MVP' : 'Set as Captain / MVP'}
                      className={`min-h-[44px] min-w-[44px] mr-1 flex items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-amber-500 ${
                        isMvp
                          ? 'text-amber-600 bg-amber-100/90'
                          : 'text-slate-400 hover:text-amber-600 hover:bg-white/70'
                      }`}
                    >
                      <Crown
                        className={`h-4 w-4 ${isMvp ? 'fill-amber-500' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
