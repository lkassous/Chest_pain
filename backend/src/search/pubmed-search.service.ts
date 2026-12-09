import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as cheerio from 'cheerio';
import { NormalizedSearchResult, SearchExecution } from './interfaces/search-result.interface.js';
import { SourceContent } from './interfaces/source-content.interface.js';

const EUTILS_BASE_URL = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
const REQUEST_TIMEOUT_MS = 8_000;
const MIN_REQUEST_INTERVAL_MS = 350;
const MAX_RESULTS = 8;
const MAX_ABSTRACT_CHARACTERS = 12_000;
const USER_AGENT = 'ChestPainAssistant/1.0';

interface ESearchResponse {
  esearchresult?: {
    idlist?: unknown;
  };
}

const CONCEPTS: Array<{ pattern: RegExp; terms: string[] }> = [
  { pattern: /alerte|gravit|signe|danger|urgent|urgence/i, terms: ['red flags', 'warning signs', 'emergency'] },
  { pattern: /symptom|manifestation/i, terms: ['symptoms', 'clinical features'] },
  { pattern: /evalu|assessment|interrogatoire|anamnese|initial/i, terms: ['assessment', 'initial evaluation'] },
  { pattern: /infirm|nurs/i, terms: ['nursing', 'nursing assessment'] },
  { pattern: /troponin/i, terms: ['troponin'] },
  { pattern: /ecg|electrocardio/i, terms: ['electrocardiography', 'electrocardiogram'] },
  { pattern: /agee|senior|personne agee/i, terms: ['older adults', 'aged'] },
  { pattern: /femme|women|sexe|gender/i, terms: ['women', 'sex differences'] },
  { pattern: /emboli|pulmon/i, terms: ['pulmonary embolism', 'pulmonary'] },
  { pattern: /aort/i, terms: ['aortic syndrome', 'aortic dissection'] },
  { pattern: /cause|diagnostic differentiel|differential/i, terms: ['differential diagnosis', 'etiology'] },
  { pattern: /traitement|prise en charge|management/i, terms: ['management', 'treatment'] },
  { pattern: /guideline|recommandation|protocol/i, terms: ['clinical guideline', 'practice guideline'] },
];

