import { afterAll, beforeAll, expect, test, vi } from 'vitest';

vi.mock('@/lib/firebase/admin', async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required; live database is forbidden');
  const { initializeApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  return { adminDb: getFirestore(initializeApp({ projectId: 'demo-lun-rules' }, 'generation-slots-test')) };
});
import { acquireGenerationSlot } from '@/lib/server/generationSlots';
import { adminDb } from '@/lib/firebase/admin';
import { GenerationBusyError } from '@/lib/ai/errors';
import { prepareUserGeneration } from '@/lib/ai/provider';
import { GeminiProvider } from '@/lib/ai/gemini';
import { BizRouterProvider } from '@/lib/ai/bizrouter';

beforeAll(async () => {
  vi.stubEnv('GEN_GEMINI_CONCURRENCY', '2');
  await Promise.all(['gemini', 'bizrouter'].flatMap(route => Array.from({ length: 10 }, (_, i) => adminDb.doc(`generationSlots/${route}-${i}`).delete())));
});
afterAll(async () => {
  await Promise.all(['gemini', 'bizrouter'].flatMap(route => Array.from({ length: 10 }, (_, i) => adminDb.doc(`generationSlots/${route}-${i}`).delete())));
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await adminDb.terminate();
});

test('real emulator transactions admit at most two parallel owners and reuse released slots', async () => {
  const signal = new AbortController().signal;
  const results = await Promise.allSettled(Array.from({ length: 6 }, () => acquireGenerationSlot('gemini', signal)));
  const leases = results.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
  try {
    expect(leases).toHaveLength(2);
    for (const result of results) if (result.status === 'rejected') expect(result.reason).toBeInstanceOf(GenerationBusyError);
    await leases[0].release();
    const replacement = await acquireGenerationSlot('gemini', signal);
    await replacement.release();
  } finally { await Promise.all(leases.map(x => x.release())); }
}, 30_000);

test.each([4, 10])('two BizRouter keys share %i real Sol slots evenly without Gemini overflow', async (count) => {
  vi.restoreAllMocks();
  vi.stubEnv('AI_PROVIDER', 'bizrouter-first');
  vi.stubEnv('GEN_BIZROUTER_CONCURRENCY', String(count));
  vi.stubEnv('GEN_GEMINI_CONCURRENCY', '4');
  vi.stubEnv('GEMINI_API_KEY', 'fixture-only');
  vi.stubEnv('BIZROUTER_API_KEY', 'fixture-primary');
  vi.stubEnv('BIZROUTER_API_KEY_2', 'fixture-secondary');
  vi.stubEnv('BIZROUTER_MODEL', 'google/gemini-3.8-flash');
  vi.stubEnv('BIZROUTER_HIGH_MODEL', 'google/gemini-4-argon');
  const payload = { html: '<main>fixture</main>', css: '', javascript: '' };
  const fetchMock = vi.fn().mockImplementation(async () => new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(payload) }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`,
    { status: 200, headers: { 'x-bizrouter-routed-model': 'openai/gpt-6.2-sol' } },
  ));
  vi.stubGlobal('fetch', fetchMock);
  const leases: Awaited<ReturnType<typeof prepareUserGeneration>>[] = [];
  try {
    leases.push(...await Promise.all(Array.from({ length: count }, (_, i) => prepareUserGeneration(`pool-${i}`, new AbortController().signal))));
    await Promise.all(leases.map(lease => lease.provider.generate({ prompt: 'fixture', system: 'fixture', mode: 'generate', quality: 'high', tier: 'paid' })));
    const headers = fetchMock.mock.calls.map(x => x[1].headers.Authorization);
    expect(headers.filter(x => x === 'Bearer fixture-primary')).toHaveLength(count / 2);
    expect(headers.filter(x => x === 'Bearer fixture-secondary')).toHaveLength(count / 2);
    for (const call of fetchMock.mock.calls) {
      expect(JSON.parse(call[1].body)).toMatchObject({ model: 'openai/gpt-6.2-sol', models: ['openai/gpt-6.2-sol'] });
    }
    await expect(prepareUserGeneration('pool-full', new AbortController().signal)).rejects.toBeInstanceOf(GenerationBusyError);
    expect((await adminDb.collection('generationSlots').get()).docs.map(doc => doc.id)).toHaveLength(count);
    expect(fetchMock).toHaveBeenCalledTimes(count);
  } finally {
    await Promise.all(leases.map(x => x.release()));
    vi.unstubAllGlobals();
  }
}, 30_000);

test('legacy BizRouter-first mode waits at capacity and reuses a Sol slot after release', async () => {
  vi.stubEnv('AI_PROVIDER', 'bizrouter-first');
  vi.stubEnv('GEN_BIZROUTER_CONCURRENCY', '2');
  vi.stubEnv('GEN_GEMINI_CONCURRENCY', '2');
  vi.stubEnv('GEMINI_API_KEY', 'fixture-only');
  vi.stubEnv('BIZROUTER_API_KEY', 'fixture-only');
  vi.stubEnv('BIZROUTER_MODEL', 'google/gemini-3.8-flash');
  vi.stubEnv('BIZROUTER_HIGH_MODEL', 'google/gemini-4-argon');
  const code = { html: '<main>test</main>', css: '', javascript: '' };
  const bizrouter = vi.spyOn(BizRouterProvider.prototype, 'generate').mockResolvedValue(code);
  const gemini = vi.spyOn(GeminiProvider.prototype, 'generate').mockResolvedValue(code);
  const leases: Awaited<ReturnType<typeof prepareUserGeneration>>[] = [];
  try {
    const input = { prompt: 'test', system: 'test', mode: 'generate' as const, tier: 'paid' as const };
    for (let i = 0; i < 2; i++) {
      const lease = await prepareUserGeneration(`burst-${i}`, new AbortController().signal);
      leases.push(lease);
      await lease.provider.generate(input);
    }
    expect(bizrouter).toHaveBeenCalledTimes(2);
    expect(gemini).not.toHaveBeenCalled();
    await expect(prepareUserGeneration('full', new AbortController().signal)).rejects.toBeInstanceOf(GenerationBusyError);
    await leases[0].release();
    const replacement = await prepareUserGeneration('recovered', new AbortController().signal);
    leases.push(replacement);
    await replacement.provider.generate(input);
    expect(bizrouter).toHaveBeenCalledTimes(3);
    expect(gemini).not.toHaveBeenCalled();
  } finally { await Promise.all(leases.map(x => x.release())); }
}, 30_000);
