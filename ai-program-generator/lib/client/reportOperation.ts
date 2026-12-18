
import { authedFetch } from '@/lib/client/authedFetch';
import type { OperationEvent } from '@/lib/operationsMetrics';

export function reportOperation(event: OperationEvent) {
  void authedFetch('/api/operations-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => {});
}
