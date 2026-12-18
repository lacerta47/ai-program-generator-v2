import { NextRequest, NextResponse } from 'next/server';
import { prepareUserGeneration } from '@/lib/ai/provider';
import { randomUUID } from 'node:crypto';
import { SYSTEM_PROMPTS, MODIFY_SYSTEM_SUFFIX, PHOTO_INSTRUCTION, LOGIC_META_INSTRUCTION, type SystemPromptVariant } from '@/lib/ai/prompts';
import { getExemplar, isProgramTypeId } from '@/lib/admin/exemplars';
import { buildExemplarBlock } from '@/lib/ai/exemplars';
import { getTypeGuide } from '@/lib/ai/typeGuides';
import type { GenerateMode, TokenUsage } from '@/lib/ai/types';
import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase/admin';
import { hasPhotoConsent } from '@/lib/server/photoConsent';
import { verifyActiveToken } from '@/lib/server/verifyActiveToken';
import { todayKeyKST } from '@/lib/usageDay';
import { readEffectiveTotalLimit, ROLE_DAILY_LIMIT } from '@/lib/admin/usageConfig';
import { reserveMemberQuota, refundMemberQuota } from '@/lib/server/memberQuota';
import { reserveStudentQuota, refundStudentQuota } from '@/lib/server/studentQuota';
import { allowGenerate, allowGenerateAdmission } from '@/lib/server/genRate';
import { UserFacingError, GateError, GenerationBusyError, ProviderHttpError } from '@/lib/ai/errors';
import { GENERATION_PHOTO_INPUT_ENABLED } from '@/lib/ai/generationPrivacy';
import { recordGateFail } from '@/lib/server/gateStats';
import { costFields, recordOperation, sampleGenerationSlots } from '@/lib/server/operationCounters';
import { generationTimeBounds } from '@/lib/operationsMetrics';

// AI 호출은 반드시 서버에서만 실행한다(키 노출 방지).
export const runtime = 'nodejs';

function isMode(v: unknown): v is GenerateMode {
  return v === 'generate' || v === 'modify';
}

/** 공급사 호출 전에 확실히 거절된 입장만 클라이언트가 자동 재시도할 수 있다. */
async function busyResponse(day: string, reason: 'slots' | 'quotaConflict') {
  await recordOperation(day, { genBusy: { [reason]: FieldValue.increment(1) } });
  return NextResponse.json({ error: new GenerationBusyError().message, code: 'generation_busy', retryable: true }, {
    status: 503, headers: { 'Retry-After': String(3 + Math.floor(Math.random() * 5)), 'Cache-Control': 'no-store' },
  });
}

/** 완료 건과 사용량은 한 번에 누적한다. 토큰 미반환도 완료 건으로 센다. */
function recordCompletion(
  day: string,
  flow: 'create' | 'survey' | 'modify',
  role: 'student' | 'teacher' | 'admin' | 'member',
  surveyType: string | undefined,
  durationMs: number,
  costKrw: number | undefined,
  usage?: TokenUsage,
) {
  const inc = FieldValue.increment;
  // 공급사에서 생략한 토큰 필드를 0으로 정규화한 응답도 평균에서 뺀다.
  const measured = usage && [usage.input, usage.output, usage.thinking].every(Number.isSafeInteger)
    && usage.input > 0 && usage.output > 0 && usage.thinking >= 0;
  const band = generationTimeBounds.find(seconds => durationMs <= seconds * 1000) ?? 'over';
  return recordOperation(day, {
    genCount: inc(1),
    genResult: { success: inc(1) },
    genDurationMs: inc(durationMs),
    genDurationBands: { [band]: inc(1) },
    ...costFields(costKrw, true),
    genByFlow: { [flow]: inc(1) },
    genByRole: { [role]: inc(1) },
    ...(flow === 'survey' && surveyType ? { surveyByType: { [surveyType]: inc(1) } } : {}),
    ...(measured ? {
      tokensIn: inc(usage.input),
      tokensOut: inc(usage.output),
      tokensThinking: inc(usage.thinking),
      tokensByFlow: { [flow]: inc(usage.input + usage.output + usage.thinking) },
    } : { usageMissing: inc(1) }),
  });
}

