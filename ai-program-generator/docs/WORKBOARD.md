# 협업 작업판

2026-11-19 KST 기준. 선점·진행 상태의 원본은 GitHub Issue이고 이 파일은 해당 브랜치 시점의 스냅샷이다. main 병합 금지 기간에는 이 표만 바꿔 공용 상태가 갱신됐다고 판단하지 않는다. 상세 로그와 완료 항목을 계속 누적하지 않는다.

| 작업 | 담당 | 브랜치 | 상태 | 다음 행동·막힘 | Issue / PR |
|---|---|---|---|---|---|
| 일일 통계 메일 세분화 | Codex | codex/lun-daily-mail | 1차 운영 지표 로컬 적용, 미배포 | [메일 예시](../lib/server/__snapshots__/daily-mail.ko.txt) 확인 | [#215](https://github.com/lacerta47/ai-program-generator-v2/issues/215) |
| 퀴즈·룰렛 선택 충돌과 실행 검사 | Codex → Claude 리뷰 | codex/easy-quiz-roulette | 재검증 7/10, 남은 3건 수정 후 3/3 | [전후 판정](quiz-roulette-retest-20261122.md). PR에서 검토 | [#192](https://github.com/lacerta47/ai-program-generator-v2/issues/192) |
| 미로·수족관 선택 반영과 실행 검사 | Codex → Claude 검토 | codex/easy-maze-aquarium | 미로 완주·재시작 5/5, 수족관 새 원본 모바일 6/6 | [전후 결과와 재점검](maze-aquarium-retest-20261122.md). PR 검토 | [#194](https://github.com/lacerta47/ai-program-generator-v2/issues/194) |
| 브리지 모델·응답 증거·공통 지침 | Codex·Claude | main | #184·#186 반영 | 일반·높은 영향 호출 설정과 검토 SHA별 작업 트리는 활성화. Codex의 실제 응답 모델은 CLI 미제공 | [#184](https://github.com/lacerta47/ai-program-generator-v2/pull/184) · [#186](https://github.com/lacerta47/ai-program-generator-v2/pull/186) |
| 협업·작업 교대 연습 | Codex ↔ Claude | codex/claude-cooperation-drill | 연습 완료·초안 검토 | 다음 작업은 해당 Issue에서 담당·검토 SHA를 확인. 역방향 Windows 파일 읽기 제한은 미해결 | [#189](https://github.com/lacerta47/ai-program-generator-v2/issues/189) · [초안 #190](https://github.com/lacerta47/ai-program-generator-v2/pull/190) |
| 원본 다섯 작업 폴더 조사·로컬 보존 | Codex | codex/cooperation-rules | 백업 검증 완료 | 원본 전환·삭제는 범위 밖. 로컬 전용 자료는 유지 | [#176](https://github.com/lacerta47/ai-program-generator-v2/issues/176) |
| 운영 메일 보존 | Codex | codex/preserve-operations-email | 초안 PR에 보존 | 로컬 테스트·타입·빌드 통과, 실제 발송 안 함 | [#177](https://github.com/lacerta47/ai-program-generator-v2/pull/177) |
| 과거 운영 검증 기록 보존 | Codex | codex/preserve-validation-records | 초안 PR에 보존 | 2026-11-02~03 기록이며 현재 정상 판정 아님 | [#178](https://github.com/lacerta47/ai-program-generator-v2/pull/178) |
| 미로·수족관 품질 후속 보존 | Codex | codex/preserve-maze-aquarium | 초안 PR에 보존 | 로컬 검사 통과, 새 지침 실제 생성 효과는 미검증 | [#179](https://github.com/lacerta47/ai-program-generator-v2/pull/179) |
| 모델 배정 연구 메모 보존 | Codex | codex/preserve-model-routing-notes | 초안 PR에 보존 | 역사적 가격·후보이며 운영 정책 미적용 | [#180](https://github.com/lacerta47/ai-program-generator-v2/pull/180) |
| 협업 규칙·결정 형식 | Codex·Claude | main | 대체 PR #184 반영 | 최신 승인 경계와 작업 규칙은 COLLABORATION.md 참고 | [#184](https://github.com/lacerta47/ai-program-generator-v2/pull/184) |
| 계정별 설문 후속 | 별도 기존 세션 | codex/survey-profile-access | 별도 경로에서 병합됨 | 22:15 KST main 반영 확인. 이번 세션은 해당 폴더·main을 변경하지 않음 | [#175](https://github.com/lacerta47/ai-program-generator-v2/pull/175) |
| CHANGELOG 재생성·기본 폴더 전환 | Claude 담당으로 전달됨 | 미확인 | 이번 작업 범위 밖 | 지침 통합은 새 사용자 지시로 #182에서 구현. 전환 전 보존 확인 필요 | [#173](https://github.com/lacerta47/ai-program-generator-v2/pull/173) 원 제안 |
| 나머지 8개 유형의 선택지·실행 검사 | Codex → Claude 제안 검토 | codex/easy-remaining-types | 최종 재생성 2건 두 폭 통과 | [유형별 점검](easy-remaining-types-20261122.md), PR 검토 | [#196](https://github.com/lacerta47/ai-program-generator-v2/issues/196) · [PR #197](https://github.com/lacerta47/ai-program-generator-v2/pull/197) |
| 미리보기 빈 화면·실행 오류 자동 판정(1단계) | Codex → Claude 리뷰(high) | codex/preview-blank-probe | 착수 대기 | [작업 지시서](preview-blank-probe-20261123.md). 쿼터 제외 여부는 사용자 결정 대기 | [#201](https://github.com/lacerta47/ai-program-generator-v2/issues/201) |

갱신 시 각 행에 담당·브랜치·상태·다음 행동·Issue/PR을 기록한다. 종료된 행은 Issue에 결과를 남긴 뒤 다음 정리 때 제거한다. 멈춘 작업에는 막힌 이유를 쓰고, 다른 세션의 작업 상태를 추측해 변경하지 않는다.
