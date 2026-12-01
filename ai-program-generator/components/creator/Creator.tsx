'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Wand2, Lightbulb, Pencil, GitFork } from 'lucide-react';
import type { GeneratedCode, GenerationMeta } from '@/lib/ai/types';
import { type PlanFields, EMPTY_PLAN } from '@/lib/firebase/types';
import { requestGenerateStream } from '@/lib/client/generate';
import { updatePostContent } from '@/lib/firebase/posts';
import { ProfanityError } from '@/lib/moderation';
import { downloadProgram } from '@/lib/client/postActions';
import { EXAMPLE_PLANS, type ExamplePlan } from '@/lib/examples';
import { useAuth } from '@/components/auth/AuthProvider';
import LoginDialog from '@/components/auth/LoginDialog';
import UploadDialog from '@/components/board/UploadDialog';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Chip, { CHIP_COLORS } from '@/components/ui/Chip';
import { TextInput, TextArea, Label, HelpTip } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { useGenerationSuccess } from '@/components/common/GenerationFeedback';
import { playSuccess } from '@/lib/client/sound';
import { buildGeneratePrompt, buildModifyPrompt } from './prompts';
import { buildDebugRequest } from '@/lib/ai/fixRequest';
import { composeHow, parseHow, EMPTY_HOW, type HowParts } from '@/lib/creator/howScaffold';
import { useCreatorSource } from './useCreatorSource';
import { Tip } from './Tip';
import ResultPanel from './ResultPanel';
import PhotoUpload from './PhotoUpload';
import { GENERATION_PHOTO_INPUT_ENABLED } from '@/lib/ai/generationPrivacy';
import { useWorkSessionKey } from './useWorkSessionKey';
import { addWorkRevision, selectWorkVersion, startWork, type WorkHistory, type WorkSnapshot } from '@/lib/creator/workHistory';

type ResultTab = 'preview' | 'code';

const EMPTY_CODE: GeneratedCode = { html: '', css: '', javascript: '' };
const DRAFT_KEY = 'lun:create-draft';

export default function Creator() {
  const { user } = useAuth();
  const sessionKey = useWorkSessionKey(user?.uid ?? null);
  return <CreatorSession key={sessionKey} restoreDraft={sessionKey === 0} />;
}

