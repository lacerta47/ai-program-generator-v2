
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';

/** Errors in best-effort aggregate writes must never change the feature result. */
export async function recordOperation(day: string, fields: FirebaseFirestore.DocumentData) {
  try {
    await adminDb.doc(`stats/${day}`).set(fields, { merge: true });
  } catch {
    console.warn('[operations] aggregate write unavailable');
  }
}

// Count active leases at the sampling instant across instances. This is an observed lower bound
// on peak slot occupancy, including leases still in pre-generation checks.
export async function sampleGenerationSlots(day: string) {
  try {
    const sample = await adminDb.collection('generationSlots').where('expiresAt', '>', Date.now()).count().get();
    const count = sample.data().count;
    if (Number.isInteger(count) && count >= 1 && count <= 32) {
      await recordOperation(day, { slotSamples: { [count]: FieldValue.increment(1) } });
    }
  } catch {
    console.warn('[operations] slot sample unavailable');
  }
}

export function costFields(krw: number | undefined, completed: boolean) {
  const inc = FieldValue.increment;
  if (krw === undefined) return { costMissing: inc(1) };
  return {
    costMicrowon: inc(Math.round(krw * 1_000_000)), costMeasured: inc(1),
    ...(completed ? { completedCostMicrowon: inc(Math.round(krw * 1_000_000)), completedCostMeasured: inc(1) } : {}),
  };
}
