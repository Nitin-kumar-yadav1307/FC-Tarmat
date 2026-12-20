import { formatIstCycleLabel } from './schedule';

export function buildWhatsAppMatchText(
  cycleDateIst: string,
  teamA: string[],
  teamB: string[]
): string {
  const dateLabel = formatIstCycleLabel(cycleDateIst);
  const total = teamA.length + teamB.length;
  const lines = [
    `*FC Tarmat Matchday — ${dateLabel}* (${total} Players)`,
    '',
    `*Team A (${teamA.length})*`,
    ...teamA.map((name, idx) => `${idx + 1}. ${name}`),
    '',
    `*Team B (${teamB.length})*`,
    ...teamB.map((name, idx) => `${idx + 1}. ${name}`),
    '',
    'See you on the pitch!',
  ];
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(
  cycleDateIst: string,
  teamA: string[],
  teamB: string[]
): string {
  const text = buildWhatsAppMatchText(cycleDateIst, teamA, teamB);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
