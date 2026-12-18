
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { readOperationEvent } from '@/lib/operationsMetrics';
import { allowFixedWindow } from '@/lib/server/rateLimit';
import { recordOperation } from '@/lib/server/operationCounters';
import { verifyActiveToken } from '@/lib/server/verifyActiveToken';
import { todayKeyKST } from '@/lib/usageDay';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const authorization = req.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return new NextResponse(null, { status: 401 });
  const user = await verifyActiveToken(authorization.slice(7)).catch(() => null);
  if (!user) return new NextResponse(null, { status: 401 });
  if (user.student !== true && user.teacher !== true && user.admin !== true && user.email_verified !== true) {
    return new NextResponse(null, { status: 403 });
  }

  // Only fixed event classes and bounded numeric data reach the aggregate document.
  // Read at most a small event payload, even when Content-Length was omitted.
  const reader = req.body?.getReader();
  if (!reader) return new NextResponse(null, { status: 400 });
  const decoder = new TextDecoder();
  let body = '';
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > 256) return new NextResponse(null, { status: 413 });
      body += decoder.decode(chunk.value, { stream: true });
    }
    body += decoder.decode();
  } catch {
    return new NextResponse(null, { status: 400 });
  } finally {
    void reader.cancel().catch(() => {});
  }
  let event;
  try { event = readOperationEvent(JSON.parse(body)); }
  catch { return new NextResponse(null, { status: 400 }); }
  if (!event) return new NextResponse(null, { status: 400 });

  const allowed = await allowFixedWindow('operationsEventRate', user.uid, 60_000, 12).catch(() => false);
  if (!allowed) return new NextResponse(null, { status: 429 });
  const inc = FieldValue.increment;
  await recordOperation(todayKeyKST(), event.type === 'preview'
    ? { previewProblems: { [event.outcome]: inc(1) } }
    : {
      genWait: { [event.outcome]: inc(1) },
      genRetries: inc(event.retries),
      genWaitMs: inc(event.ms),
    });
  return new NextResponse(null, { status: 204 });
}
