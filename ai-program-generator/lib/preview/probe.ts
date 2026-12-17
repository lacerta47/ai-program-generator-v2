export type PreviewProbeResult = 'ok' | 'blank' | 'error' | 'blank-error';
export type PreviewProblem = Exclude<PreviewProbeResult, 'ok'>;

export const PREVIEW_PROBE_TIMEOUT_MS = 10_000;

export type PreviewProbeMessage =
  | { phase: 'ready' }
  | { phase: 'result'; status: PreviewProbeResult };

export function readPreviewProbe(
  event: Pick<MessageEvent, 'source' | 'origin' | 'data'>,
  expectedFrame: Window | null,
): PreviewProbeMessage | null {
  const data: unknown = event.data;
  if (!expectedFrame || event.source !== expectedFrame || event.origin !== 'null'
    || typeof data !== 'object' || data === null) return null;

  const message = data as Record<string, unknown>;
  if (message.type !== 'lun-preview-probe' || message.v !== 1) return null;
  if (message.phase === 'ready') return { phase: 'ready' };
  if (message.phase !== 'result' || typeof message.blank !== 'boolean'
    || typeof message.hadError !== 'boolean') return null;

  const status = message.blank
    ? (message.hadError ? 'blank-error' : 'blank')
    : (message.hadError ? 'error' : 'ok');
  return { phase: 'result', status };
}
