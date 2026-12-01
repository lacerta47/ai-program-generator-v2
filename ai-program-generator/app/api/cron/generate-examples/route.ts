import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { randomPlan } from '@/lib/examples/randomPlan';
import { generateExampleOnce } from '@/lib/examples/generateExampleOnce';
import { publishExample } from '@/lib/examples/publishExample';
import { GenerationBusyError, QuotaExhaustedError, GateError } from '@/lib/ai/errors';
import { recordGateFail } from '@/lib/server/gateStats';
import { todayKeyKST } from '@/lib/usageDay';

// BizRouter 유료 경로로 예시 작품을 교육테스트 보드에 생성·게시. CRON_SECRET으로 보호한다.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// 한 호출이 만들 최대 개수(상한). 실제로는 아래 시간 예산이 먼저 끊는 게 정상.
const MAX_PER_RUN = 3;
// Sol 생성 지연과 저장·응답 여유를 고려한 요청당 시간 예산이다.
const RUN_BUDGET_MS = 110_000;
const MIN_GEN_MS = 60_000;

async function findExampleCategoryId(): Promise<string | null> {
  const configured = process.env.EXAMPLE_CATEGORY_ID;
  if (configured) return configured;
  const snap = await adminDb.collection('categories').where('name', '==', '교육테스트').limit(1).get();
  return snap.empty ? null : snap.docs[0].id;
}

/** 공급사 한도 여부. */
function isExhausted(e: unknown): boolean {
  if (e instanceof QuotaExhaustedError) return true;
  const msg = String((e as { message?: string })?.message ?? e);
  const status = (e as { status?: number })?.status;
  return status === 402 || status === 429 || /BizRouter HTTP (402|429)|RESOURCE_EXHAUSTED|exceeded your current quota/i.test(msg);
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET 미설정' }, { status: 500 });
  if ((req.headers.get('authorization') ?? '') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  // 무료 한도 소진까지 반복하던 기존 루틴이 유료 호출을 시작하지 않게 한다.
  if (process.env.LUN_PAID_EXAMPLES_ENABLED !== 'true') {
    return NextResponse.json({ made: 0, attempted: 0, failed: 0, failures: [], exhausted: true, status: 'disabled' });
  }

  const categoryId = await findExampleCategoryId();
  if (!categoryId) {
    console.error("[generate-examples] '교육테스트' 카테고리를 찾지 못함");
    return NextResponse.json({ made: 0, exhausted: true, error: 'category-not-found' });
  }

  let made = 0;
  let attempted = 0;
  // 실패 사유를 응답에 담는다 — 예전엔 made만 돌려줘 '왜 0건인지'를 서버 로그 없이는 알 수 없었고,
  // 실제로 생성 품질이 무너진 걸 며칠 뒤에야 발견했다(줄바꿈 없는 // 주석 결함).
  const failures: string[] = [];
  let exhausted = false;
  const startedAt = Date.now();
  const usedTypes: string[] = []; // 한 호출 안에서 같은 종류가 겹치지 않게(서버리스라 호출 간 상태는 없음)
  for (let i = 0; i < MAX_PER_RUN; i++) {
    // 남은 예산이 부족하면 이번 호출은 여기서 종료(다음 호출로 이어감). 정상 200 응답.
    const remaining = RUN_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < MIN_GEN_MS) break;
    attempted++;
    try {
      const rp = randomPlan(usedTypes);
      usedTypes.push(rp.type.id);
      // 개별 요청에도 남은 실행 예산만큼의 제한을 건다.
      const { code, meta } = await generateExampleOnce(rp.prompt, AbortSignal.timeout(remaining), rp.type.id);
      await publishExample(categoryId, rp, code, meta);
      made++;
    } catch (e) {
      if (e instanceof GenerationBusyError) {
        failures.push('generation_busy');
        break;
      }
      if (isExhausted(e)) {
        exhausted = true;
        break;
      }
      console.error('[generate-examples] 한 건 실패(스킵):', e); // 검열/파싱/abort/일시오류
      if (e instanceof GateError) {
        recordGateFail(todayKeyKST(), e.reason, 'example'); // 게이트 탈락 집계(일일 리포트)
        failures.push(`gate:${e.reason} ${e.detail.slice(0, 60)}`);
      } else {
        failures.push(e instanceof Error ? e.message.slice(0, 80) : String(e).slice(0, 80));
      }
    }
  }
  return NextResponse.json({ made, attempted, failed: failures.length, failures, exhausted });
}