function failureReason(error: unknown, signal: AbortSignal) {
  if (signal.aborted) return 'connection';
  if (error instanceof GateError) return 'validation';
  if (error instanceof ProviderHttpError) {
    if (error.status === 429) return 'providerLimit';
    return error.status >= 500 ? 'providerServer' : 'providerRequest';
  }
  if (error instanceof UserFacingError) return 'invalidOutput';
  return 'other';
}

export async function POST(req: NextRequest) {
  // 1) 로그인 검증 — Authorization: Bearer <Firebase ID 토큰>
  const authHeader = req.headers.get('authorization') ?? '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!idToken) {
    return NextResponse.json(
      { error: '로그인해야 프로그램을 만들 수 있어요.' },
      { status: 401 },
    );
  }

  let uid: string;
  let isAdmin = false;
  let isTeacher = false;
  let isStudent = false;
  let emailVerified = false;
  try {
    // checkRevoked=true — 비활성/권한해제된(예: 삭제된 학생) 계정이 생성 자원을 계속
    // 소모하지 못하게 즉시 무효화한다.
    const decoded = await verifyActiveToken(idToken);
    uid = decoded.uid;
    isAdmin = decoded.admin === true;
    isTeacher = decoded.teacher === true;
    isStudent = decoded.student === true;
    emailVerified = decoded.email_verified === true;
  } catch {
    return NextResponse.json(
      { error: '로그인이 만료됐어요. 다시 로그인해 주세요.' },
      { status: 401 },
    );
  }

  // 이메일 인증 필수(Google 로그인은 자동 인증, 관리자는 예외). 무분별 가입·생성 양산 차단.
  if (!isAdmin && !isTeacher && !isStudent && !emailVerified) {
    return NextResponse.json(
      { error: '이메일 인증이 필요해요. 마이페이지에서 인증 메일을 다시 받을 수 있어요.' },
      { status: 403 },
    );
  }

  // 2) 입력 검증 (한도 차감 전에 — 잘못된 요청이 횟수를 소모하지 않도록)
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '요청 본문이 올바른 JSON이 아닙니다.' }, { status: 400 });
  }

  // system 텍스트는 클라이언트가 보내도 무시(주입 차단). 대신 variant 키로 서버가 선택.
  const { prompt, mode, variant, photo, programType } = (body ?? {}) as {
    prompt?: unknown;
    mode?: unknown;
    variant?: unknown;
    photo?: unknown;
    programType?: unknown;
  };
  const promptVariant: SystemPromptVariant = variant === 'survey' ? 'survey' : 'default';
  // 선택지 만들기의 유형 id — 참고 예시·유형 가이드에 쓴다. 모르는 값이면 무시한다.
  const exemplarType = promptVariant === 'survey' && isProgramTypeId(programType) ? programType : undefined;

  if (typeof prompt !== 'string' || !prompt.trim()) {
    return NextResponse.json({ error: 'prompt(문자열)가 필요합니다.' }, { status: 400 });
  }
  if (prompt.length > 200000) {
    return NextResponse.json({ error: '계획서가 너무 길어요.' }, { status: 400 });
  }
  if (!isMode(mode)) {
    return NextResponse.json(
      { error: "mode는 'generate' 또는 'modify' 여야 합니다." },
      { status: 400 },
    );
  }

  if (!GENERATION_PHOTO_INPUT_ENABLED && photo != null) {
    return NextResponse.json({ error: '지금은 사진을 첨부할 수 없어요.' }, { status: 403 });
  }

  // 사진(선택) — data-URI 검증·분해. 잘못/과대 사진은 한도 차감 전에 거절(횟수 소모 방지).
  let parsedPhoto: { data: string; mimeType: string } | undefined;
  if (typeof photo === 'string' && photo) {
    if (!isTeacher && !isStudent) {
      return NextResponse.json({ error: '사진은 학급 계정에서만 올릴 수 있어요.' }, { status: 403 });
    }
    // 저장 rule(validPost photo<=350000)과 동일 상한. generate만 크게 받으면 생성(쿼터 차감)은 되고
    // 저장은 규칙 위반으로 거부돼 '쿼터 증발'이 되므로 두 캡을 일치시킨다.
    if (photo.length > 350000) {
      return NextResponse.json({ error: '사진이 너무 커요.' }, { status: 413 });
    }
    const m = /^data:(image\/[a-zA-Z+.-]+);base64,(.+)$/.exec(photo);
    if (!m) {
      return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 });
    }
    parsedPhoto = { mimeType: m[1], data: m[2] };
    if (!(await hasPhotoConsent(uid))) {
      return NextResponse.json({ error: '사진 전송 동의를 먼저 확인해 주세요.' }, { status: 403 });
    }
  }

  // 대기 재시도는 별도 빈도 제한. 슬롯 조회 폭주를 막되 생성 시작 횟수를 소모하지 않는다.
  try {
    if (!(await allowGenerateAdmission(uid))) {
      return NextResponse.json({ error: '너무 빠르게 여러 번 요청하고 있어요. 잠깐 쉬었다가 다시 해주세요.' }, { status: 429 });
    }
  } catch {
    return NextResponse.json({ error: '만들기를 준비하지 못했어요. 잠시 후 다시 해주세요.' }, { status: 500 });
  }

  // Shared admission precedes quota reservation. No busy request consumes quota.
  const day = todayKeyKST();
  const upstream = new AbortController();
  let generation: Awaited<ReturnType<typeof prepareUserGeneration>>;
  try {
    generation = await prepareUserGeneration(randomUUID(), AbortSignal.any([req.signal, upstream.signal]));
  } catch (e) {
    if (e instanceof GenerationBusyError) {
      return busyResponse(day, 'slots');
    }
    const failure = e as { name?: string; code?: string | number } | null;
    console.error('[/api/generate] 입장 실패:', { name: failure?.name, code: failure?.code });
    return NextResponse.json({ error: '만들기를 준비하지 못했어요. 잠시 후 다시 해주세요.' }, { status: 500 });
  }
  let streamOwnsLease = false;
  try {
    // 취소된 요청은 한도 예약을 시작하지 않는다.
    generation.signal.throwIfAborted();
    // 3) 한도 선점 (트랜잭션). 생성이 실패하면 4)에서 환불한다.
    // 사진 생성은 멀티모달이라 비용이 더 들어 2칸을 차감한다(일반 생성은 1칸).
    const cost = parsedPhoto ? 2 : 1;
    const usageRef = adminDb.collection('usage').doc(`${uid}_${day}`);
    if (isStudent) {
      const r = await reserveStudentQuota(uid, cost, day); // day를 고정 전달 → 환불도 같은 날 문서(L8)
      if (!r.ok) {
        if (r.reason === 'busy') return busyResponse(day, 'quotaConflict');
        const msg =
          r.reason === 'pool'
            ? '선생님이 정한 우리 반 한도를 다 썼어요.'
            : r.reason === 'cap-daily'
              ? '오늘 만들 수 있는 횟수를 다 썼어요. 내일 다시 만들어 보세요!'
              : r.reason === 'cap-total'
                ? '만들 수 있는 횟수를 다 썼어요.'
                : '한도를 확인하지 못했어요. 잠시 후 다시 해주세요.';
        return NextResponse.json({ error: msg }, { status: r.reason === 'misconfig' ? 500 : 429 });
      }
    } else if (!isAdmin && !isTeacher) {
      try {
        const totalLimit = await readEffectiveTotalLimit(uid);
        if (!(await reserveMemberQuota(uid, totalLimit, cost, day))) {
          return NextResponse.json(
            { error: `제공된 생성 횟수(총 ${totalLimit}번)를 모두 썼어요. 추가 이용은 관리자에게 문의해 주세요.` },
            { status: 429 },
          );
        }
      } catch (e) {
        console.error('[/api/generate] 총 한도 확인 실패:', e);
        return NextResponse.json({ error: '사용량을 확인하지 못했어요. 잠시 후 다시 해주세요.' }, { status: 500 });
      }
    } else {
      // 교사·admin은 기존 보호용 일일 상한을 유지한다.
      // 참고(리뷰 오해 방지): '교사별' 한도는 이 일일캡이 아니라 공유 풀(teachers.totalQuota,
      // admin이 PATCH로 보충)로 따로 존재한다.
      const dailyLimit = ROLE_DAILY_LIMIT;
      try {
        const allowed = await adminDb.runTransaction(async (tx) => {
          const snap = await tx.get(usageRef);
          const count = (snap.data()?.count as number | undefined) ?? 0;
          if (count + cost > dailyLimit) return false;
          tx.set(usageRef, { uid, day, count: count + cost, updatedAt: Date.now() }, { merge: true });
          return true;
        });
        if (!allowed) {
          return NextResponse.json(
            { error: `오늘 만들 수 있는 횟수(${dailyLimit}번)를 모두 썼어요. 내일 다시 만들어 보세요!` },
            { status: 429 },
          );
        }
      } catch (e) {
        console.error('[/api/generate] 사용량 확인 실패:', e);
        return NextResponse.json(
          { error: '사용량을 확인하지 못했어요. 잠시 후 다시 해주세요.' },
          { status: 500 },
        );
      }
    }

    // 4) 생성(스트리밍) — NDJSON. 실패/취소 시 선점한 한도를 1회 환불.
    let refunded = false;
    let completed = false;
    const refundOnce = async () => {
      if (refunded || completed) return;
      refunded = true;
      if (isStudent) await refundStudentQuota(uid, cost, day);
      else if (!isAdmin && !isTeacher) {
        try { await refundMemberQuota(uid, cost, day); }
        catch (e) { console.error('[/api/generate] 총 한도 환불 실패:', e); }
      } else await refundQuota(usageRef, cost);
    };

    const provider = generation.provider;
    let system = SYSTEM_PROMPTS[promptVariant];
    let finalPrompt = prompt;
    try {
      generation.signal.throwIfAborted();
      // 슬롯·한도 예약이 성공한 실행만 시작 횟수를 센다. 실패·취소 때도 이 카운터는 환불하지 않는다.
      if (!(await allowGenerate(uid))) {
        await refundOnce();
        return NextResponse.json({ error: '너무 빠르게 여러 번 만들고 있어요. 잠깐 쉬었다가 다시 해주세요.' }, { status: 429 });
      }
      if (mode === 'modify') {
        // 수정 모드: 요청한 부분만 바꾸고 나머지 코드·제약을 보존하라는 지시를 덧붙인다.
        system = SYSTEM_PROMPTS[promptVariant] + MODIFY_SYSTEM_SUFFIX;
      } else {
        // 생성 모드: 승인된 참고 예시(선택지는 유형별 슬롯 우선, 없으면 공통)를 프롬프트 앞에 붙여 완성도 floor를 올린다.
        const exemplar = await getExemplar(promptVariant, exemplarType);
        if (exemplar) finalPrompt = buildExemplarBlock(exemplar) + prompt;
      }
      // 선택지 유형별 제작 규칙(미로 알고리즘 등) — 아이의 선택은 그대로, 깨지지 않게 만드는 방법만 덧붙인다.
      // 참고 예시의 오디오 코드가 새 계획의 소리 요구로 오인되지 않도록 원본 요청만 판별한다.
      system = system + getTypeGuide(exemplarType, prompt, Boolean(parsedPhoto));
      // 사진이 첨부됐으면 그 사진을 활용하라는 지시를 시스템 프롬프트에 덧붙인다.
      if (parsedPhoto) system = system + PHOTO_INSTRUCTION;
      // 교육 메타(Phase 0) — logicSummary·conceptTags 필드 채우기 지시(생성·수정 공통).
      system = system + LOGIC_META_INSTRUCTION;
    } catch (e) {
      await refundOnce();
      console.error('[/api/generate] 생성 준비 실패:', e);
      return NextResponse.json({ error: '만들기를 준비하지 못했어요. 잠시 후 다시 해주세요.' }, { status: 500 });
    }

    const encoder = new TextEncoder();
    let costKrw: number | undefined;
    let resultRecorded = false;
    let resultWrite: Promise<void> | undefined;
    const recordInterrupted = (cancelled: boolean, error?: unknown) => {
      if (resultRecorded) return;
      resultRecorded = true;
      resultWrite = recordOperation(day, {
        genResult: { [cancelled ? 'cancelled' : 'failed']: FieldValue.increment(1) },
        ...costFields(costKrw, false),
        ...(!cancelled ? { genFailureBy: { [failureReason(error, generation.signal)]: FieldValue.increment(1) } } : {}),
      });
    };
    // [의도된 trade-off — 리뷰 오해 방지] 실패뿐 아니라 '취소(abort)'에도 환불한다: 네트워크 끊김 등으로
    // 결과를 못 받은 정당 사용자가 한도를 까이지 않게 하려는 것. 부분 스트리밍분만 받고 고의로 abort하는
    // 어뷰징이 이론상 가능하나, 시작 횟수 제한으로 생성 API 남용을 제한하므로
    // 수용한 것. 완료(done)를 전송한 뒤에는 성공으로 확정하며 이후 취소로 환불하지 않는다.
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const started = performance.now();
        const slotSample = sampleGenerationSlots(day);
        const send = (obj: unknown) =>
          controller.enqueue(encoder.encode(JSON.stringify(obj) + '\n'));
        try {
          for await (const chunk of provider.generateStream({
            prompt: finalPrompt,
            system,
            mode,
            photo: parsedPhoto,
            tier: 'paid',
            onCostKrw: (amount) => { costKrw = amount; },
          }, generation.signal)) {
            generation.signal.throwIfAborted();
            if (chunk.type === 'done') {
              if (completed) continue;
              // usage는 서버 집계 전용(미전송), meta(교육)는 클라가 게시물에 저장하도록 전달.
              send({ type: 'done', code: chunk.code, meta: chunk.meta });
              completed = true;
              resultRecorded = true;
              const flow = mode === 'modify' ? 'modify' : promptVariant === 'survey' ? 'survey' : 'create';
              const role = isStudent ? 'student' : isAdmin ? 'admin' : isTeacher ? 'teacher' : 'member';
              const durationMs = Math.round(performance.now() - started);
              resultWrite = recordCompletion(day, flow, role, exemplarType, durationMs, costKrw, chunk.usage);
            } else {
              send(chunk);
            }
          }
          if (!completed) throw new Error('Generation stream ended without a result');
          await resultWrite;
          controller.close();
        } catch (e) {
          const aborted =
            req.signal.aborted || upstream.signal.aborted;
          recordInterrupted(aborted, e);
          await refundOnce();
          if (!aborted && !completed && e instanceof GateError) recordGateFail(day, e.reason, 'user');
          if (!aborted && !completed) {
            console.error('[/api/generate] 스트리밍 실패:', e);
            try {
              // 내부 정보 누출 방지: 안전하다고 표시된(UserFacingError) 메시지만 그대로 전달하고,
              // 공급사 에러 등은 일반 메시지로 치환한다(서버 로그엔 위에서 e 원본 기록). (B4)
              const failure = generation.signal.aborted && generation.signal.reason instanceof UserFacingError ? generation.signal.reason : e;
              const msg = failure instanceof UserFacingError ? failure.message : '앗, 만들다가 문제가 생겼어요. 잠깐 뒤 다시 해볼까요?';
              send({ type: 'error', error: msg });
            } catch {}
          }
          await resultWrite;
          try {
            controller.close();
          } catch {}
        } finally {
          await Promise.all([generation.release(), resultWrite, slotSample]);
        }
      },
      async cancel() {
        upstream.abort();
        recordInterrupted(true);
        // 클라이언트 연결 끊김(취소) — 한도 환불
        await Promise.all([refundOnce(), resultWrite]);
      },
    });
    streamOwnsLease = true;

    return new Response(stream, {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } finally {
    if (!streamOwnsLease) await generation.release();
  }
}

/** 생성 실패 시 선점했던 한도(cost칸)를 되돌린다(0 미만으로는 안 내려감). */
async function refundQuota(ref: FirebaseFirestore.DocumentReference, cost = 1): Promise<void> {
  try {
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const count = (snap.data()?.count as number | undefined) ?? 0;
      tx.update(ref, { count: Math.max(0, count - cost), updatedAt: Date.now() });
    });
  } catch (e) {
    console.error('[/api/generate] 한도 환불 실패:', e);
  }
}
