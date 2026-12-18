import { PROGRAM_TYPES } from '@/lib/survey/programs';
import { generationTimeBounds, waitOutcomes } from '@/lib/operationsMetrics';

type Stats = { get(key: string): unknown; exists?: boolean };
const flows = { create: '만들기', survey: '골라서 만들기', modify: '고치기' };
const roles = { student: '학생', teacher: '교사', member: '일반 회원', admin: '관리자' };
const categories = Object.fromEntries(PROGRAM_TYPES.map(({ id, label }) => [id, label]));
const failures = {
  validation: '코드 검사', invalidOutput: '잘못된 생성 결과', providerLimit: '공급사 호출 제한',
  providerServer: '공급사 서버 오류', providerRequest: '공급사 요청 오류', connection: '서버 연결 종료', other: '기타',
};
const previewProblems = { blank: '빈 화면', error: '실행 오류', 'blank-error': '빈 화면과 실행 오류 동시' };
const gateReasons = {
  swallowed: '스크립트 주석', syntax: 'JS 문법', missingId: '요소 누락', undefinedRef: '정의되지 않은 참조',
  missingClass: '클래스 누락', forbiddenApi: '지원하지 않는 API', canvasCssVar: 'Canvas 색상',
  removedSvgChild: 'SVG 요소 삭제', blockingLoop: '멈춤 위험', other: '기타',
};

const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
const fmt = (n: number) => n.toLocaleString('ko-KR');
const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

function bucket(data: unknown, key: string) {
  return data && typeof data === 'object' ? count((data as Record<string, unknown>)[key]) : 0;
}

// 메일에는 서버에서 정한 이름만 넣는다. 이전 버전이 쓴 합계는 소급 추정하지 않는다.
function breakdown(total: number, values: unknown, labels: Record<string, string>, unit: string) {
  const rows = Object.entries(labels).map(([key, label]) => ({ label, n: bucket(values, key) }))
    .filter(row => row.n > 0);
  const unknown = total - sum(rows.map(row => row.n));
  if (unknown > 0) rows.push({ label: '미분류', n: unknown });
  return rows.map(({ label, n }) => `${label} ${fmt(n)}${unit}`).join(' · ') || '없음';
}

function totals(stats: Stats) {
  const input = count(stats.get('tokensIn'));
  const output = count(stats.get('tokensOut'));
  const thinking = count(stats.get('tokensThinking'));
  return {
    generations: count(stats.get('genCount')), visits: count(stats.get('visits')),
    input, output, thinking, tokens: input + output + thinking,
    missing: count(stats.get('usageMissing')),
  };
}

function visitHours(stats: Stats, visits: number) {
  const hours = stats.get('visitsByHour');
  const bands = [0, 6, 9, 12, 15, 18, 24];
  const lines: string[] = [];
  let classified = 0;
  for (let i = 1; i < bands.length; i++) {
    const start = bands[i - 1], end = bands[i];
    let n = 0;
    for (let h = start; h < end; h++) n += bucket(hours, String(h));
    if (n) lines.push(`${start}~${end}시 ${fmt(n)}회`);
    classified += n;
  }
  if (visits > classified) lines.push(`미분류 ${fmt(visits - classified)}회`);
  return lines.join(' · ') || '없음';
}

