import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NormalizedSearchResult, SearchExecution } from './interfaces/search-result.interface.js';
import { SourceContent } from './interfaces/source-content.interface.js';
import { SearchService } from './search.service.js';
import { EuropePmcSearchService } from './europe-pmc-search.service.js';
import { PubmedSearchService } from './pubmed-search.service.js';

const MAX_RESULTS = 8;
const MAX_EXTRACTED_SOURCES = 6;
const MAX_SOURCE_CHARACTERS = 12_000;
const MAX_TOTAL_SOURCE_CHARACTERS = 50_000;

type SearchOrigin = 'web' | 'literature' | 'pubmed';
interface Candidate {
  origin: SearchOrigin;
  result: NormalizedSearchResult;
  content?: SourceContent;
}

type ProviderOutcome =
  | { origin: SearchOrigin; execution: SearchExecution }
  | { origin: SearchOrigin; failed: true };

function normalizedTitle(title: string): string {
  return title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function canonicalUrl(value: string): string {
  try {
    const url = new URL(value);
    url.hash = '';
    url.search = '';
    url.hostname = url.hostname.toLowerCase();
    return url.toString().replace(/\/$/, '');
  } catch {
    return value;
  }
}

function truncateAtWordBoundary(value: string, maxCharacters: number): string {
  if (value.length <= maxCharacters) return value;
  const candidate = value.slice(0, maxCharacters - 1);
  const lastSpace = candidate.lastIndexOf(' ');
  return `${candidate.slice(0, lastSpace > maxCharacters * 0.8 ? lastSpace : candidate.length).trim()}…`;
}

function contentKey(content: Pick<SourceContent, 'url' | 'title'>): string {
  return `${canonicalUrl(content.url)}|${normalizedTitle(content.title)}`;
}

@Injectable()
export class MultiSourceSearchService {
  private readonly logger = new Logger(MultiSourceSearchService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly webSearch: SearchService,
    private readonly literatureSearch: EuropePmcSearchService,
    private readonly pubmedSearch: PubmedSearchService,
  ) {}

  async search(question: string): Promise<SearchExecution> {
    if (!question.trim()) throw new BadRequestException('Search query must not be empty');

    const braveConfigured = Boolean(this.configService.get<string>('BRAVE_SEARCH_API_KEY')?.trim());
    const providers: Array<{ origin: SearchOrigin; promise: Promise<SearchExecution> }> = [
      { origin: 'literature', promise: this.literatureSearch.search(question) },
      { origin: 'pubmed', promise: this.pubmedSearch.search(question) },
    ];
    if (braveConfigured) providers.push({ origin: 'web', promise: this.webSearch.search(question) });

    const outcomes: ProviderOutcome[] = await Promise.all(providers.map(async ({ origin, promise }): Promise<ProviderOutcome> => {
      try {
        return { origin, execution: await promise };
      } catch {
        const providerName = origin === 'web' ? 'Brave' : origin === 'pubmed' ? 'PubMed' : 'Europe PMC';
        this.logger.warn(`${providerName} provider unavailable; continuing with other search sources`);
        return { origin, failed: true as const };
      }
    }));
    const successful = outcomes.filter((outcome): outcome is Extract<ProviderOutcome, { execution: SearchExecution }> => 'execution' in outcome);
    if (successful.length === 0) {
      throw new ServiceUnavailableException('Medical search sources are temporarily unavailable');
    }

    const candidates: Candidate[] = successful.flatMap(({ origin, execution }) => {
      const contentsByKey = new Map(execution.sourceContents.map((content) => [contentKey(content), content]));
      return execution.results.map((result) => ({
        origin,
        result,
        content: contentsByKey.get(contentKey(result)),
      }));
    });

    const uniqueCandidates: Candidate[] = [];
    const seenTitles = new Set<string>();
    const seenUrls = new Set<string>();
    for (const candidate of candidates.sort((left, right) => right.result.relevanceScore - left.result.relevanceScore)) {
      const titleKey = normalizedTitle(candidate.result.title);
      const urlKey = canonicalUrl(candidate.result.url);
      if (!titleKey) continue;
      const duplicateIndex = uniqueCandidates.findIndex((existing) =>
        normalizedTitle(existing.result.title) === titleKey || canonicalUrl(existing.result.url) === urlKey,
      );
      if (duplicateIndex >= 0) {
        if (candidate.origin === 'pubmed' && uniqueCandidates[duplicateIndex].origin !== 'pubmed') {
          uniqueCandidates[duplicateIndex] = candidate;
        }
        continue;
      }
      if (seenTitles.has(titleKey) || seenUrls.has(urlKey)) continue;
      seenTitles.add(titleKey);
      seenUrls.add(urlKey);
      uniqueCandidates.push(candidate);
    }

    // Reserve one top result per available provider so web, PubMed, and
    // Europe PMC references can all reach the final answer when available.
    const selected: Candidate[] = [];
    for (const origin of ['web', 'pubmed', 'literature'] as const) {
      const first = uniqueCandidates.find((candidate) => candidate.origin === origin);
      if (first) selected.push(first);
    }
    for (const candidate of uniqueCandidates) {
      if (selected.length >= MAX_RESULTS) break;
      if (!selected.includes(candidate)) selected.push(candidate);
    }
    selected.sort((left, right) => right.result.relevanceScore - left.result.relevanceScore);

    const sourceContents = this.selectSourceContents(selected);
    const query = `${question.trim().replace(/\s+/g, ' ').slice(0, 500)} chest pain thoracic pain clinical guidelines nursing assessment`;
    this.logger.log(`Multi-source search completed with ${selected.length} result(s), ${sourceContents.length} usable source(s), and ${successful.length} provider(s)`);
    return { query, results: selected.map(({ result }) => result), sourceContents };
  }

  saveResults(messageId: string, query: string, results: NormalizedSearchResult[]) {
    return this.webSearch.saveResults(messageId, query, results);
  }

  private selectSourceContents(candidates: Candidate[]): SourceContent[] {
    const selected: SourceContent[] = [];
    let remainingCharacters = MAX_TOTAL_SOURCE_CHARACTERS;
    const preferredOrigins = ['web', 'pubmed', 'literature'] as const;
    const reserved = preferredOrigins.flatMap((origin) => {
      const candidate = candidates.find((item) =>
        item.origin === origin
        && item.content?.extracted
        && Boolean(item.content.content.trim()),
      );
      return candidate ? [candidate] : [];
    });
    const prioritizedCandidates = [
      ...reserved,
      ...candidates.filter((candidate) => !reserved.includes(candidate)),
    ];

    for (const candidate of prioritizedCandidates) {
      if (selected.length >= MAX_EXTRACTED_SOURCES || remainingCharacters <= 0) break;
      if (!candidate.content?.extracted || !candidate.content.content.trim()) continue;

      const content = truncateAtWordBoundary(
        candidate.content.content,
        Math.min(MAX_SOURCE_CHARACTERS, remainingCharacters),
      );
      selected.push({ ...candidate.content, content, extracted: true });
      remainingCharacters -= content.length;
    }

    return selected;
  }
}
