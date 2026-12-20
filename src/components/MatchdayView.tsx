import { useEffect, useState } from 'react';
import { Check, Clock, Lock, Share2, Users, X } from 'lucide-react';
import { formatCountdown, formatIstCycleLabel } from '../lib/schedule';
import { buildWhatsAppShareUrl } from '../lib/whatsapp';
import type { MatchStatusResponse } from '../types/match';

interface MatchdayViewProps {
  statusData: MatchStatusResponse;
  mutating: boolean;
  onVote: (attending: boolean) => Promise<void>;
  onOpenDreamTeam: () => void;
  onRefresh: () => Promise<void>;
}

export function MatchdayView({
  statusData,
  mutating,
  onVote,
  onOpenDreamTeam,
  onRefresh,
}: MatchdayViewProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, statusData.nextTransitionMs - statusData.serverNowMs)
  );

  // Sync local countdown with server clock snapshot
  useEffect(() => {
    const capturedAt = Date.now();
    const initialRemaining = Math.max(0, statusData.nextTransitionMs - statusData.serverNowMs);
    setRemainingMs(initialRemaining);

    let triggeredTransition = false;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - capturedAt;
      const next = Math.max(0, initialRemaining - elapsed);
      setRemainingMs(next);

      if (next === 0 && !triggeredTransition) {
        triggeredTransition = true;
        void onRefresh();
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [statusData.nextTransitionMs, statusData.serverNowMs, statusData.status, onRefresh]);

  const isAttending = statusData.yesPlayers.some((p) => p.id === statusData.me.id);
  const isLocked = statusData.status === 'TEAMS_LOCKED';
  const totalPlaying = statusData.yesPlayers.length;
  const cycleLabel = formatIstCycleLabel(statusData.cycleDateIst);
  const hasGeneratedTeams = statusData.teamA.length > 0 && statusData.teamB.length > 0;
  const whatsappUrl = hasGeneratedTeams
    ? buildWhatsAppShareUrl(statusData.cycleDateIst, statusData.teamA, statusData.teamB)
    : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Primary Column: Poll Action or Locked Matchups */}
      <div className="lg:col-span-7 space-y-6">
        <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-medium text-slate-500">
              <span>{cycleLabel}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span>{isLocked ? 'Teams Locked' : 'Poll Open'}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span className="font-mono-tabular">{totalPlaying} of 15 in</span>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{statusData.countdownLabel}</span>
              <span className="font-mono-tabular font-semibold text-slate-900">
                {formatCountdown(remainingMs)}
              </span>
            </div>
          </div>

          {!isLocked ? (
            <>
              <div className="mt-5">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
                  Are you playing today?
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  Tap once to lock in your spot before 5:00 PM IST. Teams auto-balance at lock time.
                </p>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3" role="group" aria-label="Daily attendance vote">
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => onVote(true)}
                  aria-pressed={isAttending}
                  className={`min-h-[56px] flex items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-base font-semibold transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    isAttending
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">Yes, I&apos;m In</span>
                </button>

                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => onVote(false)}
                  aria-pressed={!isAttending}
                  className={`min-h-[56px] flex items-center justify-center gap-2.5 rounded-xl px-5 py-3.5 text-base font-semibold transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                    !isAttending
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <X className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">No, Sitting Out</span>
                </button>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-4 text-xs text-slate-500">
                <span>
                  Your status:{' '}
                  <strong className="font-semibold text-slate-800">
                    {isAttending ? 'Playing today' : 'Not playing'}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={onOpenDreamTeam}
                  className="font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0"
                >
                  Edit Dream Team ({statusData.me.pickedPlayerIds.length}/7)
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="mt-4 flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
                    Today&apos;s Balanced Lineups
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Locked at 5:00 PM IST · Next poll opens at 6:00 PM IST
                  </p>
                </div>
              </div>

              {hasGeneratedTeams ? (
                <>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="rounded-xl bg-emerald-50/80 p-3.5 sm:p-4">
                      <div className="flex items-center justify-between border-b border-emerald-200/60 pb-2">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900">Team A</h2>
                        <span className="font-mono-tabular text-xs font-semibold text-emerald-800">
                          {statusData.teamA.length} players
                        </span>
                      </div>
                      <ol className="mt-2.5 space-y-1.5">
                        {statusData.teamA.map((playerName, idx) => (
                          <li
                            key={`${playerName}-${idx}`}
                            className="flex items-center gap-2.5 text-sm font-medium text-slate-800"
                          >
                            <span className="font-mono-tabular text-xs text-slate-400 w-4">
                              {idx + 1}.
                            </span>
                            <span className="truncate">{playerName}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="rounded-xl bg-slate-100/80 p-3.5 sm:p-4">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900">Team B</h2>
                        <span className="font-mono-tabular text-xs font-semibold text-slate-700">
                          {statusData.teamB.length} players
                        </span>
                      </div>
                      <ol className="mt-2.5 space-y-1.5">
                        {statusData.teamB.map((playerName, idx) => (
                          <li
                            key={`${playerName}-${idx}`}
                            className="flex items-center gap-2.5 text-sm font-medium text-slate-800"
                          >
                            <span className="font-mono-tabular text-xs text-slate-400 w-4">
                              {idx + 1}.
                            </span>
                            <span className="truncate">{playerName}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>Share to WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={onOpenDreamTeam}
                      className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-200/70"
                    >
                      Edit Dream Team for Tomorrow
                    </button>
                  </div>
                </>
              ) : (
                <div className="mt-5 rounded-xl bg-slate-50 p-6 text-center">
                  <p className="text-base font-bold text-slate-900">Not enough players today</p>
                  <p className="mt-1 text-sm text-slate-600">
                    At least 2 Yes votes are needed before 5:00 PM IST to generate Team A and Team B.
                  </p>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Secondary Column: Live Attendance List */}
      <aside className="lg:col-span-5 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Playing Today</h2>
          </div>
          <span className="font-mono-tabular text-sm font-bold text-emerald-700">
            {totalPlaying} / 15
          </span>
        </div>

        {totalPlaying === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-slate-700">No one has voted Yes yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Be the first to kick off today&apos;s matchday list.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 mt-1" data-testid="yes-voters-list">
            {statusData.yesPlayers.map((player, index) => {
              const isMe = player.id === statusData.me.id;
              return (
                <li
                  key={player.id}
                  className="flex items-center justify-between py-3 min-h-[44px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-tabular text-xs font-medium text-slate-400 w-5 shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {player.name || `Player ${player.id}`}
                    </span>
                  </div>
                  {isMe && (
                    <span className="text-xs font-semibold text-emerald-700 shrink-0">You</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
