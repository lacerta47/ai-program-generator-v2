
export const generationTimeBounds = [5, 10, 20, 30, 45, 60, 90, 120, 180, 240, 300] as const;
export const waitOutcomes = ['admitted', 'timeout', 'cancelled', 'error'] as const;
export const previewOutcomes = ['blank', 'error', 'blank-error'] as const;

export type OperationEvent =
  | { type: 'wait'; outcome: typeof waitOutcomes[number]; retries: number; ms: number }
  | { type: 'preview'; outcome: typeof previewOutcomes[number] };

export function readOperationEvent(value: unknown): OperationEvent | null {
  if (!value || typeof value !== 'object') return null;
  const { type, outcome, retries, ms } = value as Record<string, unknown>;
  if (type === 'preview' && previewOutcomes.some(item => item === outcome)) {
    return { type, outcome: outcome as typeof previewOutcomes[number] };
  }
  if (type !== 'wait' || !waitOutcomes.some(item => item === outcome)
    || typeof retries !== 'number' || !Number.isInteger(retries) || retries < 0 || retries > 10
    || typeof ms !== 'number' || !Number.isInteger(ms) || ms < 0 || ms > 180_000) return null;
  return { type, outcome: outcome as typeof waitOutcomes[number], retries, ms };
}
