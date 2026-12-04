export type PhoneTab = 'session' | 'terminal' | 'assistant';

export function clampTextScale(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(150, Math.max(85, Math.round(number / 5) * 5)) : 100;
}

export function pinchScale(startScale: number, startDistance: number, distance: number): number {
  return clampTextScale(
    startDistance > 0 && distance > 0 ? (startScale * distance) / startDistance : startScale,
  );
}

export function ctrlSequence(key: string): string | null {
  if (!/^[a-zA-Z@[\\\]^_]$/.test(key)) return null;
  return String.fromCharCode(key.toUpperCase().charCodeAt(0) & 31);
}

export function phoneTabDefault(saved: { phoneTab?: unknown; assistant?: unknown }): PhoneTab {
  return saved.phoneTab === 'session' ||
    saved.phoneTab === 'terminal' ||
    saved.phoneTab === 'assistant'
    ? saved.phoneTab
    : saved.assistant === true
      ? 'assistant'
      : 'terminal';
}

export function unseenAssistCount(
  events: readonly { SreKind?: unknown; SreSeq?: unknown }[],
  mark: number,
): number {
  return events.filter(
    (event) =>
      (event.SreKind === 'ai_reply' || event.SreKind === 'ai_error') && Number(event.SreSeq) > mark,
  ).length;
}