function normalizeQuestion(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function buildPubMedQuery(question: string): string {
  const normalizedQuestion = normalizeQuestion(question);
  const concepts = [...new Set(
    CONCEPTS.filter(({ pattern }) => pattern.test(normalizedQuestion))
      .flatMap(({ terms }) => terms),
  )].slice(0, 8);
  const topic = '("chest pain"[Title/Abstract] OR "thoracic pain"[Title/Abstract] OR "acute coronary syndrome"[Title/Abstract])';
  const conceptClause = concepts.length
    ? ` AND (${concepts.map((term) => `"${term}"[Title/Abstract]`).join(' OR ')})`
    : '';

  return `${topic}${conceptClause}`;
}

function normalizeText(value: string): string {
  const printable = [...value].filter((character) => {
    const code = character.charCodeAt(0);
    return code === 0x09 || code === 0x0a || code === 0x0d || code >= 0x20;
  }).join('');
  return printable.replace(/\s+/g, ' ').trim();
}

function truncateAtWordBoundary(value: string, maximumCharacters: number): string {
  if (value.length <= maximumCharacters) return value;
  const candidate = value.slice(0, maximumCharacters - 1);
  const lastSpace = candidate.lastIndexOf(' ');
  const end = lastSpace >= maximumCharacters * 0.8 ? lastSpace : candidate.length;
  return `${candidate.slice(0, end).trim()}…`;
}

function scoreArticle(title: string, abstract: string, question: string, position: number): number {
  const terms = new Set(
    normalizeQuestion(question).split(/[^a-z0-9]+/).filter((term) => term.length >= 4),
  );
  const searchable = normalizeQuestion(`${title} ${abstract}`);
  const matches = [...terms].filter((term) => searchable.includes(term)).length;
  return Math.max(1, Math.min(99, 84 - position * 2 + matches * 3));
}

@Injectable()
export class PubmedSearchService {
  private readonly logger = new Logger(PubmedSearchService.name);
  private requestQueue: Promise<void> = Promise.resolve();
  private lastRequestStartedAt = 0;

  constructor(private readonly configService: ConfigService) {}

  async search(question: string): Promise<SearchExecution> {
    if (!question.trim()) throw new BadRequestException('Search query must not be empty');

    const query = buildPubMedQuery(question);
    const searchUrl = this.buildUrl('esearch.fcgi');
    searchUrl.searchParams.set('db', 'pubmed');
    searchUrl.searchParams.set('term', query);
    searchUrl.searchParams.set('retmax', String(MAX_RESULTS));
    searchUrl.searchParams.set('sort', 'relevance');
    searchUrl.searchParams.set('retmode', 'json');

    const searchResponse = await this.fetchEutils(searchUrl, 'ESearch');
    let searchPayload: ESearchResponse;
    try {
      searchPayload = await searchResponse.json() as ESearchResponse;
    } catch {
      this.logger.warn('PubMed ESearch returned invalid JSON');
      throw new ServiceUnavailableException('PubMed search is temporarily unavailable');
    }

    const idList = searchPayload.esearchresult?.idlist;
    if (!Array.isArray(idList) || !idList.every((id) => typeof id === 'string')) {
      this.logger.warn('PubMed ESearch returned an invalid payload');
      throw new ServiceUnavailableException('PubMed search is temporarily unavailable');
    }
    const pmids = idList.filter((id): id is string => /^\d+$/.test(id)).slice(0, MAX_RESULTS);
    if (pmids.length === 0) {
      this.logger.log('PubMed search completed with no results');
      return { query, results: [], sourceContents: [] };
    }

    const fetchUrl = this.buildUrl('efetch.fcgi');
    fetchUrl.searchParams.set('db', 'pubmed');
    fetchUrl.searchParams.set('id', pmids.join(','));
    fetchUrl.searchParams.set('retmode', 'xml');
    const fetchResponse = await this.fetchEutils(fetchUrl, 'EFetch');
    let xml: string;
    try {
      xml = await fetchResponse.text();
    } catch {
      this.logger.warn('PubMed EFetch returned an unreadable response');
      throw new ServiceUnavailableException('PubMed search is temporarily unavailable');
    }

    let parsed: Array<{ result: NormalizedSearchResult; content: SourceContent }>;
    try {
      const $ = cheerio.load(xml, { xml: true });
      parsed = $('PubmedArticle').toArray().flatMap((node, position) => {
        const article = $(node);
        const pmid = normalizeText(article.find('MedlineCitation > PMID').first().text());
        const title = normalizeText(article.find('ArticleTitle').first().text());
        if (!/^\d+$/.test(pmid) || !title) return [];

        const abstract = normalizeText(article.find('Abstract > AbstractText').toArray().map((section) => {
          const text = normalizeText($(section).text());
          const label = normalizeText($(section).attr('Label') ?? '');
          return text ? `${label ? `${label}: ` : ''}${text}` : '';
        }).filter(Boolean).join(' '));
        const journal = normalizeText(article.find('Journal > Title').first().text());
        const sourceName = journal ? `PubMed — ${journal}` : 'PubMed';
        const articleDate = article.find('ArticleDate').first();
        const year = Number(articleDate.find('Year').first().text());
        const month = Number(articleDate.find('Month').first().text());
        const day = Number(articleDate.find('Day').first().text());
        const parsedDate = new Date(Date.UTC(year, month - 1, day));
        const publishedAt = Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)
          && parsedDate.getUTCFullYear() === year
          && parsedDate.getUTCMonth() === month - 1
          && parsedDate.getUTCDate() === day
          ? parsedDate
          : null;
        const result: NormalizedSearchResult = {
          title: truncateAtWordBoundary(title, 500),
          url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
          snippet: abstract ? truncateAtWordBoundary(abstract, 1_200) : null,
          sourceName,
          publishedAt,
          relevanceScore: scoreArticle(title, abstract, question, position),
        };
        const content: SourceContent = {
          title: result.title,
          url: result.url,
          sourceName,
          content: truncateAtWordBoundary(abstract, MAX_ABSTRACT_CHARACTERS),
          extracted: Boolean(abstract),
          ...(!abstract ? { error: 'fetch_failed' as const } : {}),
        };
        return [{ result, content }];
      });
    } catch {
      this.logger.warn('PubMed EFetch returned invalid XML');
      throw new ServiceUnavailableException('PubMed search is temporarily unavailable');
    }

    if (parsed.length === 0) {
      this.logger.warn('PubMed EFetch returned no usable records');
      throw new ServiceUnavailableException('PubMed search is temporarily unavailable');
    }

    this.logger.log(`PubMed search completed with ${parsed.length} result(s)`);
    return {
      query,
      results: parsed.map(({ result }) => result),
      sourceContents: parsed.map(({ content }) => content),
    };
  }

  private buildUrl(path: string): URL {
    const url = new URL(path, EUTILS_BASE_URL);
    url.searchParams.set('tool', 'ChestPainAssistant');
    const contactEmail = this.configService.get<string>('NCBI_CONTACT_EMAIL')?.trim();
    if (contactEmail) url.searchParams.set('email', contactEmail);
    return url;
  }

  private fetchEutils(url: URL, operation: 'ESearch' | 'EFetch'): Promise<Response> {
    const request = this.requestQueue.then(async () => {
      const delay = Math.max(0, this.lastRequestStartedAt + MIN_REQUEST_INTERVAL_MS - Date.now());
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      this.lastRequestStartedAt = Date.now();

      let response: Response;
      try {
        response = await fetch(url, {
          headers: { Accept: operation === 'ESearch' ? 'application/json' : 'application/xml', 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
        this.logger.warn(`PubMed ${operation} ${timedOut ? 'timed out' : 'failed'}`);
        throw new ServiceUnavailableException('PubMed search is temporarily unavailable');
      }

      if (!response.ok) {
        this.logger.warn(`PubMed ${operation} returned HTTP ${response.status}`);
        throw new ServiceUnavailableException('PubMed search is temporarily unavailable');
      }
      return response;
    });

    this.requestQueue = request.then(() => undefined, () => undefined);
    return request;
  }
}
