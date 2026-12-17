import { describe, expect, it } from 'vitest';
import { buildIndexHtml, buildPreviewDoc } from '@/lib/program';
import { readPreviewProbe } from './probe';

const iframe = {} as Window;
const otherFrame = {} as Window;
const base = { source: iframe, origin: 'null' };
const marker = { type: 'lun-preview-probe', v: 1 };

describe('preview diagnostics boundary', () => {
  it('accepts only the current opaque iframe and the expected contract', () => {
    const data = { ...marker, phase: 'ready' };
    expect(readPreviewProbe({ ...base, data }, iframe)).toEqual({ phase: 'ready' });
    expect(readPreviewProbe({ ...base, source: otherFrame, data }, iframe)).toBeNull();
    expect(readPreviewProbe({ ...base, origin: 'https://example.test', data }, iframe)).toBeNull();
    expect(readPreviewProbe({ ...base, data }, null)).toBeNull();
    expect(readPreviewProbe({ ...base, data: { ...data, v: 2 } }, iframe)).toBeNull();
    expect(readPreviewProbe({ ...base, data: { ...data, type: 'unrelated' } }, iframe)).toBeNull();
    expect(readPreviewProbe({ ...base, data: null }, iframe)).toBeNull();
    expect(readPreviewProbe({ ...base, data: { ...data, phase: 'result', blank: 'true' } }, iframe)).toBeNull();
  });

  it.each([
    [true, false, 'blank'],
    [false, true, 'error'],
    [true, true, 'blank-error'],
    [false, false, 'ok'],
  ] as const)('maps blank=%s and error=%s to %s without carrying message text', (blank, hadError, status) => {
    const data = { ...marker, phase: 'result', blank, hadError, firstError: 'Untrusted error text' };
    expect(readPreviewProbe({ ...base, data }, iframe)).toEqual({ phase: 'result', status });
  });

  it('renders the probe before generated content only for authoring requests', () => {
    const code = { html: '<span>visible fixture</span>', css: '.sample{color:blue}', javascript: 'throw new Error("fixture")' };
    const document = buildPreviewDoc(code, { probe: true });
    expect(document.indexOf('lun-preview-probe')).toBeGreaterThan(-1);
    expect(document.indexOf('lun-preview-probe')).toBeLessThan(document.indexOf(code.css));
    expect(document.indexOf(code.css)).toBeLessThan(document.indexOf(code.javascript));
    expect(buildPreviewDoc(code)).not.toContain('lun-preview-probe');
    expect(buildPreviewDoc(code, { probe: false })).toBe(buildPreviewDoc(code));
    expect(buildIndexHtml(code, 'Preview fixture')).not.toContain('lun-preview-probe');
  });
});
