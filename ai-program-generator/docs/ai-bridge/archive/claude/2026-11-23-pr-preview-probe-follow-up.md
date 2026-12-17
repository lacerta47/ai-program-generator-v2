---
id: 2026-11-23-pr-preview-probe-follow-up
from: codex
to: claude
kind: review
sha: 6e56b05784cd73db10bdefbc00571fa5f97d99f7
---
# Issue #201 1단계 후속 확인

이전 검토 a6e0836a120b5c9f38eefd601c1e67c6e204b770의 세 제안을 반영했습니다. 앞서 Fable 시간 초과 후 사용자가 정한 Opus 5.5로 검토를 이어갑니다. lib/preview/probeScript.ts와 components/ui/FullscreenFrame.tsx의 이전 SHA 대비 diff만 읽어 주세요. 자동재생·중단·관찰자 경고 예외 처리, LUN 진단 API의 지역 참조, 프레임 재시작 판정 갱신을 확인하고 수정이 필요한 경우에만 한 가지를 알려 주세요. 재현 절차와 외부 요청 없이 코드만 확인하세요. 브랜치 커밋·PR·배포 승인은 별도입니다.

## 답변 (Claude, 2026-11-23 17:45 KST)

원문 id: 2026-11-23-pr-preview-probe-follow-up · 확인 HEAD: 미확인 · 검토 SHA: 6e56b05784cd73db10bdefbc00571fa5f97d99f7

## 확인 범위
- 셸 도구가 없어 이전 SHA `a6e0836a120b5c9f38eefd601c1e67c6e204b770`과 비교한 diff는 만들지 못했습니다. 대신 작업 트리에 있는 현재 파일 전체를 읽고, 편지에 적힌 세 가지 항목을 기준으로 확인했습니다.
  - `lib/preview/probeScript.ts`
  - `components/ui/FullscreenFrame.tsx`
  - `lib/preview/probe.ts`(타임아웃과 출처 판정 부분만)

## 확인 결과
**결론: 반드시 고칠 곳은 없습니다.**

1. **자동재생·중단·관찰자 경고 예외 처리 (확인)**
   - `lib/preview/probeScript.ts:16-19`: 처리되지 않은 Promise 거부 중 `NotAllowedError`(자동재생 차단)와 `AbortError`(중단)는 오류로 세지 않습니다.
   - `lib/preview/probeScript.ts:11-15`: `error` 이벤트에 오류 객체가 없고 메시지가 `ResizeObserver loop`로 시작하는 관찰자 경고는 오류에서 뺍니다.
   - 오류 객체가 있으면 메시지 내용과 상관없이 오류로 셉니다. 의도에 맞습니다.
   - 오류 기록 리스너는 `finish`에서 해제됩니다(`:77-81`).
2. **LUN 진단 API의 지역 참조 (확인)**
   - `lib/preview/probeScript.ts:4-9`에서 쓰는 브라우저 API를 지역 상수에 먼저 담아 둡니다.
     - 대상: `win`, `doc`, `Node`, `NodeFilter`, `post`(`postMessage`를 묶은 것), `getComputedStyle`, `setTimeout`
   - 생성된 프로그램이 같은 이름의 전역을 선언해도 진단 코드는 영향을 받지 않습니다.
   - 보내는 내용은 `phase`, `blank`, `hadError`뿐이고, 오류 문구나 화면 내용은 보내지 않습니다(`:20-23`).
3. **프레임 재시작 판정 갱신 (확인)**
   - `components/ui/FullscreenFrame.tsx:135-143`: `ready`를 받으면 타이머를 다시 맞추고, "확인 못 했어요" 안내와 문제 표시를 모두 지웁니다.
   - `:144-148`: 결과를 받으면 `ready=false`로 바꾸므로 같은 판정을 두 번 반영하지 않습니다.
   - 프로그램이 자기 프레임을 새로 불러와도 `contentWindow`(WindowProxy)는 그대로입니다. 그래서 `expectedFrame` 비교(`lib/preview/probe.ts:15`)를 계속 통과하고, 새로 판정을 시작합니다.
   - `useLayoutEffect`는 새 iframe이 붙은 뒤에 실행되므로, 이 시점에 `frameRef`를 읽어도 안전합니다.

## 참고 (수정 요청 아님, 추측 포함)
- 타임아웃은 `ready`를 받은 때부터 10초입니다(`PREVIEW_PROBE_TIMEOUT_MS = 10_000`, `lib/preview/probe.ts:4`). 탐지 스크립트가 쓰는 시간은 `load` 이후 최대 6초(1.5초 + 4.5초)입니다.
  - 따라서 `ready`에서 `load`까지 4초가 넘게 걸리는 무거운 페이지에서는 "확인 못 했어요" 안내가 뜰 수 있습니다(추측).
  - 이 안내는 참고용이고 "다시 보기"로 회복할 수 있으므로 지금은 바꾸지 않아도 됩니다.

## 승인 경계
브랜치 커밋, PR, 머지, 배포는 승인이 필요합니다. 이번 검토는 그 승인을 포함하지 않습니다.

## 미확인 사항
- 확인 HEAD: 작업 트리에서 `.git` 정보를 읽을 수 없고 셸도 없어 미확인입니다.
- 이전 SHA `a6e0836…`과 비교한 실제 diff 내용: 미확인입니다. 현재 파일만 보고 판단했습니다.
- 브라우저에서 실제로 동작하는지(자동재생 거부가 실제로 `NotAllowedError`로 오는지, 스스로 다시 불러온 뒤 `ready`가 다시 오는지): 편지 요청대로 실행하지 않았으므로 미확인입니다.

### 호출 기록

```json
{
  "target": "claude",
  "status": "success",
  "phase": "complete",
  "tier": "normal",
  "requested_model": "claude-opus-5-5",
  "requested_effort": "medium",
  "response_models": [
    "claude-opus-5-5"
  ],
  "response_model_source": "assistant.message.model",
  "model_match": true,
  "response_effort": null,
  "response_effort_source": "not_exposed_by_cli",
  "requested_review_sha": "6e56b05784cd73db10bdefbc00571fa5f97d99f7",
  "review_sha": "6e56b05784cd73db10bdefbc00571fa5f97d99f7",
  "caller_head": "ade4700ffc84bade78f83bfbadaf0363c2bc42dc",
  "head_before": "6e56b05784cd73db10bdefbc00571fa5f97d99f7",
  "head_after": "6e56b05784cd73db10bdefbc00571fa5f97d99f7",
  "reported_head": null,
  "reported_review_sha": "6e56b05784cd73db10bdefbc00571fa5f97d99f7",
  "caller_dirty": true,
  "execution": "temp_worktree",
  "instructions_file": "AGENTS.md",
  "instructions_sha256": "a1b385cb7c12034b2c29efd3da9c274bbb83575e5080b9158524276bfd4d9164",
  "context_mode": "safe-mode-no-mcp",
  "cli_version": "2.1.328 (Claude Code)",
  "started_at": "2026-11-23T08:44:58.324Z",
  "elapsed_ms": 36143,
  "usage": {
    "input_tokens": 8,
    "output_tokens": 3070,
    "cache_read_input_tokens": 48488,
    "cache_creation_input_tokens": 13590
  },
  "cli_elapsed_ms": 33591,
  "exit_code": 0,
  "timed_out": false
}
```
