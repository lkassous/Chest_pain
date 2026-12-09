import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentExtractorService, cleanExtractedText } from './content-extractor.service.js';
import { assertSafeRemoteUrl } from './utils/url-safety.util.js';

class TestableContentExtractorService extends ContentExtractorService {
  protected override validateUrl(): Promise<void> {
    return Promise.resolve();
  }
}

describe('ContentExtractorService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('accepts an HTTPS public URL after public DNS resolution', async () => {
    await expect(
      assertSafeRemoteUrl(new URL('https://example.com'), async () => [
        { address: '93.184.216.34', family: 4 },
      ]),
    ).resolves.toBeUndefined();
  });

  it.each(['ftp://example.com', 'http://localhost:3000', 'http://127.0.0.1', 'http://[::1]'])('rejects unsafe URL %s', async (value) => {
    await expect(assertSafeRemoteUrl(new URL(value))).rejects.toThrow();
  });

  it('extracts readable text without navigation or scripts', () => {
    const text = cleanExtractedText('<nav>Menu</nav><script>bad()</script><article>Hello world</article>');
    expect(text).toBe('Hello world');
  });

  it('marks non-HTML content as not extracted', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('pdf', {
      headers: { 'content-type': 'application/pdf' },
    })));
    const extractor = new TestableContentExtractorService();

    await expect(extractor.extractSource({
      title: 'PDF',
      url: 'https://example.com/document.pdf',
      snippet: null,
      sourceName: 'Example',
      publishedAt: null,
      relevanceScore: 50,
    })).resolves.toMatchObject({ extracted: false, error: 'unsupported_content_type' });
  });

  it('marks a timed out source as not extracted', async () => {
    const timeout = new Error('Timed out');
    timeout.name = 'TimeoutError';
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(timeout));
    const extractor = new TestableContentExtractorService();

    await expect(extractor.extractSource({
      title: 'Timeout',
      url: 'https://example.com/timeout',
      snippet: null,
      sourceName: 'Example',
      publishedAt: null,
      relevanceScore: 50,
    })).resolves.toMatchObject({ extracted: false, error: 'timeout' });
  });

  it('marks an HTTP refusal as not extracted', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 403 })));
    const extractor = new TestableContentExtractorService();

    await expect(extractor.extractSource({
      title: 'Forbidden',
      url: 'https://example.com/forbidden',
      snippet: null,
      sourceName: 'Example',
      publishedAt: null,
      relevanceScore: 50,
    })).resolves.toMatchObject({ extracted: false, error: 'fetch_failed' });
  });
});
