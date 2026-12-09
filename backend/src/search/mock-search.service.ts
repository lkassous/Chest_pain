import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OFFLINE_KNOWLEDGE_BASE } from './offline-knowledge-base.js';
import { NormalizedSearchResult, SearchExecution } from './interfaces/search-result.interface.js';
import { SourceContent } from './interfaces/source-content.interface.js';

const MAX_LOCAL_RESULTS = 6;
const STOP_WORDS = new Set(['avec', 'dans', 'pour', 'chez', 'comment', 'quels', 'quelles', 'quel', 'quelle', 'est', 'sont', 'des', 'les', 'une', 'un', 'sur', 'par', 'que', 'quoi', 'mon', 'ma', 'mes', 'du', 'de', 'la', 'le', 'et', 'ou', 'aux', 'au', 'd', 'l', 'a', 'cas', 'chest', 'pain', 'douleur', 'thoracique', 'poitrine', 'the', 'what', 'how', 'are', 'is', 'of', 'and', 'in', 'to']);

function tokenize(value: string): string[] {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
}

@Injectable()
export class MockSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(question: string): Promise<SearchExecution> {
    if (/insuffisant|insufficient|sans source/i.test(question)) {
      return { query: `[BASE LOCALE HORS LIGNE] ${question}`, results: [], sourceContents: [] };
    }

    const queryTerms = [...new Set(tokenize(question).filter((term) => !STOP_WORDS.has(term)))];
    const ranked = OFFLINE_KNOWLEDGE_BASE.map((card, index) => {
      const titleTerms = new Set(tokenize(card.title));
      const topicTerms = new Set(card.topics.flatMap(tokenize));
      const contentTerms = new Set(tokenize(card.content));
      const score = queryTerms.reduce((sum, term) => sum + (titleTerms.has(term) ? 6 : 0) + (topicTerms.has(term) ? 4 : 0) + (contentTerms.has(term) ? 1 : 0), 0);
      return { card, score, index };
    }).filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .slice(0, MAX_LOCAL_RESULTS);

    // For broad chest-pain questions, return foundational assessment notes;
    // a completely unrelated question still reaches the mock AI scope check.
    const selected = ranked.length ? ranked : OFFLINE_KNOWLEDGE_BASE.slice(0, 3).map((card, index) => ({ card, score: 1, index }));
    const results: NormalizedSearchResult[] = selected.map(({ card, score }) => ({
      title: card.title,
      url: card.url,
      snippet: card.content,
      sourceName: card.sourceName,
      publishedAt: card.publishedAt,
      relevanceScore: score,
    }));
    const sourceContents: SourceContent[] = selected.map(({ card }) => ({
      title: card.title,
      url: card.url,
      sourceName: card.sourceName,
      content: card.content,
      extracted: true,
    }));

    return { query: `[BASE LOCALE HORS LIGNE] ${question}`, results, sourceContents };
  }

  async saveResults(messageId: string, query: string, results: NormalizedSearchResult[]) {
    if (results.length === 0) return [];
    return this.prisma.$transaction(results.map((result) => this.prisma.searchResult.create({
      data: { messageId, query, title: result.title, url: result.url, snippet: result.snippet, sourceName: result.sourceName, publishedAt: result.publishedAt, relevanceScore: result.relevanceScore },
      select: { id: true, title: true, url: true, snippet: true, sourceName: true, publishedAt: true, relevanceScore: true, createdAt: true },
    })));
  }
}