function operations(stats: Stats, monthCost: number | null) {
  const outcomes = stats.get('genResult');
  const success = bucket(outcomes, 'success');
  const failed = bucket(outcomes, 'failed');
  const cancelled = bucket(outcomes, 'cancelled');
  const total = success + failed + cancelled;
  const bands = stats.get('genDurationBands');
  const busy = stats.get('genBusy');
  const wait = stats.get('genWait');
  const waitCount = sum(waitOutcomes.map(outcome => bucket(wait, outcome)));
  const costMeasured = count(stats.get('costMeasured'));
  const costMissing = count(stats.get('costMissing'));
  const costCompleted = count(stats.get('completedCostMeasured'));
  const preview = stats.get('previewProblems');
  const previewTotal = sum(Object.keys(previewProblems).map(key => bucket(preview, key)));
  const peak = Array.from({ length: 32 }, (_, i) => 32 - i).find(n => bucket(stats.get('slotSamples'), String(n)) > 0);
  const sec = (ms: number) => (ms / 1000).toFixed(1) + '초';
  const won = (krw: number) => krw.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '원';
  const p95 = Math.ceil(success * 0.95);
  let cumulative = 0;
  const p95Band = generationTimeBounds.find(seconds => {
    cumulative += bucket(bands, String(seconds));
    return cumulative >= p95;
  });
  return [
    total
      ? `생성 결과 ${fmt(total)}건 · 성공 ${fmt(success)} · 실패 ${fmt(failed)} · 취소 ${fmt(cancelled)} (성공률 ${(success / total * 100).toFixed(1)}%, 결과가 확인된 AI 실행 기준)`
      : '생성 결과 상세 집계 없음',
    ...(failed ? [`실패 사유  ${breakdown(failed, stats.get('genFailureBy'), failures, '건')}`] : []),
    ...(success ? [`생성 소요시간 평균 ${sec(count(stats.get('genDurationMs')) / success)} · 95% 기준 ${p95Band ? p95Band + '초 이내' : '300초 초과'} (완료 건, 대기 제외)`] : []),
    `최대 동시 슬롯 점유 ${peak ? fmt(peak) + '개 (실행 시작 시 관측)' : '관측 없음'}`,
    `대기 응답  슬롯 부족 ${fmt(bucket(busy, 'slots'))}회 · 한도 예약 충돌 ${fmt(bucket(busy, 'quotaConflict'))}회`,
    ...(waitCount ? [
      `브라우저 대기 ${fmt(waitCount)}건 · 재시도 ${fmt(count(stats.get('genRetries')))}회 · 평균 ${sec(count(stats.get('genWaitMs')) / waitCount)}`,
      `대기 결과  입장 ${fmt(bucket(wait, 'admitted'))} · 시간 초과 ${fmt(bucket(wait, 'timeout'))} · 취소 ${fmt(bucket(wait, 'cancelled'))} · 오류 ${fmt(bucket(wait, 'error'))}`,
    ] : ['브라우저 대기 보고 없음']),
    `미리보기 이상 감지  ${breakdown(previewTotal, preview, previewProblems, '건')} (만들기 화면 브라우저 집계)`,
    '',
    'API 비용 (BizRouter 응답 기준)',
    `일일 확인액 ${costMeasured ? won(count(stats.get('costMicrowon')) / 1_000_000) + ` (${fmt(costMeasured)}건)` : '집계 없음'} · 해당 월 누계 ${monthCost === null ? '집계 없음' : won(monthCost)}`,
    ...(costCompleted ? [`완료 건당 평균 ${won(count(stats.get('completedCostMicrowon')) / 1_000_000 / costCompleted)} (확인된 ${fmt(costCompleted)}건)`] : []),
    ...(costMissing ? [`비용 미수신 ${fmt(costMissing)}건`] : []),
    '',
  ];
}

export function dailyActivity(stats: Stats, previous: Stats | null, monthCost: number | null = null): string[] {
  if (stats.exists === false) return ['생성·토큰·방문 집계 문서 없음', ''];
  const now = totals(stats);
  const prev = previous && previous.exists !== false ? totals(previous) : null;
  const measured = now.generations - now.missing;
  const byFlow = stats.get('genByFlow');
  const survey = bucket(byFlow, 'survey');
  function comparison(key: 'generations' | 'visits' | 'tokens') {
    if (!prev || (key === 'tokens' && (now.missing || prev.missing))) return '';
    const diff = now[key] - prev[key];
    return diff === 0 ? ' (전일과 동일)' : ` (전일 대비 ${diff > 0 ? '+' : ''}${fmt(diff)})`;
  }

  return [
    `생성 완료 ${fmt(now.generations)}건${comparison('generations')}`,
    `방식별  ${breakdown(now.generations, byFlow, flows, '건')}`,
    `계정 유형별  ${breakdown(now.generations, stats.get('genByRole'), roles, '건')}`,
    ...(survey ? [`골라서 만들기 유형  ${breakdown(survey, stats.get('surveyByType'), categories, '건')}`] : []),
    `별도 집계  코드 검사 탈락 ${fmt(count(stats.get('gateFail')))}건`,
    ...(count(stats.get('gateFail')) ? [`검사 탈락 사유  ${breakdown(count(stats.get('gateFail')), stats.get('gateFailBy'), gateReasons, '건')}`] : []),
    '',
    ...operations(stats, monthCost),
    ...(now.missing && measured <= 0 ? ['사용 토큰 집계 불가'] : [
      `사용 토큰 ${fmt(now.tokens)}개${comparison('tokens')}`,
      `입력 ${fmt(now.input)} · 출력 ${fmt(now.output)} · 추론 ${fmt(now.thinking)}`,
      `방식별  ${breakdown(now.tokens, stats.get('tokensByFlow'), flows, '개')}`,
    ]),
    ...(measured > 0 ? [`건당 평균 ${fmt(Math.round(now.tokens / measured))}개 (확인된 ${fmt(measured)}건 기준)`] : []),
    ...(now.missing ? [`사용량 미수신 ${fmt(now.missing)}건은 토큰 합계·평균에서 제외`] : []),
    '',
    `방문 집계 ${fmt(now.visits)}회${comparison('visits')}`,
    visitHours(stats, now.visits),
    '브라우저별 하루 첫 방문 기준입니다. 시간대 끝 시각은 다음 구간에 포함됩니다.',
    '',
  ];
}
