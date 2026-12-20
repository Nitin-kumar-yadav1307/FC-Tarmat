import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  RotateCcw,
  Shuffle,
  Trash2,
  Unlock,
  Users,
} from 'lucide-react';
import { formatIstCycleLabel } from '../lib/schedule';
import type { MatchStatusResponse, PlayerMagicLink } from '../types/match';

interface AdminDashboardViewProps {
  statusData: MatchStatusResponse;
  mutating: boolean;
  onGenerateNow: () => Promise<void>;
  onReopenPoll: () => Promise<void>;
  onResetPoll: () => Promise<void>;
  onTogglePlayerAttendance: (playerId: number) => Promise<void>;
  onLoadMagicLinks: () => Promise<PlayerMagicLink[]>;
  onOpenMatchday: () => void;
}

export function AdminDashboardView({
  statusData,
  mutating,
  onGenerateNow,
  onReopenPoll,
  onResetPoll,
  onTogglePlayerAttendance,
  onLoadMagicLinks,
  onOpenMatchday,
}: AdminDashboardViewProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [magicLinks, setMagicLinks] = useState<PlayerMagicLink[]>([]);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [linksError, setLinksError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingLinks(true);
    setLinksError(null);
    onLoadMagicLinks()
      .then((links) => {
        if (active) setMagicLinks(links);
      })
      .catch((err) => {
        if (active) {
          setLinksError(err instanceof Error ? err.message : 'Unable to load invite links.');
        }
      })
      .finally(() => {
        if (active) setLoadingLinks(false);
      });
    return () => {
      active = false;
    };
  }, [onLoadMagicLinks]);

  const showFeedback = (msg: string) => {
    setActionFeedback(msg);
    window.setTimeout(() => setActionFeedback(null), 2600);
  };

  const yesSet = new Set(statusData.yesPlayers.map((p) => p.id));
  const isLocked = statusData.status === 'TEAMS_LOCKED';
  const hasTeams = statusData.teamA.length > 0 && statusData.teamB.length > 0;
  const cycleLabel = formatIstCycleLabel(statusData.cycleDateIst);

  const handleGenerate = async () => {
    await onGenerateNow();
    showFeedback('Balanced teams generated and locked.');
  };

  const handleReopen = async () => {
    await onReopenPoll();
    showFeedback('Poll reopened. Existing Yes votes were preserved.');
  };

  const handleConfirmReset = async () => {
    await onResetPoll();
    setConfirmingReset(false);
    showFeedback('Poll cleared and reset for today.');
  };

  const handleCopyLink = async (link: PlayerMagicLink) => {
    await navigator.clipboard.writeText(link.url);
    setCopiedId(link.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Matchday Admin Controls */}
        <section className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Admin Controls · {cycleLabel} · {isLocked ? 'Teams Locked' : 'Poll Open'} ·{' '}
              <span className="font-mono-tabular">{statusData.yesPlayers.length}/15 in</span>
            </p>
            <h1 className="mt-1.5 text-2xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
              Matchday Controls
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Generate or reshuffle balanced teams anytime, reopen the poll for late joiners, or clear all votes.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={mutating}
              onClick={() => void handleGenerate()}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
            >
              <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Generate / Reshuffle Teams Now</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={mutating}
                onClick={() => void handleReopen()}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-200/80 disabled:opacity-60 whitespace-nowrap"
              >
                <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Reopen Poll</span>
              </button>

              {!confirmingReset ? (
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => setConfirmingReset(true)}
                  className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Reset Poll (Clear All)</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() => void handleConfirmReset()}
                    className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Confirm Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className="min-h-[46px] rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {actionFeedback && (
            <p className="text-xs font-semibold text-emerald-700" role="status">
              {actionFeedback}
            </p>
          )}

          {hasTeams && (
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Current Generated Split</h2>
                <button
                  type="button"
                  onClick={onOpenMatchday}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4"
                >
                  Open Matchday View
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-emerald-50/75 p-3">
                  <p className="font-bold text-slate-900 pb-1.5 border-b border-emerald-200/60 flex justify-between">
                    <span>Team A</span>
                    <span className="font-mono-tabular text-emerald-800">{statusData.teamA.length}</span>
                  </p>
                  <p className="mt-2 text-slate-700 leading-relaxed">
                    {statusData.teamA.join(', ')}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100/80 p-3">
                  <p className="font-bold text-slate-900 pb-1.5 border-b border-slate-200 flex justify-between">
                    <span>Team B</span>
                    <span className="font-mono-tabular text-slate-700">{statusData.teamB.length}</span>
                  </p>
                  <p className="mt-2 text-slate-700 leading-relaxed">
                    {statusData.teamB.join(', ')}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Quick Attendance Override */}
        <section className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">Quick Attendance Override</h2>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-slate-600">
              {statusData.yesPlayers.length} / 15 In
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Tap any player to toggle them In or Out for today&apos;s match.
          </p>

          <div
            className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2"
            data-testid="admin-attendance-list"
          >
            {statusData.roster.map((player) => {
              const isIn = yesSet.has(player.id);
              const label = player.name || `Slot ${player.id} (Unclaimed)`;
              return (
                <button
                  key={player.id}
                  type="button"
                  disabled={mutating}
                  onClick={() => void onTogglePlayerAttendance(player.id)}
                  aria-pressed={isIn}
                  className={`min-h-[46px] flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    isIn
                      ? 'bg-emerald-50 text-emerald-950 hover:bg-emerald-100/80'
                      : 'bg-slate-100/70 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-xs font-semibold truncate">
                    <span className="font-mono-tabular text-slate-400 mr-1.5">
                      {String(player.id).padStart(2, '0')}
                    </span>
                    {label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                      isIn ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {isIn && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{isIn ? 'In' : 'Out'}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Player Magic Links (Admin Only) */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Player Magic Links (1–15)</h2>
          </div>
          <span className="text-xs text-slate-500">
            Private to admins · Share each friend&apos;s personal link
          </span>
        </div>

        {loadingLinks ? (
          <p className="py-6 text-sm text-slate-500 text-center">Loading private links...</p>
        ) : linksError ? (
          <p className="py-6 text-sm text-rose-600 text-center" role="alert">
            {linksError}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 mt-1" data-testid="admin-magic-links">
            {magicLinks.map((link) => {
              const copied = copiedId === link.id;
              return (
                <li
                  key={link.id}
                  className="py-2.5 flex items-center justify-between gap-3 min-h-[52px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-mono-tabular text-xs text-slate-400 w-5 shrink-0">
                        {String(link.id).padStart(2, '0')}
                      </span>
                      <span className="font-semibold text-slate-900 truncate">
                        {link.name || 'Unclaimed slot'}
                      </span>
                      {link.is_admin && (
                        <span className="text-xs font-medium text-emerald-700 shrink-0">
                          · Admin
                        </span>
                      )}
                    </div>
                    <p className="pl-7 text-[11px] font-mono text-slate-400 truncate">
                      {link.url}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyLink(link)}
                    className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      copied
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-slate-100 text-slate-800 hover:bg-slate-200/80'
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
