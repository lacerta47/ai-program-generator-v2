'use client';

import { useState } from 'react';
import { Eye, Code2, Copy, Check, Download, Upload, RotateCcw, Save, Sparkles, Search } from 'lucide-react';
import type { GeneratedCode } from '@/lib/ai/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { TextArea, HelpTip } from '@/components/ui/Field';
import LoadingDots from '@/components/ui/LoadingDots';
import BuilderBot from '@/components/ui/BuilderBot';
import FloatingShapes from '@/components/ui/FloatingShapes';
import FullscreenFrame from '@/components/ui/FullscreenFrame';
import CodeView from '@/components/ui/CodeView';
import EmptyParticles from '@/components/fx/EmptyParticles';
import { useToast } from '@/components/ui/Toast';
import { currentStage, STAGE_LABEL, STAGE_CONCEPT, STAGE_ORDER } from '@/lib/ai/streamStages';
import { Tip } from './Tip';
import LogicCard from '@/components/common/LogicCard';
import WorkHistoryControls from './WorkHistoryControls';
import PreviewRepairNotice, { previewRepairText } from './PreviewRepairNotice';
import type { PreviewProblem } from '@/lib/preview/probe';
import type { WorkHistory } from '@/lib/creator/workHistory';

type CodeTab = 'html' | 'css' | 'javascript';
type ResultTab = 'preview' | 'code';

interface Props {
  busy: boolean;
  waiting?: boolean;
  streamingPartial: Partial<GeneratedCode>;
  onCancel: () => void;
  hasCode: boolean;
  code: GeneratedCode;
  history: WorkHistory | null;
  onRestoreVersion: (id: number) => void;
  previewKey: string | number;
  resultTab: ResultTab;
  setResultTab: (t: ResultTab) => void;
  editing: { id: string; title: string; authorName: string } | null;
  saving: boolean;
  onSaveEdit: () => void;
  onUpload: () => void;
  onDownload: () => void;
  onReset: () => void;
  modifyWant: string;
  setModifyWant: (s: string) => void;
  modifyActual: string;
  setModifyActual: (s: string) => void;
  onModify: () => void;
  modifyRef: React.RefObject<HTMLTextAreaElement | null>;
  showChangeHint: boolean;
  onNeedLogin: () => void;
  photo?: string;
  /** 교육(#1) — 생성물 로직 설명. 있으면 미리보기 위에 카드로 표시. */
  logicSummary?: string;
  /** 교육(#2) — 사용한 컴퓨팅 개념 태그. 로직 카드에 배지로 표시. */
  conceptTags?: string[];
  conceptNotes?: Record<string, string>;
  /** 교육(#6) — AI가 제안하는 다음 도전. 고치기 '기대' 칸의 힌트(placeholder)로만 노출. */
  nextChallenge?: string;
  /** 교육(#7) — 이어만들기(포크)로 시작한 작품. 아직 재생성 전이면 '한 가지 바꾸기' 힌트 노출. */
  isRemix?: boolean;
}

