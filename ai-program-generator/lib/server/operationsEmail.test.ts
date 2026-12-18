import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/cron/operations-email/route';
import { GET as statsJson } from '@/app/api/cron/daily-stats/route';
import { GET as health } from '@/app/api/health/route';
import { POST as beacon } from '@/app/api/beacon/route';
import { POST as operationEvent } from '@/app/api/operations-event/route';
import { FieldValue } from 'firebase-admin/firestore';
import { allowFixedWindow } from '@/lib/server/rateLimit';
import { verifyActiveToken } from '@/lib/server/verifyActiveToken';

const { doc, collection, allUserCreationMs, countByCreatedAt, monthReportedCost } = vi.hoisted(() => ({
  doc: vi.fn(),
  collection: vi.fn(),
  allUserCreationMs: vi.fn(),
  countByCreatedAt: vi.fn(),
  monthReportedCost: vi.fn(),
}));
vi.mock('@/lib/firebase/admin', () => ({ adminDb: { doc, collection } }));
vi.mock('@/lib/server/rateLimit', () => ({ allowFixedWindow: vi.fn() }));
vi.mock('@/lib/server/verifyActiveToken', () => ({ verifyActiveToken: vi.fn() }));
vi.mock('@/lib/server/operationsCounts', () => ({ allUserCreationMs, countByCreatedAt, monthReportedCost }));

function request(query = '', secret = 'mock-cron') {
  return new NextRequest(`https://example.test/api/cron/operations-email${query}`, {
    headers: { authorization: `Bearer ${secret}` },
  });
}

