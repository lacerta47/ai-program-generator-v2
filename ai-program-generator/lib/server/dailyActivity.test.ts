import { describe, expect, it } from 'vitest';
import { dailyActivity } from './dailyActivity';

const stats = (data: Record<string, unknown>) => new Map(Object.entries(data));

describe('일일 운영 수치', () => {
  it('배포 전후 혼재 시 미분류와 토큰 누락을 구분한다', () => {
    const text = dailyActivity(stats({
      genCount: 5, genByFlow: { create: 3 }, genByRole: { admin: 3 },
      tokensIn: 3000, tokensOut: 900, tokensThinking: 100, tokensByFlow: { create: 2400 },
      usageMissing: 1, visits: 4, visitsByHour: { 18: 1, 23: 1 },
    }), stats({ genCount: 5, tokensIn: 9000 })).join('\n');
    expect(text).toContain('생성 완료 5건 (전일과 동일)');
    expect(text).toContain('만들기 3건 · 미분류 2건');
    expect(text).toContain('관리자 3건 · 미분류 2건');
    expect(text).toContain('사용 토큰 4,000개\n');
    expect(text).toContain('만들기 2,400개 · 미분류 1,600개');
    expect(text).toContain('건당 평균 1,000개 (확인된 4건 기준)');
    expect(text).toContain('사용량 미수신 1건');
    expect(text).toContain('18~24시 2회 · 미분류 2회');
  });

  it('모든 완료 건이 미수신이면 건당 평균과 토큰 증감을 표시하지 않는다', () => {
    const text = dailyActivity(stats({ genCount: 2, usageMissing: 2 }), stats({ tokensIn: 90 })).join('\n');
    expect(text).not.toMatch(/평균 [0-9]|NaN|Infinity|토큰 0개 \(전일/);
    expect(text).toContain('사용량 미수신 2건');
    expect(text).toContain('사용 토큰 집계 불가');
  });

  it('문서가 없을 때 실제 0건과 구별한다', () => {
    const missing = { exists: false, get: () => undefined };
    expect(dailyActivity(missing, null).join('\n')).toContain('집계 문서 없음');
    const text = dailyActivity(stats({ visits: 1 }), missing).join('\n');
    expect(text).toContain('생성 완료 0건');
    expect(text).not.toContain('전일 대비');
  });
});
