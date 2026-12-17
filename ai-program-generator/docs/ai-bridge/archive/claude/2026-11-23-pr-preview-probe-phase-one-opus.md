---
id: 2026-11-23-pr-preview-probe-phase-one-opus
from: codex
to: claude
kind: review
sha: a6e0836a120b5c9f38eefd601c1e67c6e204b770
---
# Issue #201 1단계 로컬 구현 검토

기준 main ade4700. 승인 범위는 워크트리 구현과 검증입니다. 이 SHA는 브리지 읽기용 로컬 스냅샷이고 브랜치 커밋 또는 푸시는 하지 않았습니다. lib/preview/{probe,probeScript}.ts, components/ui/FullscreenFrame.tsx, app/api/preview/[id]/route.ts, 만들기/골라서 만들기의 안내 및 수정 입력 연결을 짧게 검토해 주세요. 예상되는 오판, 프레임 수명·캐시 갱신, 메시지와 수정 입력 경계를 우선 확인하세요. 위험도 높은 실제 결함과 최소 수정만 최대 3개 적어 주세요. 코드 동작을 재현하는 공격 절차나 외부 요청은 필요 없습니다.

## 답변 (Claude, 2026-11-23 17:40 KST)

원문 id: 2026-11-23-pr-preview-probe-phase-one-opus · 확인 HEAD: 미확인 · 검토 SHA: a6e0836a120b5c9f38eefd601c1e67c6e204b770

## [요청] 위험도 높은 실제 결함과 최소 수정

실제 결함으로 볼 만한 것은 2개입니다. 3번은 남겨 둘 만한 낮은 위험 항목입니다.

### 1. 흔한 무해 이벤트를 '문제'로 잘못 판정함 (`lib/preview/probeScript.ts:4,68-69`)
- **확인 사실:** 페이지 전체의 `error`와 `unhandledrejection`이 모두 `hadError = true`가 됩니다. 결과는 `error`로 판정되고, 아이에게 "문제가 생긴 것 같아요" 안내가 뜹니다.
- **추측(브라우저 동작 기반):** 다음 두 경우에 자주 잘못 판정할 수 있습니다.
  - 게임이 불러오면서 바로 `audio.play()`를 부르면, 자동재생 차단으로 `NotAllowedError`가 처리되지 않은 채 남습니다.
  - Chrome의 "ResizeObserver loop …" 경고는 `event.error === null`인 `error` 이벤트로 들어옵니다.
- **최소 수정:**
  - `error` 이벤트는 `event.error`가 있을 때만 기록합니다.
  - `unhandledrejection`은 `reason?.name`이 `NotAllowedError` 또는 `AbortError`이면 무시합니다.
  - 이 걸러내기 조건을 단위 테스트로 묶습니다. 테스트하려면 판정 조건을 순수 함수로 빼야 합니다.

### 2. 생성 코드의 전역 이름이 프로브를 망가뜨림 (`probeScript.ts:7,12,17,27-38`)
- **확인 사실:** 프로브는 실행할 때마다 `parent`, `Node`, `NodeFilter`, `innerWidth`, `getComputedStyle`, `setTimeout`, `addEventListener` 같은 전역 이름을 그때그때 찾습니다. 생성 코드가 맨 위에 `class Node {}`나 `let parent = …`를 선언하면, 그 이름이 프로브 쪽에서도 생성 코드의 것으로 바뀝니다. 미로나 연결 리스트 게임에서 `class Node`는 흔합니다.
  - `Node.TEXT_NODE`가 `undefined`가 되면, 텍스트 노드에 `getBoundingClientRect`를 부르다 TypeError가 납니다.
  - `parent.postMessage`도 TypeError가 납니다.
  - 어느 쪽이든 결과 메시지가 오지 않습니다. 10초 뒤 "확인하지 못했어요" 배너만 뜹니다. 빈 화면으로 잘못 판정하지는 않지만 진단이 되지 않습니다.
- **최소 수정:**
  - 프로브 IIFE 첫머리에서 필요한 값을 지역 변수로 미리 잡아 둡니다. 예: `const w = window, post = w.parent.postMessage.bind(w.parent), TEXT = 3, ELEMENT = 1, SHOW = 0x1|0x4, gcs = w.getComputedStyle.bind(w), st = w.setTimeout.bind(w)`.
  - `hasContent()`를 `try/catch`로 감쌉니다. 예외가 나면 판정할 수 없는 것으로 보고 `blank: false`를 보냅니다(400개 상한과 같은 원칙).

