import { randomUUID } from 'node:crypto';
import type { GeneratedCode, GenerationMeta } from '@/lib/ai/types';
import { prepareUserGeneration } from '@/lib/ai/provider';
import { SYSTEM_PROMPTS, LOGIC_META_INSTRUCTION } from '@/lib/ai/prompts';
import { getTypeGuide } from '@/lib/ai/typeGuides';

/** 자동 예시도 실사용과 같은 모델과 동시 실행 슬롯을 사용한다. */
export async function generateExampleOnce(
  prompt: string,
  signal = new AbortController().signal,
  programType?: string,
): Promise<{ code: GeneratedCode; meta: GenerationMeta }> {
  const system = SYSTEM_PROMPTS.survey + getTypeGuide(programType, prompt) + LOGIC_META_INSTRUCTION;
  const generation = await prepareUserGeneration(randomUUID(), signal);
  try {
    for await (const chunk of generation.provider.generateStream({
      prompt,
      system,
      mode: 'generate',
      fast: true,
      tier: 'paid',
    }, generation.signal)) {
      if (chunk.type === 'done') {
        return {
          code: chunk.code,
          meta: chunk.meta ?? { logicSummary: '', conceptTags: [], nextChallenge: '', conceptNotes: {} },
        };
      }
    }
    throw new Error('생성 결과(done)가 없어요.');
  } finally {
    await generation.release();
  }
}
