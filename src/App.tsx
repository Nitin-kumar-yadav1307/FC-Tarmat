import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, LockKeyhole, Settings2, Shield, WifiOff } from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { DreamTeamView } from './components/DreamTeamView';
import { MatchdayView } from './components/MatchdayView';
import { OnboardingNameScreen } from './components/OnboardingNameScreen';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsAndSetupModal } from './components/SettingsAndSetupModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  activateLiveToken,
  adminGenerateNow,
  adminGetMagicLinks,
  adminReopenPoll,
  adminResetPoll,
  adminTogglePlayerAttendance,
  enterLocalDemoMode,
  exitLocalDemoMode,
  fetchMatchStatus,
  getDemoPhaseOverride,
  getDemoPlayersList,
  isSupabaseConfigured,
  resetDemoDatabase,
  resolvePlayerTokenFromUrlOrStorage,
  setActivePlayerToken,
  setDemoPhaseOverride,
  updateAttendance,
  updateDreamTeam,
  updatePlayerName,
} from './services/matchService';
import type { DemoTokenInfo, MatchStatusResponse } from './types/match';

type ActiveTab = 'matchday' | 'dream-team' | 'admin';

export default function App() {
  const isOnline = useOnlineStatus();
  const [token, setToken] = useState<string | null>(() => resolvePlayerTokenFromUrlOrStorage());
  const [statusData, setStatusData] = useState<MatchStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('matchday');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [inviteInputError, setInviteInputError] = useState<string | null>(null);
  const [demoPlayers, setDemoPlayers] = useState<DemoTokenInfo[]>([]);
  const [demoPhaseOverride, setDemoPhaseState] = useState<'LIVE' | 'LOCKED_5PM'>('LIVE');

  const refreshStatus = useCallback(
    async (activeToken: string | null = token) => {
      if (!activeToken) {
        setLoading(false);
        setStatusData(null);
        return;
      }
      try {
        setError(null);
        const data = await fetchMatchStatus(activeToken);
        setStatusData(data);
        if (!data.me.is_admin) {
          setActiveTab((prev) => (prev === 'admin' ? 'matchday' : prev));
        }
        if (data.mode === 'demo') {
          setDemoPlayers(getDemoPlayersList());
          setDemoPhaseState(getDemoPhaseOverride());
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load matchday status.');
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void refreshStatus(token);
  }, [token, refreshStatus]);

  const handleSetName = async (name: string) => {
    if (!token) return;
    setMutating(true);
    setError(null);
    try {
      const next = await updatePlayerName(token, name);
      setStatusData(next);
      if (next.mode === 'demo') {
        setDemoPlayers(getDemoPlayersList());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save name.');
    } finally {
      setMutating(false);
    }
  };

  const handleVote = async (attending: boolean) => {
    if (!token) return;
    setMutating(true);
    setError(null);
    try {
      const next = await updateAttendance(token, attending);
      setStatusData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update vote.');
    } finally {
      setMutating(false);
    }
  };

  const handleDreamTeamUpdate = async (pickedIds: number[], mvpPlayerId: number | null) => {
    if (!token) return;
    setMutating(true);
    setError(null);
    try {
      const next = await updateDreamTeam(token, pickedIds, mvpPlayerId);
      setStatusData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Dream Team.');
    } finally {
      setMutating(false);
    }
  };

  const handleAdminGenerateNow = async () => {
    if (!token) return;
    setMutating(true);
    setError(null);
    try {
      const next = await adminGenerateNow(token);
      setStatusData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate teams.');
    } finally {
      setMutating(false);
    }
  };

  const handleAdminReopenPoll = async () => {
    if (!token) return;
    setMutating(true);
    setError(null);
    try {
      const next = await adminReopenPoll(token);
      setStatusData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen poll.');
    } finally {
      setMutating(false);
    }
  };

  const handleAdminResetPoll = async () => {
    if (!token) return;
    setMutating(true);
    setError(null);
    try {
      const next = await adminResetPoll(token);
      setStatusData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset poll.');
    } finally {
      setMutating(false);
    }
  };

  const handleAdminToggleAttendance = async (targetPlayerId: number) => {
    if (!token) return;
    setMutating(true);
    setError(null);
    try {
      const next = await adminTogglePlayerAttendance(token, targetPlayerId);
      setStatusData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update player attendance.');
    } finally {
      setMutating(false);
    }
  };

  const handleLoadMagicLinks = useCallback(async () => {
    if (!token) return [];
    return adminGetMagicLinks(token);
  }, [token]);

  const handleSwitchDemoPlayer = async (nextToken: string) => {
    setActivePlayerToken(nextToken);
    setToken(nextToken);
    setSettingsOpen(false);
    setLoading(true);
    await refreshStatus(nextToken);
  };

  const handleToggleDemoPhase = (phase: 'LIVE' | 'LOCKED_5PM') => {
    if (!token) return;
    const next = setDemoPhaseOverride(token, phase);
    setDemoPhaseState(phase);
    setStatusData(next);
  };

  const handleResetDemo = () => {
    const fresh = resetDemoDatabase();
    const freshToken = resolvePlayerTokenFromUrlOrStorage();
    setToken(freshToken);
    setStatusData(fresh);
    setDemoPlayers(getDemoPlayersList());
    setDemoPhaseState('LIVE');
    setActiveTab('matchday');
    setSettingsOpen(false);
  };

  const handleSubmitInvite = async (e: FormEvent) => {
    e.preventDefault();
    const extracted = activateLiveToken(inviteInput);
    if (!extracted) {
      setInviteInputError('Paste your 12-character secret token or full invite link.');
      return;
    }
    setInviteInputError(null);
    setInviteInput('');
    setLoading(true);
    setToken(extracted);
    setActiveTab('matchday');
    await refreshStatus(extracted);
  };

  const handleEnterDemoMode = async () => {
    const demoToken = enterLocalDemoMode();
    setError(null);
    setInviteInputError(null);
    setLoading(true);
    setToken(demoToken);
    setActiveTab('matchday');
    await refreshStatus(demoToken);
  };

  const handleExitDemoMode = () => {
    exitLocalDemoMode();
    setToken(null);
    setStatusData(null);
    setError(null);
    setActiveTab('matchday');
    setSettingsOpen(false);
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="text-lg font-bold text-slate-900 font-display">FC Tarmat</p>
          <p className="text-sm text-slate-500">Loading today&apos;s matchday...</p>
        </div>
      </main>
    );
  }

  if (!token || (!statusData && error)) {
    return (
      <main className="min-h-screen bg-[#F7F8FA] flex items-center justify-center px-4 py-10">
        <section className="w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="text-center">
            <p className="text-xs font-semibold text-emerald-700">FC Tarmat</p>
            <h1 className="mt-1.5 text-2xl font-extrabold text-slate-900 [text-wrap:balance]">
              Private Invite Link Required
            </h1>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {error || 'Paste your personal Supabase token or magic link below to test with your live squad, or open the local demo preview.'}
            </p>
          </div>

          <form onSubmit={(e) => void handleSubmitInvite(e)} className="space-y-3">
            <div>
              <label htmlFor="invite-token-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Personal Invite Link or Token
              </label>
              <input
                id="invite-token-input"
                type="text"
                value={inviteInput}
                onChange={(e) => {
                  setInviteInput(e.target.value);
                  setInviteInputError(null);
                }}
                placeholder="Paste ?key=... link or 12-char secret_token"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
              {inviteInputError && (
                <p className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
                  {inviteInputError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              Open Live Squad
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 text-center space-y-2">
            <button
              type="button"
              onClick={() => void handleEnterDemoMode()}
              className="w-full min-h-[46px] rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-200/80"
            >
              Preview in Local Demo Mode
            </button>
            <p className="text-[11px] text-slate-500">
              Demo Mode stays in your browser and never modifies your Supabase database.
            </p>
          </div>
        </section>
      </main>
    );
  }

  if (!statusData) {
    return null;
  }

  if (!statusData.me.name) {
    return (
      <OnboardingNameScreen
        slotId={statusData.me.id}
        saving={mutating}
        error={error}
        onSubmitName={handleSetName}
      />
    );
  }

  const isAdmin = statusData.me.is_admin === true;

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 pb-24 md:pb-12">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="mx-auto max-w-5xl h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <a
            href="#matchday"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('matchday');
            }}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            FC Tarmat
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Main navigation">
            <button
              type="button"
              onClick={() => setActiveTab('matchday')}
              className={`min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                activeTab === 'matchday'
                  ? 'border-emerald-600 text-slate-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Matchday
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dream-team')}
              className={`min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                activeTab === 'dream-team'
                  ? 'border-emerald-600 text-slate-900 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Dream Team
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  activeTab === 'admin'
                    ? 'border-emerald-600 text-slate-900 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[44px] inline-flex items-center whitespace-nowrap shrink-0 border-b-2 border-transparent text-slate-600 hover:text-slate-900 transition-colors"
            >
              Setup &amp; SQL
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={`Profile and settings for ${statusData.me.name}`}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Settings2 className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span className="max-w-[120px] truncate">{statusData.me.name}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-6 space-y-5">
        {!isOnline && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>You are offline. Showing your last synced matchday state.</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
          >
            {error}
          </div>
        )}

        {statusData.mode === 'demo' && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 pb-1">
            <span>
              Local Demo Mode · Slot #{statusData.me.id} ({statusData.me.name}
              {isAdmin ? ' · Admin' : ''})
              {demoPhaseOverride === 'LOCKED_5PM' ? ' · Simulating 5:00 PM Lock' : ''}
            </span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 whitespace-nowrap"
              >
                Switch slot or preview 5 PM teams
              </button>
              {isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={handleExitDemoMode}
                  className="font-semibold text-slate-600 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap"
                >
                  Use Live Supabase
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'matchday' ? (
          <MatchdayView
            statusData={statusData}
            mutating={mutating}
            onVote={handleVote}
            onOpenDreamTeam={() => setActiveTab('dream-team')}
            onRefresh={() => refreshStatus(token)}
          />
        ) : activeTab === 'dream-team' ? (
          <DreamTeamView
            statusData={statusData}
            mutating={mutating}
            onUpdatePicks={handleDreamTeamUpdate}
          />
        ) : isAdmin ? (
          <AdminDashboardView
            statusData={statusData}
            mutating={mutating}
            onGenerateNow={handleAdminGenerateNow}
            onReopenPoll={handleAdminReopenPoll}
            onResetPoll={handleAdminResetPoll}
            onTogglePlayerAttendance={handleAdminToggleAttendance}
            onLoadMagicLinks={handleLoadMagicLinks}
            onOpenMatchday={() => setActiveTab('matchday')}
          />
        ) : null}

        <footer className="pt-2 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>FC Tarmat · Daily 5:00 PM IST team lock · 6:00 PM IST auto-reset</span>
          <PWAInstallButton />
        </footer>
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'} h-16 items-center`}>
          <button
            type="button"
            onClick={() => setActiveTab('matchday')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'matchday' ? 'text-emerald-700 font-semibold' : 'text-slate-500'
            }`}
          >
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] leading-none">Matchday</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('dream-team')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
              activeTab === 'dream-team' ? 'text-emerald-700 font-semibold' : 'text-slate-500'
            }`}
          >
            <Shield className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] leading-none">Dream Team</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
                activeTab === 'admin' ? 'text-emerald-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
              <span className="text-[11px] leading-none">Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-slate-500 hover:text-slate-800 transition-colors"
          >
            <Settings2 className="h-5 w-5" aria-hidden="true" />
            <span className="text-[11px] leading-none">Setup</span>
          </button>
        </div>
      </nav>

      <SettingsAndSetupModal
        key={`${statusData.me.id}-${statusData.me.name}-${settingsOpen ? 'open' : 'closed'}`}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        statusData={statusData}
        mutating={mutating}
        onRename={handleSetName}
        demoPlayers={demoPlayers}
        demoPhaseOverride={demoPhaseOverride}
        onSwitchDemoPlayer={handleSwitchDemoPlayer}
        onToggleDemoPhase={handleToggleDemoPhase}
        onResetDemo={handleResetDemo}
      />
    </div>
  );
}
