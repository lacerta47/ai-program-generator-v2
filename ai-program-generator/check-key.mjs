import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);
const model = 'openai/gpt-6.2-sol';
const keys = ['BIZROUTER_API_KEY', 'BIZROUTER_API_KEY_2'].filter((name) => process.env[name]);
if (!keys.length) {
  console.error('BizRouter API 키를 설정해 주세요.');
  process.exitCode = 1;
}
for (const name of keys) {
  try {
    const response = await fetch('https://api.bizrouter.ai/v1/models', {
      headers: { Authorization: 'Bearer ' + process.env[name] },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const payload = await response.json();
    const entries = payload.data ?? payload.models;
    if (!Array.isArray(entries) || !entries.some((entry) => entry?.id === model)) {
      throw new Error('모델 목록에 ' + model + '이 없습니다.');
    }
    console.log(name + ': ' + model + ' 접근 가능');
  } catch (error) {
    console.error(name + ': ' + (error instanceof Error ? error.message : '모델 목록 확인 실패'));
    process.exitCode = 1;
  }
}
