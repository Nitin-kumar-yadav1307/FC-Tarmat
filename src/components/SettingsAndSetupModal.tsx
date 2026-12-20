import { useState, type FormEvent } from 'react';
import { Check, Copy, Database, ExternalLink, RefreshCw, UserCog, X } from 'lucide-react';
import {
  SUPABASE_GET_STATUS_FN,
  SUPABASE_MIGRATION_SQL,
  SUPABASE_PLAYER_ACTION_FN,
  SUPABASE_SCHEMA_SQL,
} from '../lib/supabaseGuide';
import type { DemoTokenInfo, MatchStatusResponse } from '../types/match';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsAndSetupModalProps {
  open: boolean;
  onClose: () => void;
  statusData: MatchStatusResponse;
  mutating: boolean;
  onRename: (name: string) => Promise<void>;
  demoPlayers: DemoTokenInfo[];
  demoPhaseOverride: 'LIVE' | 'LOCKED_5PM';
  onSwitchDemoPlayer: (token: string) => Promise<void>;
  onToggleDemoPhase: (phase: 'LIVE' | 'LOCKED_5PM') => void;
  onResetDemo: () => void;
}

export function SettingsAndSetupModal({
  open,
  onClose,
  statusData,
  mutating,
  onRename,
  demoPlayers,
  demoPhaseOverride,
  onSwitchDemoPlayer,
  onToggleDemoPhase,
  onResetDemo,
}: SettingsAndSetupModalProps) {
  const [nameInput, setNameInput] = useState(statusData.me.name || '');
  const [nameSaved, setNameSaved] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [activeDocTab, setActiveDocTab] = useState<'profile' | 'supabase'>('profile');

  if (!open) return null;

  const isDemo = statusData.mode === 'demo';
  const appOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app';

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError('Name cannot be empty.');
      return;
    }
    setNameError(null);
    await onRename(trimmed);
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 2000);
  };

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(id);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <UserCog className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <h2 id="settings-modal-title" className="text-lg font-bold text-slate-900">
              Profile &amp; Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Profile and Setup"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveDocTab('profile')}
            className={`min-h-[44px] px-3 py-2 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeDocTab === 'profile'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Profile &amp; Demo Controls
          </button>
          <button
            type="button"
            onClick={() => setActiveDocTab('supabase')}
            className={`min-h-[44px] px-3 py-2 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeDocTab === 'supabase'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Supabase SQL &amp; Edge Functions
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {activeDocTab === 'profile' ? (
            <>
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Edit Your Display Name</h3>
                <form onSubmit={handleRenameSubmit} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    maxLength={32}
                    aria-label="Display name"
                    placeholder="plz use ur real name bcz ur friends dont know ur fantasy name"
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                  />
                  <button
                    type="submit"
                    disabled={mutating}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {nameSaved ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <span>Update Name</span>
                    )}
                  </button>
                </form>
                {nameError && (
                  <p className="text-xs font-medium text-rose-600" role="alert">
                    {nameError}
                  </p>
                )}

                <div className="pt-2">
                  <PWAInstallButton />
                </div>
              </section>

              {isDemo && (
                <section className="pt-5 border-t border-slate-100 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Local Demo Mode Preview</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Running on localStorage because Supabase env vars are not configured yet.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onResetDemo}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset Demo
                    </button>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">
                      Match Schedule Preview
                    </p>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => onToggleDemoPhase('LIVE')}
                        className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          demoPhaseOverride === 'LIVE'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Live IST Clock (Poll Open)
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleDemoPhase('LOCKED_5PM')}
                        className={`min-h-[44px] rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                          demoPhaseOverride === 'LOCKED_5PM'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Simulate 5:00 PM Lock &amp; Teams
                      </button>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">
                      Switch Friend Magic Link Slot (Active: Slot #{statusData.me.id})
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {demoPlayers.map((slot) => {
                        const active = slot.id === statusData.me.id;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => void onSwitchDemoPlayer(slot.secret_token)}
                            className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                              active
                                ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <div className="truncate">
                              #{slot.id} {slot.name || 'Unclaimed'}
                              {slot.is_admin ? ' · Admin' : ''}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </section>
              )}
            </>
          ) : (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                  <Database className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>Free Supabase Deployment Steps</span>
                </div>
                <p>1. Create a free Supabase project and run the SQL schema below in the SQL Editor.</p>
                <p>2. Deploy the two Edge Functions with the Supabase CLI (`--no-verify-jwt` because auth uses `x-player-token`).</p>
                <p>3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your environment and redeploy.</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">1. Existing DB Migration (ALTER TABLE)</h3>
                  <button
                    type="button"
                    onClick={() => void copyText('migration-sql', SUPABASE_MIGRATION_SQL)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey === 'migration-sql' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'migration-sql' ? 'Copied SQL' : 'Copy Migration'}</span>
                  </button>
                </div>
                <pre className="max-h-44 overflow-auto rounded-xl bg-slate-900 p-3.5 text-[11px] leading-relaxed text-slate-100 font-mono">
                  {SUPABASE_MIGRATION_SQL}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">2. Full Fresh Schema &amp; 15-Slot Seed SQL</h3>
                  <button
                    type="button"
                    onClick={() => void copyText('sql', SUPABASE_SCHEMA_SQL)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey === 'sql' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'sql' ? 'Copied SQL' : 'Copy SQL'}</span>
                  </button>
                </div>
                <pre className="max-h-48 overflow-auto rounded-xl bg-slate-900 p-3.5 text-[11px] leading-relaxed text-slate-100 font-mono">
                  {SUPABASE_SCHEMA_SQL}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">3. Edge Function: get-status/index.ts</h3>
                  <button
                    type="button"
                    onClick={() => void copyText('get-status', SUPABASE_GET_STATUS_FN)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey === 'get-status' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'get-status' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto rounded-xl bg-slate-900 p-3.5 text-[11px] leading-relaxed text-slate-100 font-mono">
                  {SUPABASE_GET_STATUS_FN}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">4. Edge Function: player-action/index.ts</h3>
                  <button
                    type="button"
                    onClick={() => void copyText('player-action', SUPABASE_PLAYER_ACTION_FN)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedKey === 'player-action' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'player-action' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
                <pre className="max-h-40 overflow-auto rounded-xl bg-slate-900 p-3.5 text-[11px] leading-relaxed text-slate-100 font-mono">
                  {SUPABASE_PLAYER_ACTION_FN}
                </pre>
              </div>

              {isDemo && statusData.me.is_admin && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">Demo Magic Links (1–15)</h3>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          'all-links',
                          demoPlayers
                            .map((p) => `Slot ${p.id} (${p.name || 'Unclaimed'}): ${appOrigin}/?key=${p.secret_token}`)
                            .join('\n')
                        )
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedKey === 'all-links' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedKey === 'all-links' ? 'Copied All' : 'Copy All Links'}</span>
                    </button>
                  </div>
                  <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-44 overflow-auto">
                    {demoPlayers.map((p) => (
                      <div key={p.id} className="flex items-center justify-between px-3 py-2 text-xs gap-2">
                        <span className="font-medium text-slate-800 truncate">
                          #{p.id} {p.name || 'Unclaimed'}
                        </span>
                        <a
                          href={`/?key=${p.secret_token}`}
                          className="inline-flex items-center gap-1 font-mono text-emerald-700 hover:underline shrink-0"
                        >
                          <span>?key={p.secret_token}</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