const fetchMail = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.resetAllMocks();
  monthReportedCost.mockResolvedValue(null);
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-11T00:05:00Z'));
  vi.stubEnv('CRON_SECRET', 'mock-cron');
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('LUN_OPERATIONS_EMAIL_ENABLED', 'true');
  vi.stubEnv('Resend', 'mock-resend');
  vi.stubEnv('LUN_OPERATIONS_EMAIL_FROM', 'LUN <alerts@example.test>');
  vi.stubEnv('LUN_OPERATIONS_EMAIL_TO', 'admin@example.test');
  vi.stubGlobal('fetch', fetchMail);
  fetchMail.mockImplementation(async () => Response.json({ id: 'mock-email' }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('LUN operations email', () => {
  it('reports recorded KRW in the stats API without applying old Gemini prices', async () => {
    allUserCreationMs.mockResolvedValue([]);
    countByCreatedAt.mockResolvedValue(0);
    const today = {
      genCount: 4, tokensIn: 1200, costMicrowon: 32500000, costMeasured: 2, costMissing: 2,
      completedCostMicrowon: 30000000, completedCostMeasured: 1,
    };
    const old = { genCount: 7, tokensIn: 9000 };
    collection.mockImplementation((name: string) => {
      if (name === 'stats') return {
        orderBy: () => ({
          startAt: (start: string) => ({
            endAt: () => ({ get: async () => ({
              docs: (start === '2026-11-11' ? [today] : [today, old]).map(data => ({ data: () => data })),
            }) }),
          }),
        }),
      };
      if (name === 'usage') {
        const query = { where: () => query, get: async () => ({ docs: [] }) };
        return query;
      }
      return { count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) };
    });
    const result = await statsJson(request());
    expect(result.status).toBe(200);
    const { cost } = await result.json();
    expect(cost.today).toMatchObject({ usd: null, usdPerGen: null, krw: 32.5, krwPerGen: 30, costMeasured: 2, costMissing: 2 });
    expect(cost.month).toMatchObject({ genCount: 11, tokensIn: 10200, krw: 32.5 });
  });

  it('only aggregates validated authoring events from active eligible accounts', async () => {
    const send = (body: unknown, token = '') => operationEvent(new NextRequest('https://example.test/api/operations-event', {
      method: 'POST', headers: { authorization: token }, body: JSON.stringify(body),
    }));
    const set = vi.fn().mockResolvedValue(undefined);
    doc.mockReturnValue({ set });
    const inc = FieldValue.increment;
    const token = 'Bearer fixture';
    const event = { type: 'preview', outcome: 'blank-error', code: 'should not be stored' };
    expect((await send(event)).status).toBe(401);
    const claims = {
      uid: 'fixture', sub: 'fixture', aud: 'test', iss: 'test', iat: 0, exp: 1, auth_time: 0,
      firebase: { identities: {}, sign_in_provider: 'custom' },
    };
    vi.mocked(verifyActiveToken).mockRejectedValueOnce(new Error('revoked'))
      .mockResolvedValueOnce({ ...claims, email_verified: false })
      .mockResolvedValue({ ...claims, student: true });
    expect((await send(event, token)).status).toBe(401);
    expect((await send(event, token)).status).toBe(403);
    expect((await send({ ...event, outcome: 'unknown' }, token)).status).toBe(400);
    expect((await send({ ...event, code: 'x'.repeat(260) }, token)).status).toBe(413);
    expect((await send({ type: 'wait', outcome: 'timeout', ms: 120000, retries: 11 }, token)).status).toBe(400);
    vi.mocked(allowFixedWindow).mockResolvedValueOnce(false).mockResolvedValue(true);
    expect((await send(event, token)).status).toBe(429);
    expect(doc).not.toHaveBeenCalled();
    expect((await send(event, token)).status).toBe(204);
    expect(doc).toHaveBeenLastCalledWith('stats/2026-11-11');
    expect(set).toHaveBeenLastCalledWith({ previewProblems: { 'blank-error': inc(1) } }, { merge: true });
    expect((await send({ type: 'wait', outcome: 'admitted', ms: 10000, retries: 2 }, token)).status).toBe(204);
    expect(set).toHaveBeenLastCalledWith({
      genWait: { admitted: inc(1) }, genRetries: inc(2), genWaitMs: inc(10000),
    }, { merge: true });
  });

  it('does not access the database or email provider for unauthorized or Preview requests', async () => {
    expect((await GET(request('', 'incorrect'))).status).toBe(401);
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(await (await GET(request())).json()).toEqual({ status: 'production_only' });
    expect(doc).not.toHaveBeenCalled();
    expect(countByCreatedAt).not.toHaveBeenCalled();
    expect(fetchMail).not.toHaveBeenCalled();
  });

  it('does not read counts or send until explicitly enabled in Production', async () => {
    vi.stubEnv('LUN_OPERATIONS_EMAIL_ENABLED', undefined);
    expect(await (await GET(request())).json()).toEqual({ status: 'disabled' });
    expect(await (await GET(request('?mode=reports'))).json()).toEqual({ status: 'disabled' });
    expect(doc).not.toHaveBeenCalled();
    expect(collection).not.toHaveBeenCalled();
    expect(allUserCreationMs).not.toHaveBeenCalled();
    expect(countByCreatedAt).not.toHaveBeenCalled();
    expect(fetchMail).not.toHaveBeenCalled();
  });

  it('rejects incomplete mail configuration before reading Firestore', async () => {
    vi.stubEnv('LUN_OPERATIONS_EMAIL_FROM', ' ');
    expect((await GET(request())).status).toBe(503);
    expect(doc).not.toHaveBeenCalled();
    expect(fetchMail).not.toHaveBeenCalled();
  });

  it('summarizes the previous KST day and distinguishes new pending reports from total pending', async () => {
    const start = Date.parse('2026-11-09T15:00:00Z');
    const end = Date.parse('2026-11-10T15:00:00Z');
    allUserCreationMs.mockResolvedValue([start - 1, start, end - 1, end]);
    doc.mockReturnValue({ get: async () => new Map([['visits', 12], ['genCount', 7]]) });
    collection.mockReturnValue({ count: () => ({ get: async () => ({ data: () => ({ count: 3 }) }) }) });
    countByCreatedAt.mockResolvedValueOnce(4).mockResolvedValueOnce(1);

    expect(await (await GET(request())).json()).toEqual({ status: 'accepted' });
    expect(doc).toHaveBeenCalledWith('stats/2026-11-10');
    expect(countByCreatedAt).toHaveBeenCalledWith('posts', start, end);
    expect(countByCreatedAt).toHaveBeenCalledWith('reports', start, end);
    const [url, options] = fetchMail.mock.calls[0];
    expect(url).toBe('https://api.resend.com/emails');
    expect(options?.headers).toMatchObject({ 'Idempotency-Key': 'lun-daily/2026-11-10' });
    const message = JSON.parse(String(options?.body));
    expect(message.to).toEqual(['admin@example.test']);
    expect(message.text).toContain('가입 2건');
    expect(message.text).toContain('생성 완료 7건');
    expect(message.text).toContain('당일 접수분 중 미처리 신고 1건');
    expect(message.text).toContain('현재 전체 미처리 신고 3건');
  });

  it('can retry the same daily digest across KST midnight after a send failure', async () => {
    vi.setSystemTime(new Date('2026-11-11T14:00:00Z')); // 23:00 KST
    allUserCreationMs.mockResolvedValue([]);
    doc.mockReturnValue({ get: async () => new Map() });
    collection.mockReturnValue({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) });
    countByCreatedAt.mockResolvedValue(0);
    fetchMail.mockResolvedValueOnce(new Response(null, { status: 503 }));

    expect((await GET(request())).status).toBe(502);
    vi.setSystemTime(new Date('2026-11-11T15:05:00Z')); // 00:05 KST, new day
    expect(await (await GET(request('?mode=daily&date=2026-11-10'))).json()).toEqual({ status: 'accepted' });
    const days = [['stats/2026-11-10'], ['stats/2026-11-09']];
    expect(doc.mock.calls).toEqual([...days, ...days]);
    for (const [, options] of fetchMail.mock.calls) {
      expect(options?.headers).toMatchObject({ 'Idempotency-Key': 'lun-daily/2026-11-10' });
      expect(JSON.parse(String(options?.body)).subject).toBe('[LUN] 2026-11-10 운영 통계');
    }
  });

  it.each(['', '2026-11-9', '2026-02-30', '2026-11-11', '2026-11-12'])(
    'rejects an invalid or incomplete KST day (%s) before any reads',
    async (date) => {
      expect((await GET(request(`?date=${date}`))).status).toBe(400);
      expect(doc).not.toHaveBeenCalled();
      expect(fetchMail).not.toHaveBeenCalled();
    },
  );

  it('sends other counts with an explicit signup failure label when Firebase Auth is unavailable', async () => {
    allUserCreationMs.mockRejectedValue(new Error('Auth unavailable'));
    doc.mockReturnValue({ get: async () => new Map([['genCount', 7]]) });
    collection.mockReturnValue({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) });
    countByCreatedAt.mockResolvedValue(0);

    expect(await (await GET(request())).json()).toEqual({ status: 'accepted' });
    const message = JSON.parse(String(fetchMail.mock.calls[0][1]?.body));
    expect(message.text).toContain('가입 집계 확인 불가');
    expect(message.text).toContain('생성 완료 7건');
  });

  it('sends a breakdown across a year boundary without reflecting unknown keys', async () => {
    allUserCreationMs.mockResolvedValue([]);
    collection.mockReturnValue({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) });
    countByCreatedAt.mockResolvedValue(0);
    const data = {
      genCount: 8, genByFlow: { create: 3, survey: 2, modify: 3 }, genByRole: { student: 5, teacher: 2, member: 1 },
      surveyByType: { paint: 1, 'private-value': 1 }, gateFail: 1,
      tokensIn: 50000, tokensOut: 25000, tokensThinking: 5000, tokensByFlow: { create: 34000, survey: 20000, modify: 26000 },
      visits: 8, visitsByHour: { 0: 1, 5: 1, 6: 1, 9: 2, 12: 1, 15: 1, 23: 1 },
      genResult: { success: 8, failed: 2, cancelled: 1 },
      genFailureBy: { providerLimit: 1, validation: 1 }, gateFailBy: { syntax: 1 },
      genDurationMs: 320000, genDurationBands: { 30: 6, 60: 2 },
      genBusy: { slots: 7, quotaConflict: 1 }, slotSamples: { 4: 2, 8: 3 },
      genWait: { admitted: 2, timeout: 1 }, genWaitMs: 42000, genRetries: 6,
      previewProblems: { blank: 1, error: 2, 'blank-error': 1 },
      costMicrowon: 560125000, costMeasured: 9, costMissing: 2,
      completedCostMeasured: 8, completedCostMicrowon: 550000000,
    };
    monthReportedCost.mockResolvedValue(560.125);
    doc.mockImplementation((path: string) => ({
      get: async () => new Map(Object.entries(path === 'stats/2026-01-01' ? data : { genCount: 7, visits: 12, tokensIn: 81000 })),
    }));
    expect((await GET(request('?date=2026-01-01'))).status).toBe(200);
    expect(doc).toHaveBeenCalledWith('stats/2025-12-31');
    expect(monthReportedCost).toHaveBeenCalledWith('2026-01-01');
    const { text } = JSON.parse(String(fetchMail.mock.calls[0][1]?.body));
    for (const line of [
      '생성 완료 8건 (전일 대비 +1)', '만들기 3건 · 골라서 만들기 2건 · 고치기 3건',
      '학생 5건 · 교사 2건 · 일반 회원 1건', '그림판 1건 · 미분류 1건', '코드 검사 탈락 1건',
      '사용 토큰 80,000개 (전일 대비 -1,000)', '입력 50,000 · 출력 25,000 · 추론 5,000', '고치기 26,000개', '건당 평균 10,000개',
      '방문 집계 8회 (전일 대비 -4)', '0~6시 2회 · 6~9시 1회 · 9~12시 2회 · 12~15시 1회 · 15~18시 1회 · 18~24시 1회',
      '성공 8 · 실패 2 · 취소 1 (성공률 72.7%', '평균 40.0초 · 95% 기준 60초 이내',
      '최대 동시 슬롯 점유 8개', '브라우저 대기 3건 · 재시도 6회 · 평균 14.0초',
      '입장 2 · 시간 초과 1 · 취소 0', '빈 화면 1건 · 실행 오류 2건 · 빈 화면과 실행 오류 동시 1건',
      '일일 확인액 560.13원 (9건)', '해당 월 누계 560.13원', '완료 건당 평균 68.75원', '비용 미수신 2건',
    ]) expect(text).toContain(line);
    expect(text).not.toContain('private-value');
    await expect(text).toMatchFileSnapshot('./__snapshots__/daily-mail.ko.txt');
  });

  it('keeps daily mail available if the comparison read fails', async () => {
    allUserCreationMs.mockResolvedValue([]);
    collection.mockReturnValue({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) });
    countByCreatedAt.mockResolvedValue(0);
    doc.mockReturnValueOnce({ get: async () => new Map([['genCount', 2], ['visits', 3], ['tokensIn', 80]]) })
      .mockReturnValueOnce({ get: async () => { throw new Error('comparison unavailable'); } });
    expect((await GET(request())).status).toBe(200);
    const { text } = JSON.parse(String(fetchMail.mock.calls[0][1]?.body));
    expect(text).toContain('미분류 2건');
    expect(text).toContain('미분류 3회');
    expect(text).toContain('미분류 80개');
    expect(text).not.toContain('전일 대비');
  });

  it('counts permitted visits once in the correct KST day and hour', async () => {
    const set = vi.fn().mockResolvedValue(undefined);
    doc.mockReturnValue({ set });
    vi.mocked(allowFixedWindow).mockResolvedValueOnce(false).mockResolvedValue(true);
    await beacon(request());
    expect(doc).not.toHaveBeenCalled();
    for (const [iso, day, hour] of [
      ['2026-12-31T14:59:59Z', '2026-12-31', '23'], ['2026-12-31T15:00:00Z', '2027-01-01', '0'],
    ]) {
      vi.setSystemTime(new Date(iso));
      expect((await beacon(request())).status).toBe(204);
      expect(doc).toHaveBeenLastCalledWith('stats/' + day);
      expect(set).toHaveBeenLastCalledWith({
        visits: FieldValue.increment(1), visitsByHour: { [hour]: FieldValue.increment(1) },
      }, { merge: true });
    }
  });

  it('includes pending reports from recent hours when the previous run was missed', async () => {
    countByCreatedAt.mockResolvedValueOnce(0).mockResolvedValueOnce(2);
    expect(await (await GET(request('?mode=reports'))).json()).toEqual({ status: 'no_reports' });
    expect(fetchMail).not.toHaveBeenCalled();

    expect(await (await GET(request('?mode=reports'))).json()).toEqual({ status: 'accepted' });
    expect(countByCreatedAt).toHaveBeenCalledWith('reports', Date.parse('2026-11-10T21:00:00Z'), Date.parse('2026-11-11T00:00:00Z'));
    expect(fetchMail.mock.calls[0][1]?.headers).toMatchObject({ 'Idempotency-Key': 'lun-reports/2026-11-11T00:00:00.000Z' });
    expect(doc).not.toHaveBeenCalled();
    expect(allUserCreationMs).not.toHaveBeenCalled();
  });

  it('distinguishes an already used period from a request still in progress', async () => {
    countByCreatedAt.mockResolvedValue(1);
    fetchMail.mockResolvedValueOnce(Response.json({ name: 'invalid_idempotent_request' }, { status: 409 }));
    fetchMail.mockResolvedValueOnce(Response.json({ name: 'concurrent_idempotent_requests' }, { status: 409 }));
    expect(await (await GET(request('?mode=reports'))).json()).toEqual({ status: 'duplicate_period' });
    expect((await GET(request('?mode=reports'))).status).toBe(502);
  });

  it('exposes only uncached process liveness in the public health response', async () => {
    const response = health();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ ok: true });
    expect(doc).not.toHaveBeenCalled();
  });
});
