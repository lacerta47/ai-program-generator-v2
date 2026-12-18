/**
 * 사용자에게 메시지를 그대로 보여줘도 안전한(내부 구현 정보가 없는) 오류.
 *
 * /api/generate 스트림은 이 타입일 때만 e.message를 클라에 전달하고,
 * 그 밖의 오류(raw Gemini/SDK 에러, 환경변수 누락 등)는 내부 정보 노출을 막기 위해
 * 일반 메시지로 치환한다. (외부 취약점 분석 B4)
 */
export class UserFacingError extends Error {
  readonly userFacing = true as const;
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

/** 무료 할당량 소진(양 모델 모두 429) — UserFacingError의 특수형. 소진을 코드로 구별하기 위함(cron 등). */
export class QuotaExhaustedError extends UserFacingError {}

export class ProviderHttpError extends Error {
  constructor(readonly status: number) {
    super(`BizRouter HTTP ${status}`);
  }
}

export class GenerationBusyError extends UserFacingError {
  constructor() { super('지금 여러 친구가 만들고 있어요. 잠깐 기다린 뒤 다시 눌러 주세요.'); }
}

/**
 * 생성 코드 게이트(validateCode) 탈락 — UserFacingError의 특수형.
 * reason은 집계용 짧은 키(swallowed·syntax·missingId·undefinedRef·missingClass), detail은 로그용 원문.
 * 라우트가 이 타입을 보고 stats/{day}에 탈락 건수·사유를 누적한다(일일 리포트에서 오탐 감시).
 */
export class GateError extends UserFacingError {
  constructor(
    message: string,
    readonly reason: string,
    readonly detail: string,
  ) {
    super(message);
    this.name = 'GateError';
  }
}
