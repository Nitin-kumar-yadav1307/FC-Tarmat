import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';

interface OnboardingNameScreenProps {
  slotId: number;
  saving: boolean;
  error: string | null;
  onSubmitName: (name: string) => Promise<void>;
}

export function OnboardingNameScreen({
  slotId,
  saving,
  error,
  onSubmitName,
}: OnboardingNameScreenProps) {
  const [name, setName] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setValidationError('Enter your real first name or nickname so your squad knows you.');
      return;
    }
    setValidationError(null);
    await onSubmitName(trimmed);
  };

  return (
    <main className="min-h-screen bg-[#F7F8FA] flex items-center justify-center px-4 py-10">
      <section className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="mb-6">
          <p className="text-xs font-medium text-slate-500">
            FC Tarmat Squad · Player Slot #{slotId}
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
            Set your name before kickoff
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Your private link is saved on this device. Claim your spot in the 15-player roster so friends can vote and pick squads with you.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="player-name-input" className="block text-sm font-semibold text-slate-800 mb-2">
              Your name
            </label>
            <input
              id="player-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              autoFocus
              placeholder="plz use ur real name bcz ur friends dont know ur fantasy name"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-[13px] sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          {(validationError || error) && (
            <p className="text-sm font-medium text-rose-600" role="alert">
              {validationError || error}
            </p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
          >
            <span>{saving ? 'Saving name...' : 'Enter Matchday'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </section>
    </main>
  );
}
