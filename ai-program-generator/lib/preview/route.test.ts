import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/preview/[id]/route';
import { PREVIEW_SECURITY_HEADERS } from '@/lib/server/previewHeaders';

const { getPreview } = vi.hoisted(() => ({ getPreview: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/preview-store', () => ({ getPreview }));

function request(query: string, dest: string) {
  return new NextRequest(`https://preview.example.test/api/preview/test${query}`, {
    headers: { 'sec-fetch-dest': dest },
  });
}
const params = { params: Promise.resolve({ id: 'test' }) };

describe('instant preview route diagnostics', () => {
  beforeEach(() => getPreview.mockReset());

  it('opts in only on a successful diagnostic request and preserves CSP', async () => {
    getPreview.mockResolvedValue('<p>fixture</p>');
    const response = await GET(request('?probe=1', 'iframe'), params);
    expect(getPreview).toHaveBeenCalledWith('test', { probe: true });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toBe(PREVIEW_SECURITY_HEADERS['Content-Security-Policy']);
    expect(await response.text()).toBe('<p>fixture</p>');
  });

  it('leaves regular instant previews uninstrumented by default', async () => {
    getPreview.mockResolvedValue('<p>fixture</p>');
    await GET(request('', 'iframe'), params);
    expect(getPreview).toHaveBeenCalledWith('test', { probe: false });
  });

  it('does not bypass direct navigation blocking or inject into unavailable responses', async () => {
    const blocked = await GET(request('?probe=1', 'document'), params);
    expect(getPreview).not.toHaveBeenCalled();
    expect(blocked.status).toBe(403);
    expect(await blocked.text()).not.toContain('lun-preview-probe');
    getPreview.mockResolvedValue(null);
    const unavailable = await GET(request('?probe=1', 'iframe'), params);
    expect(unavailable.status).toBe(404);
    expect(unavailable.headers.get('content-security-policy')).toBe(PREVIEW_SECURITY_HEADERS['Content-Security-Policy']);
    expect(await unavailable.text()).not.toContain('lun-preview-probe');
  });
});