/** 생성기 오른쪽 '결과' 패널 — 로딩/빈상태/결과(미리보기·코드·수정요청)를 담당. */
export default function ResultPanel({
  busy,
  waiting = false,
  streamingPartial,
  onCancel,
  hasCode,
  code,
  history,
  onRestoreVersion,
  previewKey,
  resultTab,
  setResultTab,
  editing,
  saving,
  onSaveEdit,
  onUpload,
  onDownload,
  onReset,
  modifyWant,
  setModifyWant,
  modifyActual,
  setModifyActual,
  onModify,
  modifyRef,
  showChangeHint,
  onNeedLogin,
  photo,
  logicSummary,
  conceptTags,
  conceptNotes,
  nextChallenge,
  isRemix,
}: Props) {
  // 고치기 '기대' 칸 힌트 우선순위: AI 다음 도전(#6) > 리믹스 '한 가지 바꾸기'(#7) > 기본 예시.
  const wantPlaceholder =
    nextChallenge ||
    (isRemix ? '예: 색을 바꿔요 · 더 빠르게 해요 · 규칙을 하나 바꿔요' : '예: 버튼을 누르면 점수가 1점 올라가길 원해');
  const [codeTab, setCodeTab] = useState<CodeTab>('html');
  const [copied, setCopied] = useState(false);
  const [previewProblem, setPreviewProblem] = useState<PreviewProblem | null>(null);
  const { toast } = useToast();

  function preparePreviewRepair(problem: PreviewProblem) {
    if (!modifyActual.trim()) setModifyActual(previewRepairText(problem).actual);
    if (!modifyWant.trim()) setModifyWant('처음 만들려던 화면이 보이고 잘 움직이게 해 줘.');
    modifyRef.current?.focus();
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code[codeTab] || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast('복사하지 못했어요. 코드를 길게 눌러 복사해 보세요.');
    }
  }

  return (
    <Card animate className="flex min-h-[70vh] flex-col gap-4" style={{ animationDelay: '60ms' }}>
      {busy ? (
        (() => {
          const stage = currentStage(streamingPartial);
          const liveCode = stage ? streamingPartial[stage] ?? '' : '';
          return (
            <div className="flex flex-1 flex-col gap-3">
              {/* 개념 내레이션 배너 — 지금 만드는 층 */}
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2.5 rounded-[var(--r-md)] border-2 border-brand/30 bg-brand-soft px-4 py-3"
              >
                <LoadingDots />
                <span className="text-[17px] text-brand-strong dark:text-brand">
                  {waiting ? '여러 친구가 만들고 있어요. 잠시 뒤 다시 시도해요.' : stage ? STAGE_LABEL[stage] : 'AI가 준비하고 있어요…'}
                </span>
              </div>
              {/* 3층 개념 칩(구조·스타일·동작) */}
              {!waiting && <div className="flex gap-1.5">
                {STAGE_ORDER.map((s) => (
                  <span
                    key={s}
                    className={`rounded-full px-3 py-1 text-[13px] font-medium ${
                      stage === s ? 'bg-brand text-brand-ink' : 'bg-surface-2 text-muted'
                    }`}
                  >
                    {STAGE_CONCEPT[s]}
                  </span>
                ))}
              </div>}
              {/* 라이브 강조 코드(미완성 → 포맷 생략). 토큰마다 낭독되지 않게 SR에서 숨김(진행은 위 배너가 안내) */}
              <div
                aria-hidden="true"
                className="min-h-0 flex-1 overflow-hidden rounded-[var(--r-md)] border-2 border-line"
              >
                {liveCode && stage ? (
                  <CodeView code={liveCode} language={stage} skipFormat className="h-full min-h-[44vh] bg-surface" />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-5">
                    <BuilderBot />
                    <LoadingDots label={waiting ? '잠시 기다려요' : stage ? STAGE_LABEL[stage] : 'AI가 준비하고 있어요…'} />
                  </div>
                )}
              </div>
              <Button variant="ghost" onClick={onCancel} className="self-center">
                {waiting ? '기다리기 취소' : '그만 만들기'}
              </Button>
            </div>
          );
        })()
      ) : !hasCode ? (
        <div className="relative flex flex-1 flex-col items-center justify-center gap-5 overflow-hidden rounded-[var(--r-md)] text-center">
          <EmptyParticles />
          <FloatingShapes />
          <div className="relative">
            <h3 className="mb-1 text-[22px]">여기에 프로그램이 나타나요</h3>
            <p className="max-w-[36ch] text-[17px] text-muted">
              만들고 싶은 프로그램을 적고{' '}
              <strong className="text-brand-strong dark:text-brand">프로그램 만들기</strong> 버튼을 눌러 보세요!
            </p>
          </div>
        </div>
      ) : (
        <>
          {history && !saving && (
            <WorkHistoryControls
              history={history}
              onRestore={onRestoreVersion}
              firstLabel={editing ? '게시판에 올린 작품' : undefined}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* 결과 탭 — 슬라이드 인디케이터 */}
            <div className="relative grid grid-cols-2 rounded-full border-2 border-line bg-surface-2 p-1">
              <span
                aria-hidden
                className="absolute inset-y-1 w-[calc(50%-4px)] rounded-full bg-brand transition-transform duration-200"
                style={{
                  transform: resultTab === 'preview' ? 'translateX(4px)' : 'translateX(calc(100% + 4px))',
                  transitionTimingFunction: 'var(--ease-out)',
                }}
              />
              <TabButton active={resultTab === 'preview'} onClick={() => setResultTab('preview')}>
                <Eye size={16} aria-hidden /> 미리보기
              </TabButton>
              <TabButton active={resultTab === 'code'} onClick={() => setResultTab('code')}>
                <Code2 size={16} aria-hidden /> 코드
              </TabButton>
            </div>
            <div className="flex flex-wrap gap-2">
              {editing ? (
                <Button variant="primary" onClick={onSaveEdit} disabled={saving || busy}>
                  <Save size={17} aria-hidden /> {saving ? '저장 중…' : '수정 저장'}
                </Button>
              ) : (
                <Button variant="soft" onClick={onUpload}>
                  <Upload size={17} aria-hidden /> 게시판에 올리기
                </Button>
              )}
              <Button variant="ghost" onClick={onDownload}>
                <Download size={17} aria-hidden /> 저장하기
              </Button>
              <Button variant="ghost" onClick={onReset} title={editing ? '편집 취소' : '계획서와 결과를 지우고 처음부터'}>
                <RotateCcw size={17} aria-hidden /> {editing ? '편집 취소' : '새로 만들기'}
              </Button>
            </div>
          </div>

          {showChangeHint && (
            <div
              role="status"
              className="anim-pop-in flex items-center gap-2 rounded-[var(--r-md)] border-2 border-grape/30 bg-grape-soft px-4 py-2.5 text-[15.5px] font-medium text-grape-ink"
            >
              <Search size={18} aria-hidden /> 무엇이 바뀌었을까요? 미리보기에서 찾아보세요!
            </div>
          )}

          <LogicCard logicSummary={logicSummary} conceptTags={conceptTags} conceptNotes={conceptNotes} code={code} />

          <div className="min-h-0 flex-1 overflow-hidden rounded-[var(--r-md)] border-2 border-line">
            {resultTab === 'preview' ? (
              <FullscreenFrame
                frameKey={previewKey}
                code={code}
                photo={photo}
                onNeedLogin={onNeedLogin}
                onPreviewProblem={setPreviewProblem}
                title="내가 만든 프로그램 미리보기"
                className="h-full min-h-[52vh] w-full"
              />
            ) : (
              <div className="flex h-full flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-line bg-surface-2 px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {(['html', 'css', 'javascript'] as CodeTab[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => setCodeTab(t)}
                        className={`press min-h-11 min-w-11 rounded-full px-3.5 text-[14px] font-medium ${
                          codeTab === t
                            ? 'bg-brand text-brand-ink'
                            : 'text-muted hover:bg-brand-soft hover:text-brand-strong'
                        }`}
                      >
                        {t === 'javascript' ? 'JS' : t.toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <Button variant="ghost" onClick={handleCopy} className="border-0 px-3 text-[14px]">
                    {copied ? (
                      <span className="anim-pop inline-flex items-center gap-1 text-mint-ink">
                        <Check size={15} aria-hidden /> 복사했어요!
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Copy size={15} aria-hidden /> 코드 복사
                      </span>
                    )}
                  </Button>
                </div>
                <CodeView code={code[codeTab]} language={codeTab} className="min-h-[44vh] flex-1 bg-surface" />
              </div>
            )}
          </div>

          {resultTab === 'preview' && previewProblem && (
            <PreviewRepairNotice problem={previewProblem} onHelp={() => preparePreviewRepair(previewProblem)} />
          )}

          {/* 수정 요청(디버깅 대화) — 기대(필수) + 실제(선택) */}
          <div className="flex flex-col gap-2.5 rounded-[var(--r-md)] bg-surface-2 p-4">
            <div className="flex items-center gap-1.5 text-[17px] font-medium text-muted">
              <Sparkles size={16} className="text-grape" aria-hidden />
              고치고 싶은 게 있나요? 어떻게 되면 좋을지 말해 보세요
              <HelpTip>
                <Tip
                  lead="바라는 모습을 적고, 지금 뭐가 이상한지도 알려주면 더 잘 고쳐요. 여러 번 고쳐도 돼요!"
                  examples={['버튼을 누르면 점수가 올라가길 원해 / 지금은 눌러도 그대로야', '배경을 분홍색으로 바꿔 줘', '점수가 화면에 보이게 해 줘']}
                />
              </HelpTip>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[17px] font-medium text-ink">어떻게 되길 원해?</span>
              <TextArea
                ref={modifyRef}
                value={modifyWant}
                onChange={(e) => setModifyWant(e.target.value)}
                placeholder={wantPlaceholder}
                rows={2}
                maxLength={2000}
                aria-label="어떻게 되길 원해? (바라는 모습)"
                className="min-h-12"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[17px] font-medium text-muted">지금은 어떻게 돼? <span className="text-[14px] font-normal">(없으면 비워도 돼요)</span></span>
              <TextArea
                value={modifyActual}
                onChange={(e) => setModifyActual(e.target.value)}
                placeholder="예: 눌러도 점수가 그대로예요"
                rows={2}
                maxLength={2000}
                aria-label="지금은 어떻게 돼? (지금 모습, 선택)"
                className="min-h-12"
              />
            </div>
            <Button variant="primary" onClick={onModify} disabled={busy} className="self-end">
              고쳐 줘!
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`relative z-10 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-[15px] font-medium transition-colors duration-200 ${
        active ? 'text-brand-ink' : 'text-muted hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
