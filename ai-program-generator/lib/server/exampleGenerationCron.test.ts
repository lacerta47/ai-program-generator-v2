import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/cron/generate-examples/route';
import { GenerationBusyError } from '@/lib/ai/errors';

const { collection, generateExampleOnce } = vi.hoisted(() => ({
  collection: vi.fn(),
  generateExampleOnce: vi.fn(),
}));
vi.mock('@/lib/firebase/admin', () => ({ adminDb: { collection } }));
vi.mock('@/lib/examples/generateExampleOnce', () => ({ generateExampleOnce }));
vi.mock('@/lib/examples/publishExample', () => ({ publishExample: vi.fn() }));

function request(secret = 'mock-cron') {
  return new NextRequest('https://example.test/api/cron/generate-examples', {
    headers: { authorization: `Bearer ${secret}` },
  });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

it('stops the legacy cron loop before database or provider access until enabled', async () => {
  vi.stubEnv('CRON_SECRET', 'mock-cron');
  vi.stubEnv('LUN_PAID_EXAMPLES_ENABLED', undefined);
  expect(await (await GET(request())).json()).toMatchObject({
    made: 0, attempted: 0, exhausted: true, status: 'disabled',
  });
  expect(collection).not.toHaveBeenCalled();
  expect(generateExampleOnce).not.toHaveBeenCalled();
});

it('still requires cron authorization when paid examples are enabled', async () => {
  vi.stubEnv('CRON_SECRET', 'mock-cron');
  vi.stubEnv('LUN_PAID_EXAMPLES_ENABLED', 'true');
  expect((await GET(request('incorrect'))).status).toBe(401);
  expect(collection).not.toHaveBeenCalled();
  expect(generateExampleOnce).not.toHaveBeenCalled();
});

it('stops the current example batch when the shared generation slots are full', async () => {
  vi.stubEnv('CRON_SECRET', 'mock-cron');
  vi.stubEnv('LUN_PAID_EXAMPLES_ENABLED', 'true');
  vi.stubEnv('EXAMPLE_CATEGORY_ID', 'mock-category');
  generateExampleOnce.mockRejectedValueOnce(new GenerationBusyError());
  expect(await (await GET(request())).json()).toMatchObject({
    made: 0, attempted: 1, failures: ['generation_busy'], exhausted: false,
  });
  expect(generateExampleOnce).toHaveBeenCalledTimes(1);
});

it.each([402, 429])('stops the example routine after BizRouter HTTP %i', async (status) => {
  vi.stubEnv('CRON_SECRET', 'mock-cron');
  vi.stubEnv('LUN_PAID_EXAMPLES_ENABLED', 'true');
  vi.stubEnv('EXAMPLE_CATEGORY_ID', 'mock-category');
  generateExampleOnce.mockRejectedValueOnce(new Error(`BizRouter HTTP ${status}`));
  expect(await (await GET(request())).json()).toMatchObject({ made: 0, attempted: 1, exhausted: true });
  expect(generateExampleOnce).toHaveBeenCalledTimes(1);
});
