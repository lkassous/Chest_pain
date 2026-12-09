import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  MAX_SOURCE_CHARACTERS,
  cleanExtractedText,
} from './content-extractor.service.js';
import { NormalizedSearchResult, SearchExecution } from './interfaces/search-result.interface.js';
import { SourceContent } from './interfaces/source-content.interface.js';

const EUROPE_PMC_ENDPOINT = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const SEARCH_TIMEOUT_MS = 8_000;
const MAX_RESULTS = 8;
const MAX_SNIPPET_CHARACTERS = 1_200;

interface EuropePmcArticle {
  id?: unknown;
  source?: unknown;
  title?: unknown;
  abstractText?: unknown;
  journalTitle?: unknown;
  firstPublicationDate?: unknown;
  pubYear?: unknown;
  doi?: unknown;
  pmid?: unknown;
  pubTypeList?: { pubType?: unknown };
}

interface EuropePmcResponse {
  resultList?: { result?: unknown };
}

const CONCEPTS: Array<{ pattern: RegExp; terms: string[] }> = [
  { pattern: /alerte|gravit|danger|urgent|urgence/i, terms: ['red flags', 'warning signs', 'emergency'] },
  { pattern: /evalu|assessment|interrogatoire|anamnese|initial/i, terms: ['assessment', 'initial evaluation'] },
  { pattern: /infirm|nurs/i, terms: ['nursing', 'nursing assessment'] },
  { pattern: /troponin/i, terms: ['troponin'] },
  { pattern: /ecg|electrocardio/i, terms: ['electrocardiography', 'electrocardiogram'] },
  { pattern: /\bage\b|agee|senior|personne agee/i, terms: ['older adults', 'aged'] },
  { pattern: /femme|women|sexe|gender/i, terms: ['women', 'sex differences'] },
  { pattern: /emboli|pulmon/i, terms: ['pulmonary embolism', 'pulmonary'] },
  { pattern: /aort/i, terms: ['aortic syndrome', 'aortic dissection'] },
  { pattern: /cause|diagnostic differentiel|differential/i, terms: ['differential diagnosis', 'etiology'] },
  { pattern: /traitement|prise en charge|management/i, terms: ['management', 'treatment'] },
  { pattern: /guideline|recommandation|protocol/i, terms: ['clinical guideline', 'practice guideline'] },
  { pattern: /symptom|signe|manifestation/i, terms: ['symptoms', 'clinical features'] },
];

const isString = (value: unknown): value is string => typeof value === 'string';
const normalizeQuestion = (value: string): string =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function buildEuropePmcQuery(question: string): string {
  const normalizedQuestion = normalizeQuestion(question);
  const concepts = CONCEPTS.filter(({ pattern }) => pattern.test(normalizedQuestion))
    .flatMap(({ terms }) => terms)
    .slice(0, 8);
  const relevanceClause = concepts.length
    ? ` AND (${concepts.map((term) => `"${term}"`).join(' OR ')})`
    : '';

  return `(TITLE_ABS:"chest pain" OR TITLE_ABS:"thoracic pain" OR TITLE_ABS:"acute coronary syndrome")${relevanceClause}`;
}

