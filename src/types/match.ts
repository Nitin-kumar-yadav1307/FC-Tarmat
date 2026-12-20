export type MatchPhase = 'POLL_OPEN' | 'TEAMS_LOCKED';

export interface PublicPlayer {
  id: number;
  name: string | null;
}

export interface AuthenticatedPlayer {
  id: number;
  name: string | null;
  is_admin: boolean;
  pickedPlayerIds: number[];
  mvpPlayerId: number | null;
}

export interface MatchStatusResponse {
  mode: 'supabase' | 'demo';
  cycleDateIst: string;
  status: MatchPhase;
  serverNowMs: number;
  nextTransitionMs: number;
  countdownLabel: string;
  me: AuthenticatedPlayer;
  roster: PublicPlayer[];
  yesPlayers: PublicPlayer[];
  teamA: string[];
  teamB: string[];
}

export interface DemoTokenInfo {
  id: number;
  name: string | null;
  is_admin: boolean;
  secret_token: string;
}

export interface PlayerMagicLink {
  id: number;
  name: string | null;
  is_admin: boolean;
  secret_token: string;
  url: string;
}
