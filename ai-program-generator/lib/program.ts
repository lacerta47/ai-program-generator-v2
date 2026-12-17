import type { GeneratedCode } from './ai/types';
import { PREVIEW_PROBE_SCRIPT } from './preview/probeScript';

/** 교차 출처 iframe에서 실행할 단일 HTML 문서. */
export function buildPreviewDoc(code: GeneratedCode, { probe = false }: { probe?: boolean } = {}): string {
  const diagnostic = probe ? `<script>${PREVIEW_PROBE_SCRIPT}</script>\n` : '';
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
${diagnostic}<style>${code.css}</style>
</head>
<body>
${code.html}
<script>${code.javascript}<\/script>
</body>
</html>`;
}

/** HTML 텍스트/타이틀 삽입용 최소 이스케이프 — 제목의 <, >, & 를 무해화(</title><script> 주입 방지). */
function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** ZIP 다운로드 용: css/js를 외부 파일로 분리한 index.html */
export function buildIndexHtml(code: GeneratedCode, title: string): string {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title || 'AI Generated Program')}</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
${code.html}
<script src="script.js"></script>
</body>
</html>`;
}

/** 타임스탬프(ms)를 "2026년 6월 11일" 형식으로 */
export function formatDate(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 파일명에 안전한 슬러그로 변환 */
export function toSafeFileName(name: string): string {
  const slug = (name || 'program')
    .trim()
    .replace(/[^a-z0-9가-힣_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return slug || 'program';
}
