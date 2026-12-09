import { Injectable, Logger } from '@nestjs/common';
import * as cheerio from 'cheerio';
import { NormalizedSearchResult } from './interfaces/search-result.interface.js';
import { SourceContent } from './interfaces/source-content.interface.js';
import { assertSafeRemoteUrl, UnsafeUrlError } from './utils/url-safety.util.js';

export const PAGE_FETCH_TIMEOUT_MS = 8_000;
export const MAX_DOWNLOAD_BYTES = 2 * 1024 * 1024;
export const MAX_SOURCE_CHARACTERS = 12_000;
export const MAX_TOTAL_SOURCE_CHARACTERS = 50_000;
export const MAX_EXTRACTED_SOURCES = 6;
const MAX_REDIRECTS = 3;
const USER_AGENT = 'ChestPainAssistant/1.0';
const REMOVABLE_ELEMENTS = 'script, style, noscript, svg, iframe, canvas, nav, footer, header, aside, form, button';

export const cleanExtractedText = (html: string, maximumCharacters = MAX_SOURCE_CHARACTERS): string => {
  const $ = cheerio.load(html);
  $(REMOVABLE_ELEMENTS).remove();

  const bodyText = $('body').text();
  const articleText = $('article').first().text();
  const mainText = $('main').first().text();
  const preferredText = [articleText, mainText].find((text) => normalizeText(text).length >= 200) ?? bodyText;
  return truncateAtWordBoundary(normalizeText(preferredText), maximumCharacters);
};

const normalizeText = (text: string): string => text.replace(/\s+/g, ' ').trim();

const truncateAtWordBoundary = (text: string, maximumCharacters: number): string => {
  if (text.length <= maximumCharacters) return text;
  const candidate = text.slice(0, maximumCharacters - 1);
  const lastSpace = candidate.lastIndexOf(' ');
  const cutoff = lastSpace >= maximumCharacters * 0.8 ? lastSpace : candidate.length;
  return `${candidate.slice(0, cutoff).trim()}…`;
};

@Injectable()
export class ContentExtractorService {
  private readonly logger = new Logger(ContentExtractorService.name);

  async extractSources(results: NormalizedSearchResult[]): Promise<SourceContent[]> {
    const extractedSources: SourceContent[] = [];
    let remainingCharacters = MAX_TOTAL_SOURCE_CHARACTERS;

    for (const result of results.slice(0, MAX_EXTRACTED_SOURCES)) {
      if (remainingCharacters <= 0) break;
      const source = await this.extractSource(result, Math.min(MAX_SOURCE_CHARACTERS, remainingCharacters));
      if (source.extracted) remainingCharacters -= source.content.length;
      extractedSources.push(source);
    }

    return extractedSources;
  }

  async extractSource(
    result: NormalizedSearchResult,
    maximumCharacters = MAX_SOURCE_CHARACTERS,
  ): Promise<SourceContent> {
    const fallback = (error: SourceContent['error']): SourceContent => ({
      title: result.title,
      url: result.url,
      sourceName: result.sourceName,
      content: '',
      extracted: false,
      error,
    });

    let response: Response;
    try {
      response = await this.fetchSafely(result.url);
    } catch (error) {
      const errorType = this.toSafeErrorType(error);
      this.logger.warn(`Source extraction failed (${errorType}) for ${this.safeHostname(result.url)}`);
      return fallback(errorType);
    }

    if (!response.ok) {
      this.logger.warn(`Source extraction received HTTP ${response.status} for ${this.safeHostname(result.url)}`);
      return fallback('fetch_failed');
    }

    const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return fallback('unsupported_content_type');
    }

    const contentLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_DOWNLOAD_BYTES) {
      return fallback('content_too_large');
    }

    try {
      const html = await this.readBodyWithinLimit(response);
      const content = cleanExtractedText(html, maximumCharacters);
      return {
        title: result.title,
        url: result.url,
        sourceName: result.sourceName,
        content,
        extracted: content.length > 0,
        ...(content.length === 0 ? { error: 'fetch_failed' as const } : {}),
      };
    } catch (error) {
      const errorType = this.toSafeErrorType(error);
      this.logger.warn(`Source extraction failed (${errorType}) for ${this.safeHostname(result.url)}`);
      return fallback(errorType);
    }
  }

  private async fetchSafely(initialUrl: string): Promise<Response> {
    let currentUrl = new URL(initialUrl);

    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
      await this.validateUrl(currentUrl);
      const response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        credentials: 'omit',
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(PAGE_FETCH_TIMEOUT_MS),
      });

      if (![301, 302, 303, 307, 308].includes(response.status)) return response;
      if (redirectCount === MAX_REDIRECTS) throw new Error('Too many redirects');

      const location = response.headers.get('location');
      if (!location) throw new Error('Redirect without location');
      await response.body?.cancel();
      currentUrl = new URL(location, currentUrl);
    }

    throw new Error('Redirect limit reached');
  }

  private async readBodyWithinLimit(response: Response): Promise<string> {
    if (!response.body) return '';

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let downloadedBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        downloadedBytes += value.byteLength;
        if (downloadedBytes > MAX_DOWNLOAD_BYTES) {
          await reader.cancel();
          throw new Error('Content too large');
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }

    const content = new Uint8Array(downloadedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      content.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder().decode(content);
  }

  private toSafeErrorType(error: unknown): NonNullable<SourceContent['error']> {
    if (error instanceof UnsafeUrlError) return 'unsafe_url';
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'timeout';
    if (error instanceof Error && error.message === 'Content too large') return 'content_too_large';
    return 'fetch_failed';
  }

  private safeHostname(rawUrl: string): string {
    try {
      return new URL(rawUrl).hostname;
    } catch {
      return 'invalid-url';
    }
  }

  protected validateUrl(url: URL): Promise<void> {
    return assertSafeRemoteUrl(url);
  }
}
