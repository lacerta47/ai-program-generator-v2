import { adminAuth, adminDb } from '@/lib/firebase/admin';
import { FieldPath } from 'firebase-admin/firestore';

export async function monthReportedCost(date: string) {
  const from = date.slice(0, 7) + '-01';
  const snapshot = await adminDb.collection('stats').orderBy(FieldPath.documentId())
    .startAt(from).endAt(date).select('costMicrowon', 'costMeasured').get();
  let amount = 0;
  let measured = 0;
  for (const doc of snapshot.docs) {
    amount += Number(doc.get('costMicrowon')) || 0;
    measured += Number(doc.get('costMeasured')) || 0;
  }
  return measured ? amount / 1_000_000 : null;
}

export async function allUserCreationMs(): Promise<number[]> {
  const out: number[] = [];
  let pageToken: string | undefined;
  do {
    const page = await adminAuth.listUsers(1000, pageToken);
    for (const user of page.users) out.push(Date.parse(user.metadata.creationTime));
    pageToken = page.pageToken;
  } while (pageToken);
  return out;
}

export async function countByCreatedAt(collection: 'posts' | 'reports', fromMs: number, toMs?: number): Promise<number> {
  let query = adminDb.collection(collection).where('createdAt', '>=', fromMs);
  if (toMs !== undefined) query = query.where('createdAt', '<', toMs);
  return (await query.count().get()).data().count;
}