function parsePublicationDate(value: unknown): Date | null {
  if (!isString(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function buildArticleUrl(article: EuropePmcArticle): string | null {
  if (isString(article.doi) && /^10\.\d{4,9}\/[^\s?#]+$/.test(article.doi)) {
    const encodedDoi = article.doi.split('/').map(encodeURIComponent).join('/');
    return `https://doi.org/${encodedDoi}`;
  }

  if (isString(article.pmid) && /^\d+$/.test(article.pmid)) {
    return `https://pubmed.ncbi.nlm.nih.gov/${article.pmid}/`;
  }

  if (
    isString(article.id) && /^[A-Za-z0-9._-]+$/.test(article.id) &&
    isString(article.source) && /^[A-Z]+$/.test(article.source)
  ) {
    return `https://europepmc.org/article/${article.source}/${article.id}`;
  }

  return null;
}

function scoreArticle(title: string, abstract: string, question: string, article: EuropePmcArticle): number {
  const questionTerms = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/).filter((term) => term.length >= 4);
  const searchable = `${title} ${abstract}`.toLowerCase();
  const matchingTerms = new Set(questionTerms.filter((term) => searchable.includes(term))).size;
  const publicationTypes = article.pubTypeList?.pubType;
  const typeText = (Array.isArray(publicationTypes) ? publicationTypes : [publicationTypes])
    .filter(isString).join(' ').toLowerCase();
  const guidelineBoost = /guideline|practice guideline|systematic review|meta-analysis/.test(typeText) ? 8 : 0;
  return Math.min(96, 72 + matchingTerms * 3 + guidelineBoost);
}

@Injectable()
export class EuropePmcSearchService {
  private readonly logger = new Logger(EuropePmcSearchService.name);

  async search(question: string): Promise<SearchExecution> {
    if (!question.trim()) throw new BadRequestException('Search query must not be empty');

    const query = buildEuropePmcQuery(question);
    const requestUrl = new URL(EUROPE_PMC_ENDPOINT);
    requestUrl.searchParams.set('query', query);
    requestUrl.searchParams.set('format', 'json');
    requestUrl.searchParams.set('resultType', 'core');
    requestUrl.searchParams.set('pageSize', '20');
    requestUrl.searchParams.set('synonym', 'true');

    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(requestUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'ChestPainAssistant/1.0' },
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      this.logger.warn(`Europe PMC search ${timedOut ? 'timed out' : 'failed'} after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Medical literature search is temporarily unavailable');
    }

    if (!response.ok) {
      this.logger.warn(`Europe PMC search returned HTTP ${response.status} after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Medical literature search is temporarily unavailable');
    }

    let payload: EuropePmcResponse;
    try {
      payload = await response.json() as EuropePmcResponse;
    } catch {
      this.logger.warn(`Europe PMC search returned an invalid response after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Medical literature search is temporarily unavailable');
    }

    const resultList = payload?.resultList;
    if (!resultList || (resultList.result !== undefined && !Array.isArray(resultList.result))) {
      this.logger.warn(`Europe PMC search returned an invalid payload after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('Medical literature search is temporarily unavailable');
    }

    const articles = (Array.isArray(resultList.result) ? resultList.result : []) as EuropePmcArticle[];
    const normalized = articles.flatMap((article): Array<{ result: NormalizedSearchResult; content: SourceContent }> => {
      if (!isString(article.title) || !article.title.trim()) return [];
      const url = buildArticleUrl(article);
      if (!url) return [];

      const title = cleanExtractedText(article.title, 500);
      const abstract = isString(article.abstractText)
        ? cleanExtractedText(article.abstractText, MAX_SOURCE_CHARACTERS)
        : '';
      const journal = isString(article.journalTitle) && article.journalTitle.trim()
        ? cleanExtractedText(article.journalTitle, 200)
        : 'Europe PMC';
      const result: NormalizedSearchResult = {
        title,
        url,
        snippet: abstract ? abstract.slice(0, MAX_SNIPPET_CHARACTERS) : null,
        sourceName: journal,
        publishedAt: parsePublicationDate(article.firstPublicationDate),
        relevanceScore: scoreArticle(title, abstract, question, article),
      };
      const content: SourceContent = {
        title,
        url,
        sourceName: journal,
        content: abstract,
        extracted: abstract.length > 0,
        ...(abstract.length === 0 ? { error: 'fetch_failed' as const } : {}),
      };
      return [{ result, content }];
    });

    const results = normalized.map(({ result }) => result).slice(0, MAX_RESULTS);
    const sourceContents = normalized.slice(0, MAX_RESULTS).map(({ content }) => content);
    this.logger.log(`Europe PMC search completed in ${Date.now() - startedAt}ms with ${results.length} result(s)`);
    return { query, results, sourceContents };
  }
}
