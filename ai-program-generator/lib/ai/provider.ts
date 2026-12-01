import { createHash, randomUUID } from 'node:crypto';
import { BizRouterProvider } from './bizrouter';
import type { AIProvider } from './types';

const GENERATION_MODEL = 'openai/gpt-6.2-sol';

function selectBizRouterKey(requestId: string, slotIndex?: number) {
  const primary = Boolean(process.env.BIZROUTER_API_KEY);
  const secondary = Boolean(process.env.BIZROUTER_API_KEY_2);
  if (!primary && !secondary) throw new Error('BizRouter API 키가 설정되지 않았습니다.');
  if (!primary) return 'BIZROUTER_API_KEY_2';
  if (!secondary) return 'BIZROUTER_API_KEY';
  const index = slotIndex ?? createHash('sha256').update(requestId).digest().readUInt32BE(0);
  return index % 2 === 0 ? 'BIZROUTER_API_KEY' : 'BIZROUTER_API_KEY_2';
}

export function getAIProvider(requestId: string = randomUUID(), slotIndex?: number): AIProvider {
  return new BizRouterProvider(selectBizRouterKey(requestId, slotIndex), GENERATION_MODEL);
}

/** 슬롯을 먼저 확보한다. 만석이면 기존 대기 응답으로 이어진다. */
export async function prepareUserGeneration(requestId: string, signal: AbortSignal) {
  if (!process.env.BIZROUTER_API_KEY && !process.env.BIZROUTER_API_KEY_2) {
    throw new Error('BizRouter API 키가 설정되지 않았습니다.');
  }
  const { acquireGenerationSlot } = await import('@/lib/server/generationSlots');
  const lease = await acquireGenerationSlot('bizrouter', signal);
  return { provider: getAIProvider(requestId, lease.slotIndex), ...lease };
}