function CreatorSession({ restoreDraft }: { restoreDraft: boolean }) {
  const [plan, setPlan] = useState<PlanFields>(EMPTY_PLAN);
  const [draftAtRestore, setDraftAtRestore] = useState<PlanFields | null>(null);
  // 동작(how) 구조화 3칸(교육 Phase 1-b) — plan.how와 합성/역파싱으로 동기화(로컬 원본은 이 3칸)
  const [how3, setHow3] = useState<HowParts>(EMPTY_HOW);
  const [history, setHistory] = useState<WorkHistory | null>(null);
  const [loading, setLoading] = useState<'idle' | 'generating' | 'modifying'>('idle');
  const [waiting, setWaiting] = useState(false);
  const [streamingPartial, setStreamingPartial] = useState<Partial<GeneratedCode>>({});
  const [resultTab, setResultTab] = useState<ResultTab>('preview');
  // 고치기(디버깅 대화) — 기대(want, 필수) + 실제(actual, 선택)
  const [modifyWant, setModifyWant] = useState('');
  const [modifyActual, setModifyActual] = useState('');
  // 고치기 성공 후 '무엇이 바뀌었을까?' 성찰 힌트
  const [showChangeHint, setShowChangeHint] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  const { user, loading: authLoading, isStudent, isTeacher } = useAuth();
  const { toast } = useToast();
  const notifyGenerationSuccess = useGenerationSuccess();
  const router = useRouter();
  const nameRef = useRef<HTMLInputElement>(null);
  const modifyRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const current = history?.current;
  const code = current?.code ?? EMPTY_CODE;
  const meta = current?.meta;
  const usesRestoredPlan = Boolean(current && draftAtRestore === plan);
  const editPlan = usesRestoredPlan && current ? current.plan : plan;
  const hasCode = Boolean(code.html || code.css || code.javascript);
  const busy = loading !== 'idle';

  useEffect(() => () => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  // ?edit= / ?fork= URL 소스 로딩은 훅으로 분리(불러온 값만 받아 생성 상태에 반영).
  const applyLoaded = (d: WorkSnapshot) => {
    abortRef.current?.abort();
    abortRef.current = null;
    setWaiting(false);
    setLoading('idle');
    setStreamingPartial({});
    setPlan(d.plan);
    setDraftAtRestore(null);
    setHow3(parseHow(d.plan.how)); // 동작 3칸 복원(마커 있으면 분해, 없으면 ①칸 폴백)
    setHistory(startWork(d));
    setModifyWant('');
    setModifyActual('');
    setShowChangeHint(false);
    setPhoto(d.photo);
    setResultTab('preview');
    setPreviewKey((k) => k + 1);
  };
  const { editing, forkSource, clearSource } = useCreatorSource(applyLoaded);

  // 만들기 폼 임시저장(새로 만들 때만 — 편집/이어만들기는 실제 내용을 불러오므로 제외).
  // 새로고침·실수로 나가도 계획서가 사라지지 않게 localStorage에 보관하고, 다음 방문 시 조용히 복원.
  const draftMode = () => {
    const p = new URLSearchParams(window.location.search);
    // ?from=easy(브릿지 핸드오프) 중엔 로컬 draft 복원/저장을 멈춰 충돌 방지 — URL 정리 후 다시 정상 동작.
    return !p.get('edit') && !p.get('fork') && p.get('from') !== 'easy';
  };
  const draftRestored = useRef(false);
  useEffect(() => {
    if (draftRestored.current) return;
    draftRestored.current = true;
    if (!restoreDraft || !draftMode()) return;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<PlanFields>;
      if (Object.values(saved).some((v) => typeof v === 'string' && v.trim())) {
        setPlan({ ...EMPTY_PLAN, ...saved });
        setHow3(parseHow(saved.how ?? '')); // 임시저장 복원 시 동작 3칸도 복원
        toast('이어서 작성할 수 있어요');
      }
    } catch {}
    // 최초 1회만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!draftMode()) return;
    const has = Object.values(plan).some((v) => v.trim());
    const t = setTimeout(() => {
      try {
        if (has) localStorage.setItem(DRAFT_KEY, JSON.stringify(plan));
        else localStorage.removeItem(DRAFT_KEY);
      } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [plan]);

  async function handleSaveEdit() {
    if (!editing || !current || busy || saving) return;
    setSaving(true);
    try {
      await updatePostContent(editing.id, {
        title: editing.title,
        authorName: editing.authorName || '익명',
        plan: editPlan,
        code: current.code,
        prompt: current.genPrompt,
        updatedAt: Date.now(),
      });
      toast('작품을 고쳐서 저장했어요!', 'success');
      router.push(`/board?post=${editing.id}`);
    } catch (e) {
      console.error('작품 수정 저장 실패:', e);
      if (e instanceof ProfanityError) {
        toast(e.message);
      } else {
        toast('저장하지 못했어요. 인터넷 연결이나 권한을 확인해 주세요.');
      }
    } finally {
      setSaving(false);
    }
  }

  const setField = (key: keyof PlanFields, value: string) => {
    if (waiting) abortRef.current?.abort();
    setPlan((prev) => ({ ...prev, [key]: value }));
  };

  // 동작 3칸 중 한 칸 갱신 → 3칸 상태 + plan.how(합성 결과) 동시 반영
  const setHowPart = (key: keyof HowParts, value: string) => {
    const nextHow = { ...how3, [key]: value };
    setHow3(nextHow);
    setField('how', composeHow(nextHow));
  };

  function handleCancel() {
    abortRef.current?.abort();
  }

  async function handleGenerate() {
    if (abortRef.current || saving) return;
    if (authLoading) {
      toast('잠깐만요, 준비 중이에요…');
      return;
    }
    if (!user) {
      toast('로그인하면 프로그램을 만들 수 있어요!');
      setLoginOpen(true);
      return;
    }
    if (!plan.name.trim()) {
      toast('프로그램 이름을 먼저 적어 주세요!');
      nameRef.current?.focus();
      return;
    }
    const promptText = buildGeneratePrompt(plan);
    setStreamingPartial({});
    setResultTab('code'); // 스트림 중 코드 탭에서 라이브 표시
    setLoading('generating');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let nextMeta: GenerationMeta | null = null;
    try {
      const result = await requestGenerateStream(promptText, 'generate', 'default', {
        signal: ctrl.signal,
        onWaiting: (value) => { if (abortRef.current === ctrl) setWaiting(value); },
        onDelta: (partial) => { if (abortRef.current === ctrl) setStreamingPartial(partial); },
        onMeta: (value) => { nextMeta = value; },
        photo: photo ?? undefined,
      });
      if (abortRef.current !== ctrl || ctrl.signal.aborted) return;
      const attachedPhoto = GENERATION_PHOTO_INPUT_ENABLED ? photo : null;
      setPhoto(attachedPhoto);
      setHistory(startWork({ code: result, plan, genPrompt: promptText, photo: attachedPhoto, meta: nextMeta }));
      setDraftAtRestore(null);
      setShowChangeHint(false);
      setModifyWant('');
      setModifyActual('');
      setResultTab('preview');
      setPreviewKey((k) => k + 1);
      playSuccess();
      notifyGenerationSuccess('create', user.uid, '우와! 멋진 프로그램을 완성했어요!');
    } catch (e) {
      if (!ctrl.signal.aborted && !(e instanceof Error && e.name === 'AbortError')) {
        toast(e instanceof Error ? e.message : '만들다가 문제가 생겼어요. 다시 해볼까요?');
      }
    } finally {
      finishRequest(ctrl);
    }
  }

  async function handleModify() {
    if (abortRef.current || saving || !history) return;
    if (authLoading) {
      toast('잠깐만요, 준비 중이에요…');
      return;
    }
    if (!user) {
      toast('로그인하면 프로그램을 고칠 수 있어요!');
      setLoginOpen(true);
      return;
    }
    if (!modifyWant.trim()) {
      toast('어떻게 되길 원하는지 먼저 적어 주세요!');
      modifyRef.current?.focus();
      return;
    }
    const request = buildDebugRequest(modifyWant, modifyActual);
    const base = history.current;
    // 복원 뒤 그대로 고치면 복원본 기준, 계획서를 다시 편집했다면 새 입력 기준.
    const modifyPlan = editPlan;
    setLoading('modifying');
    setStreamingPartial({});
    setResultTab('code');
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let nextMeta: GenerationMeta | null = null;
    try {
      const result = await requestGenerateStream(buildModifyPrompt(modifyPlan, base.code, request), 'modify', 'default', {
        signal: ctrl.signal,
        onWaiting: (value) => { if (abortRef.current === ctrl) setWaiting(value); },
        onDelta: (partial) => { if (abortRef.current === ctrl) setStreamingPartial(partial); },
        onMeta: (value) => { nextMeta = value; },
        photo: photo ?? undefined,
      });
      if (abortRef.current !== ctrl || ctrl.signal.aborted) return;
      setHistory(addWorkRevision(history, {
        code: result,
        plan: modifyPlan,
        genPrompt: `${base.genPrompt}\n\n[수정 요청]: ${request}`.slice(-40000),
        photo,
        meta: nextMeta,
      }, modifyWant.trim()));
      setModifyWant('');
      setModifyActual('');
      setShowChangeHint(true);
      setResultTab('preview');
      setPreviewKey((k) => k + 1);
      playSuccess();
      toast('원하는 대로 고쳐봤어요!', 'success');
    } catch (e) {
      if (!ctrl.signal.aborted && !(e instanceof Error && e.name === 'AbortError')) {
        toast(e instanceof Error ? e.message : '고치다가 문제가 생겼어요. 다시 해볼까요?');
      }
    } finally {
      finishRequest(ctrl);
    }
  }

  function finishRequest(ctrl: AbortController) {
    if (abortRef.current !== ctrl) return;
    abortRef.current = null;
    setWaiting(false);
    setStreamingPartial({});
    setLoading('idle');
    setResultTab('preview');
  }

  function restoreVersion(id: number) {
    if (!history || busy || saving) return;
    const restored = selectWorkVersion(history, id);
    if (restored === history) return;
    setHistory(restored);
    setDraftAtRestore(plan);
    setPhoto(restored.current.photo);
    setShowChangeHint(false);
    setResultTab('preview');
    setPreviewKey((key) => key + 1);
    toast('이전 작품으로 돌아왔어요. 미리보기가 처음부터 시작돼요.', 'success');
  }

  // 예시 이름(칩)을 누르면 바로 폼을 채운다(별도 '가져오기' 버튼 없이 1클릭).
  function applyExample(ex: ExamplePlan) {
    if (waiting) abortRef.current?.abort();
    setPlan({ name: ex.name, look: ex.look, usage: ex.usage, how: ex.how, etc: ex.etc });
    setHow3(parseHow(ex.how)); // 예시의 동작을 3칸으로 분해해 스캐폴드 시연
  }

  function handleDownload() {
    if (current) downloadProgram(current.code, editing?.title || current.plan.name || '내작품', toast, photo ?? undefined);
  }

  function handleReset() {
    setPlan(EMPTY_PLAN);
    setDraftAtRestore(null);
    setHow3(EMPTY_HOW);
    setHistory(null);
    setModifyWant('');
    setModifyActual('');
    setShowChangeHint(false);
    setPhoto(null); // '처음부터'라는 문구대로 사진도 초기화(안 지우면 다음 생성에 그대로 실림)
    setResultTab('preview');
    clearSource();
    nameRef.current?.focus();
  }

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-[minmax(360px,5fr)_minmax(0,7fr)]">
      {editing && (
        <div className="anim-pop-in flex items-center gap-2 rounded-[var(--r-md)] border-2 border-brand/40 bg-brand-soft px-4 py-2.5 text-[15px] text-brand-strong lg:col-span-2 dark:text-brand">
          <Pencil size={16} aria-hidden />
          <span className="truncate">
            <strong>{editing.title}</strong> 작품을 고치는 중이에요. 다 고치면 <strong>수정 저장</strong>을 눌러요.
          </span>
        </div>
      )}
      {/* 리믹스(이어만들기) 안내 — 원작자 크레딧 + '한 가지 바꾸기' 프레임(교육 #7). 편집 중엔 안 띄움. */}
      {forkSource && !editing && (
        <div className="anim-pop-in flex items-center gap-2 rounded-[var(--r-md)] border-2 border-grape/40 bg-grape-soft px-4 py-2.5 text-[15px] text-grape-ink lg:col-span-2">
          <GitFork size={16} aria-hidden />
          <span>
            <strong>{forkSource.author}</strong>의 작품을 이어받았어요! 그대로 두지 말고 <strong>한 가지씩</strong> 바꿔서 나만의 작품으로 만들어 봐요.
          </span>
        </div>
      )}
      {/* 왼쪽: 계획서 */}
      <Card animate className="flex flex-col gap-4 self-start">
        <div className="flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-brand-soft text-brand-strong dark:text-brand">
            <Lightbulb size={20} aria-hidden />
          </span>
          <h2 className="break-keep text-[25px]">어떤 프로그램을 만들까요?</h2>
        </div>
        {usesRestoredPlan && current?.plan !== plan && (
          <p role="status" className="text-[17px] text-muted">
            적어 둔 계획서는 그대로예요. 이 상태에서 고치거나 저장하면 되돌린 작품의 계획서를 써요.
          </p>
        )}

        <Label
          htmlFor="creator-name"
          text="프로그램 이름"
          required
          tip={<Tip lead="무엇을 하는 프로그램인지 한눈에 보이게 짧게 지어요." examples={['구구단 퀴즈 게임', '움직이는 강아지 그림판', '나만의 비밀 일기장']} />}
        >
          <TextInput
            id="creator-name"
            ref={nameRef}
            value={plan.name}
            onChange={(e) => setField('name', e.target.value)}
            placeholder="예: 간단한 메모장"
            maxLength={2000}
          />
        </Label>
        <Label
          htmlFor="creator-look"
          text="어떻게 생겼나요? (색깔, 모양)"
          tip={<Tip lead="색깔·모양·크기를 자세히 말할수록 상상한 모습과 비슷하게 나와요." examples={['배경은 하늘색, 버튼은 크고 노란색', '글자는 굵게, 옛날 픽셀 게임 느낌으로']} />}
        >
          <TextArea
            id="creator-look"
            value={plan.look}
            onChange={(e) => setField('look', e.target.value)}
            placeholder="예: 어두운 배경에 파란 저장 버튼"
            maxLength={5000}
          />
        </Label>
        <Label
          htmlFor="creator-usage"
          text="어떻게 사용하나요?"
          tip={<Tip lead="사용하는 순서대로 차근차근 알려줘요. 누르고, 쓰고, 고르는 방법!" examples={['답을 쓰고 확인 버튼을 눌러요', '키보드 화살표로 캐릭터를 움직여요']} />}
        >
          <TextArea
            id="creator-usage"
            value={plan.usage}
            onChange={(e) => setField('usage', e.target.value)}
            placeholder="예: 글을 쓰고 저장 버튼을 누르면 목록에 추가돼요"
            maxLength={5000}
          />
        </Label>
        {/* 동작(how) 구조화 — 순서(①②)·조건(③)을 눈에 보이게 유도(교육 Phase 1-b). 전부 선택 입력. */}
        <div className="flex flex-col gap-2.5 rounded-[var(--r-md)] border-2 border-line bg-surface-2/50 p-3.5">
          {/* 라벨 스타일을 다른 필드(어떻게 사용하나요? 등 Label 컴포넌트)와 통일 — Jua 20px muted */}
          <div className="inline-flex items-center gap-1 font-display text-[20px] font-normal text-muted">
            어떻게 움직이나요?
            <HelpTip>
              <Tip
                lead="프로그램이 움직이는 순서를 차례대로 적고, 조건(만약 ~하면)이 있으면 함께 적어요. 또렷할수록 결과가 좋아져요!"
                examples={['① 화면에 0이 보여요  ② 누를 때마다 1씩 커져요  ③ 10이 되면 축하해요']}
              />
            </HelpTip>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[17px] font-medium text-ink">① 먼저 무엇이 일어나요?</span>
            <TextArea
              value={how3.first}
              onChange={(e) => setHowPart('first', e.target.value)}
              placeholder="예: 화면에 숫자 0이 보여요"
              rows={2}
              maxLength={1500}
              aria-label="동작 ① 먼저 무엇이 일어나요"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[17px] font-medium text-ink">② 그다음엔요?</span>
            <TextArea
              value={how3.next}
              onChange={(e) => setHowPart('next', e.target.value)}
              placeholder="예: 버튼을 누를 때마다 숫자가 1씩 커져요"
              rows={2}
              maxLength={1500}
              aria-label="동작 ② 그다음엔요"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[17px] font-medium text-ink">
              ③ 만약 ~하면요? <span className="text-[14px] font-normal text-muted">(조건이 없으면 비워도 돼요)</span>
            </span>
            <TextArea
              value={how3.ifThen}
              onChange={(e) => setHowPart('ifThen', e.target.value)}
              placeholder="예: 숫자가 10이 되면 '축하해요!'가 나와요"
              rows={2}
              maxLength={1500}
              aria-label="동작 ③ 만약 ~하면요 (조건, 선택)"
            />
          </label>
        </div>
        <Label
          htmlFor="creator-etc"
          text="더 바라는 점"
          tip={<Tip lead="소리, 점수, 축하 효과처럼 바라는 점을 자유롭게 적어요. 없으면 비워도 돼요!" examples={['정답일 때 박수 소리가 나면 좋겠어요', '휴대폰에서도 잘 보이게 해주세요']} />}
        >
          <TextArea
            id="creator-etc"
            value={plan.etc}
            onChange={(e) => setField('etc', e.target.value)}
            placeholder="예: 휴대폰에서도 잘 보이게 해주세요"
            maxLength={5000}
          />
        </Label>

        <div className="flex flex-wrap items-center gap-2 rounded-[var(--r-md)] bg-surface-2 p-3">
          <span className="w-full text-[14px] text-muted">아이디어가 없나요? 예시를 누르면 바로 채워져요</span>
          {EXAMPLE_PLANS.map((ex, i) => (
            <Chip
              key={ex.name}
              color={CHIP_COLORS[(i + 1) % CHIP_COLORS.length]}
              onClick={() => applyExample(ex)}
            >
              {ex.name}
            </Chip>
          ))}
        </div>

        {GENERATION_PHOTO_INPUT_ENABLED && !current && !editing && (isStudent || isTeacher) && <PhotoUpload value={photo} onChange={(next) => {
          if (waiting) abortRef.current?.abort();
          setPhoto(next);
        }} />}

        <Button variant="primary" size="lg" onClick={handleGenerate} disabled={busy || saving} className="w-full">
          <Wand2 size={21} aria-hidden />
          {waiting ? '잠시 기다려요…' : loading === 'generating' ? '만드는 중…' : '프로그램 만들기'}
        </Button>
      </Card>

      {/* 오른쪽: 결과 */}
      <ResultPanel
        busy={busy}
        waiting={waiting}
        streamingPartial={streamingPartial}
        onCancel={handleCancel}
        hasCode={hasCode}
        code={code}
        history={history}
        onRestoreVersion={restoreVersion}
        previewKey={`${previewKey}:${Boolean(user)}`}
        resultTab={resultTab}
        setResultTab={setResultTab}
        editing={editing}
        saving={saving}
        onSaveEdit={handleSaveEdit}
        onUpload={() => (user ? setUploadOpen(true) : setLoginOpen(true))}
        onDownload={handleDownload}
        onReset={handleReset}
        modifyWant={modifyWant}
        setModifyWant={setModifyWant}
        modifyActual={modifyActual}
        setModifyActual={setModifyActual}
        onModify={handleModify}
        modifyRef={modifyRef}
        showChangeHint={showChangeHint}
        onNeedLogin={() => setLoginOpen(true)}
        photo={photo ?? undefined}
        logicSummary={meta?.logicSummary}
        conceptTags={meta?.conceptTags}
        nextChallenge={meta?.nextChallenge}
        conceptNotes={meta?.conceptNotes}
        isRemix={!!forkSource && !editing}
      />

      <LoginDialog open={loginOpen} onClose={() => setLoginOpen(false)} />
      <UploadDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        code={code}
        plan={current?.plan ?? plan}
        prompt={current?.genPrompt ?? ''}
        defaultTitle={current?.plan.name ?? plan.name}
        forkedFrom={forkSource?.id}
        forkedFromAuthor={forkSource?.author}
        defaultCategoryId={forkSource?.categoryId}
        photo={photo ?? undefined}
        logicSummary={meta?.logicSummary}
        conceptTags={meta?.conceptTags}
        conceptNotes={meta?.conceptNotes}
      />
    </div>
  );
}
