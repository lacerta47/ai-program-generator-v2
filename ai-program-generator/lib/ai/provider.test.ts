import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getAIProvider, prepareUserGeneration } from './provider';
import { GenerationBusyError } from './errors';
import type { GenerateInput } from './types';
import { generateExampleOnce } from '@/lib/examples/generateExampleOnce';

vi.mock('@/lib/server/generationSlots', () => ({ acquireGenerationSlot: vi.fn() }));
import { acquireGenerationSlot } from '@/lib/server/generationSlots';

const input: GenerateInput = { prompt: '테스트', system: '규칙', mode: 'generate' };
const model = 'openai/gpt-6.2-sol';
const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv('BIZROUTER_API_KEY', 'primary-fixture');
  vi.stubEnv('BIZROUTER_API_KEY_2', 'secondary-fixture');
  vi.stubEnv('GEMINI_API_KEY', 'gemini-fixture');
  vi.stubEnv('BIZROUTER_MODEL', 'google/gemini-3.8-flash');
  vi.stubEnv('BIZROUTER_HIGH_MODEL', 'google/gemini-4-argon');
  fetchMock.mockReset().mockImplementation(async () => new Response(null, { status: 403 }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.mocked(acquireGenerationSlot).mockReset();
});

it.each([
  ['gemini', 'generate', 'paid', 'standard'],
  ['split', 'generate', 'paid', 'high'],
  ['bizrouter-first', 'modify', 'paid', 'high'],
  ['bizrouter', 'generate', 'free', 'standard'],
] as const)('기존 %s 설정에서 %s / %s / %s 요청도 BizRouter Sol로 보낸다', async (oldMode, mode, tier, quality) => {
  vi.stubEnv('AI_PROVIDER', oldMode);
  await expect(getAIProvider().generate({ ...input, mode, tier, quality })).rejects.toThrow('BizRouter HTTP 403');
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock.mock.calls[0][0]).toBe('https://api.bizrouter.ai/v1/chat/completions');
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ model, models: [model] });
});

it('BizRouter가 다른 모델을 명시하면 결과 스트림을 사용하지 않는다', async () => {
  const cancel = vi.fn();
  fetchMock.mockResolvedValueOnce(new Response(new ReadableStream({ cancel }), {
    headers: { 'x-bizrouter-routed-model': 'google/gemini-3.8-flash' },
  }));
  await expect(getAIProvider().generate(input)).rejects.toThrow('실제 생성 모델이 지정 모델로 확인되지 않았습니다');
  expect(cancel).toHaveBeenCalledOnce();
});

it('Sol 전용 요청의 정상 스트림은 라우팅 헤더가 생략되어도 처리한다', async () => {
  const code = { html: '<main>테스트</main>', css: '', javascript: '' };
  fetchMock.mockResolvedValueOnce(new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(code) }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`,
  ));
  await expect(getAIProvider().generate(input)).resolves.toEqual(code);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ model, models: [model] });
});

it.each([[0, 'primary-fixture'], [1, 'secondary-fixture']] as const)('슬롯 %i의 키와 취소 신호를 유지한다', async (slotIndex, key) => {
  const parent = new AbortController().signal;
  const signal = new AbortController().signal;
  const release = vi.fn(async () => {});
  vi.mocked(acquireGenerationSlot).mockResolvedValue({ slotIndex, signal, release });
  const lease = await prepareUserGeneration('request', parent);
  const stream = lease.provider.generateStream(input, lease.signal);
  await expect((async () => { for await (const chunk of stream) return chunk; })()).rejects.toThrow('BizRouter HTTP 403');
  expect(acquireGenerationSlot).toHaveBeenCalledExactlyOnceWith('bizrouter', parent);
  expect(fetchMock.mock.calls[0][1]).toMatchObject({ signal, headers: { Authorization: 'Bearer ' + key } });
  await lease.release();
  expect(release).toHaveBeenCalledOnce();
});

it('BizRouter가 포화되면 Gemini나 다른 공급사를 호출하지 않는다', async () => {
  vi.stubEnv('AI_PROVIDER', 'bizrouter-first');
  vi.mocked(acquireGenerationSlot).mockRejectedValue(new GenerationBusyError());
  await expect(prepareUserGeneration('busy', new AbortController().signal)).rejects.toBeInstanceOf(GenerationBusyError);
  expect(acquireGenerationSlot).toHaveBeenCalledOnce();
  expect(fetchMock).not.toHaveBeenCalled();
});

it('BizRouter 키가 없으면 Gemini 키가 있어도 슬롯에 들어가지 않는다', async () => {
  vi.stubEnv('BIZROUTER_API_KEY', '');
  vi.stubEnv('BIZROUTER_API_KEY_2', '');
  await expect(prepareUserGeneration('missing-key', new AbortController().signal)).rejects.toThrow('BizRouter API 키');
  expect(acquireGenerationSlot).not.toHaveBeenCalled();
  expect(fetchMock).not.toHaveBeenCalled();
});


it('자동 예시도 Sol 슬롯을 임대하고 공급사 실패 때 해제한다', async () => {
  const signal = new AbortController().signal;
  const release = vi.fn(async () => {});
  vi.mocked(acquireGenerationSlot).mockResolvedValue({ slotIndex: 0, signal, release });

  await expect(generateExampleOnce('내부 테스트 계획', signal, 'dressup')).rejects.toThrow('BizRouter HTTP 403');
  expect(acquireGenerationSlot).toHaveBeenCalledExactlyOnceWith('bizrouter', signal);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ model, max_tokens: 8192 });
  expect(release).toHaveBeenCalledOnce();
});
