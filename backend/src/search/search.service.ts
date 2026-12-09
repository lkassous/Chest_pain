import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import { ContentExtractorService } from './content-extractor.service.js';
import { BraveSearchResponse, NormalizedSearchResult, SearchExecution } from './interfaces/search-result.interface.js';
import { filterAndRankSources } from './utils/source-filter.util.js';

const DEFAULT_BRAVE_ENDPOINT = 'https://api.search.brave.com/res/v1/web/search';
const SEARCH_TIMEOUT_MS = 8_000;
const MAX_RESULTS = 8;

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly contentExtractorService: ContentExtractorService,
  ) {}

  async search(question: string): Promise<SearchExecution> {
    if (!question.trim()) {
      throw new BadRequestException('Search query must not be empty');
    }

    const apiKey = this.configService.get<string>('BRAVE_SEARCH_API_KEY');
    if (!apiKey) {
      throw new ServiceUnavailableException('Web search is not configured');
    }

    const query = this.buildMedicalQuery(question);
    const endpoint = this.configService.get<string>('BRAVE_SEARCH_ENDPOINT') ?? DEFAULT_BRAVE_ENDPOINT;
    let requestUrl: URL;
    try {
      requestUrl = new URL(endpoint);
      if (requestUrl.protocol !== 'https:') throw new Error('Invalid protocol');
    } catch {
      this.logger.warn('Brave search endpoint configuration is invalid');
      throw new ServiceUnavailableException('Web search is not configured');
    }
    requestUrl.searchParams.set('q', query);
    requestUrl.searchParams.set('count', '10');
    requestUrl.searchParams.set('safesearch', 'strict');

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(requestUrl, {
        headers: {
          Accept: 'application/json',
          'X-Subscription-Token': apiKey,
        },
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
    } catch (error) {
      const isTimeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      this.logger.warn(`Brave search ${isTimeout ? 'timed out' : 'failed'} after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Web search is temporarily unavailable');
    }

    if (!response.ok) {
      this.logger.warn(`Brave search returned HTTP ${response.status} after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Web search is temporarily unavailable');
    }

    let payload: BraveSearchResponse;
    try {
      payload = (await response.json()) as BraveSearchResponse;
    } catch {
      this.logger.warn(`Brave search returned an invalid response after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Web search is temporarily unavailable');
    }

    if (!payload || typeof payload !== 'object') {
      this.logger.warn(`Brave search returned an invalid payload after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Web search is temporarily unavailable');
    }

    const results = filterAndRankSources(payload.web?.results ?? [], query, MAX_RESULTS);
    const sourceContents = await this.contentExtractorService.extractSources(results);
    this.logger.log(`Brave search completed in ${Date.now() - startedAt}ms with ${results.length} result(s)`);
    return { query, results, sourceContents };
  }

  async saveResults(messageId: string, query: string, results: NormalizedSearchResult[]) {
    if (results.length === 0) return [];

    return this.prisma.$transaction(
      results.map((result) =>
        this.prisma.searchResult.create({
          data: {
            messageId,
            query,
            title: result.title,
            url: result.url,
            snippet: result.snippet,
            sourceName: result.sourceName,
            publishedAt: result.publishedAt,
            relevanceScore: result.relevanceScore,
          },
          select: {
            id: true,
            title: true,
            url: true,
            snippet: true,
            sourceName: true,
            publishedAt: true,
            relevanceScore: true,
            createdAt: true,
          },
        }),
      ),
    );
  }

  private buildMedicalQuery(question: string): string {
    const normalizedQuestion = question.trim().replace(/\s+/g, ' ').slice(0, 500);
    return `${normalizedQuestion} chest pain thoracic pain clinical guidelines nursing assessment`;
  }
}