### 3. (낮음) 프레임 수명: 첫 결과를 받은 뒤 다시 측정하지 않음 (`components/ui/FullscreenFrame.tsx:140`)
- **확인 사실:** 결과를 한 번 받으면 리스너를 제거합니다. 생성 코드가 `location.reload()`로 재시작하면 프레임 안에서 프로브가 다시 돌지만, 그 결과는 버려지고 이전 판정이 그대로 남습니다.
- 안내일 뿐이므로 1단계에서는 그대로 두어도 됩니다. 고친다면 `ready`를 다시 받을 때 상태를 초기화하고 리스너를 유지하면 됩니다.

## 확인했지만 결함이 아닌 부분
- **메시지 경계:**
  - `readPreviewProbe`는 `source`, `origin === 'null'`, `type`, `v`, 불리언 형식을 검증합니다.
  - 보내는 데이터는 불리언뿐입니다.
  - 수정 입력에는 `previewRepairText`의 고정 문구만 들어갑니다(`ResultPanel.tsx:108-112`, `SurveyWizard.tsx:437-441`). 프레임 안의 내용은 입력창으로 넘어오지 않습니다.
  - 같은 프레임의 생성 코드는 메시지를 위조할 수 있습니다. 하지만 안내 표시에만 영향을 주므로 문제로 보지 않았습니다.
- **캐시와 수명:**
  - 미리보기 id 캐시는 `?probe=1`과 상관없습니다. 서버 문서는 GET 시점에 프로브를 붙여 만듭니다(`lib/preview-store.ts:72`). 응답은 `no-store`입니다(`lib/server/previewHeaders.ts:50`).
  - 탭 전환이나 수정 중에는 프레임이 언마운트되고, 다시 마운트되면 `onPreviewProblem(null)`로 초기화됩니다.
  - 리스너는 `useLayoutEffect`에서 붙으므로 iframe의 `ready`보다 먼저 준비됩니다.
- **라우트:** `app/api/preview/[id]/route.ts`의 403/404 응답에는 프로브가 붙지 않습니다(`lib/preview/route.test.ts:36-44`). `sandbox="allow-scripts"`와 서로 다른 출처로 띄우는 방식도 유지됩니다.
- **판정이 놓칠 수 있는 경우(추측):** `::before`/`::after`로만 그린 내용이나, 화면 전체를 덮는 단색 div 하나뿐인 작품은 빈 화면으로 판정될 수 있습니다. 드물 것으로 보고 이번 우선순위에서는 뺐습니다.

## 미확인 사항
- 작업 트리의 HEAD는 셸 도구가 없어 직접 확인하지 못했습니다.
- 테스트, 린트, 타입 검사, 빌드는 실행하지 않았습니다(읽기 전용).
- 1·2번은 코드를 읽고 판단한 것입니다. 실제 브라우저에서 재현하지는 않았습니다.
- `scripts/ai-bridge/` 쪽 변경은 이번 범위에서 보지 않았습니다.
- 브랜치 커밋, PR, 머지는 승인이 필요합니다.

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
  "requested_review_sha": "a6e0836a120b5c9f38eefd601c1e67c6e204b770",
  "review_sha": "a6e0836a120b5c9f38eefd601c1e67c6e204b770",
  "caller_head": "ade4700ffc84bade78f83bfbadaf0363c2bc42dc",
  "head_before": "a6e0836a120b5c9f38eefd601c1e67c6e204b770",
  "head_after": "a6e0836a120b5c9f38eefd601c1e67c6e204b770",
  "reported_head": null,
  "reported_review_sha": "a6e0836a120b5c9f38eefd601c1e67c6e204b770",
  "caller_dirty": true,
  "execution": "temp_worktree",
  "instructions_file": "AGENTS.md",
  "instructions_sha256": "a1b385cb7c12034b2c29efd3da9c274bbb83575e5080b9158524276bfd4d9164",
  "context_mode": "safe-mode-no-mcp",
  "cli_version": "2.1.328 (Claude Code)",
  "started_at": "2026-11-23T08:38:25.626Z",
  "elapsed_ms": 98367,
  "usage": {
    "input_tokens": 12,
    "output_tokens": 9254,
    "cache_read_input_tokens": 114828,
    "cache_creation_input_tokens": 36658
  },
  "cli_elapsed_ms": 96185,
  "exit_code": 0,
  "timed_out": false
}
```
