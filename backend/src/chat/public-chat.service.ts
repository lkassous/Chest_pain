import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { AuditAction } from '../generated/prisma/postgres/client.js';
import { AI_PROVIDER } from '../ai/ai-provider.interface.js';
import type { AiProvider } from '../ai/ai-provider.interface.js';
import { AiResponse } from '../ai/interfaces/ai-response.interface.js';
import { AiSource } from '../ai/interfaces/ai-source.interface.js';
import { SEARCH_PROVIDER } from '../search/search-provider.interface.js';
import type { SearchProvider } from '../search/search-provider.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PublicChatDto } from './dto/public-chat.dto.js';

const FALLBACK_WARNING =
  'Les sources documentaires exploitables sont temporairement indisponibles. Aucune synthèse fiable ne peut être fournie.';

@Injectable()
export class PublicChatService {
  private readonly logger = new Logger(PublicChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(SEARCH_PROVIDER) private readonly searchProvider: SearchProvider,
    @Inject(AI_PROVIDER) private readonly aiProvider: AiProvider,
  ) {}

  async answer(dto: PublicChatDto) {
    await this.recordUsage(dto.newSession === true);
    const createdAt = new Date().toISOString();
    const userMessage = {
      id: randomUUID(),
      role: 'USER' as const,
      content: dto.message,
      createdAt,
    };

    let response: AiResponse;
    let sources: AiSource[] = [];
    try {
      const execution = await this.searchProvider.search(dto.message);
      sources = this.toAiSources(execution);
      if (sources.length === 0) {
        response = this.insufficientSources();
      } else {
        response = await this.aiProvider.generate(
          dto.message,
          (dto.history ?? []).map(({ role, content }) => ({ role, content })),
          sources,
        );
      }
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      this.logger.warn('Search or AI provider unavailable; returning insufficient sources');
      response = this.insufficientSources();
    }

    const safeResponse = this.keepOnlyKnownCitations(response, sources);
    const sourceMap = new Map(sources.map((source) => [source.id, source]));
    const sourceRefs = safeResponse.status === 'ANSWERED'
      ? [...new Set([
          ...safeResponse.usedSources,
          ...safeResponse.keyPoints.flatMap((point) => point.citations),
        ])].filter((id) => sourceMap.has(id))
      : [];
    const assistantMessage = {
      id: randomUUID(),
      role: 'ASSISTANT' as const,
      content: this.formatAssistantContent(safeResponse),
      createdAt: new Date().toISOString(),
    };

    return {
      userMessage,
      assistantMessage,
      response: safeResponse,
      citations: sourceRefs.map((sourceRef) => {
        const source = sourceMap.get(sourceRef)!;
        return {
          id: `citation-${sourceRef}`,
          title: source.title,
          url: source.url,
          sourceName: source.sourceName,
          sourceRef,
        };
      }),
    };
  }

  private toAiSources(execution: Awaited<ReturnType<SearchProvider['search']>>): AiSource[] {
    return execution.sourceContents.flatMap((content) => {
      if (!content.extracted || !content.content.trim()) return [];
      const resultIndex = execution.results.findIndex(
        (result) => result.url === content.url && result.title === content.title,
      );
      if (resultIndex < 0) return [];
      return [{
        id: `S${resultIndex + 1}`,
        // This reference is transient and is never persisted or exposed as a database ID.
        searchResultId: `public-result-${resultIndex + 1}`,
        title: execution.results[resultIndex].title,
        url: execution.results[resultIndex].url,
        sourceName: execution.results[resultIndex].sourceName,
        content: content.content,
      }];
    });
  }

  private keepOnlyKnownCitations(response: AiResponse, sources: AiSource[]): AiResponse {
    const validIds = new Set(sources.map((source) => source.id));
    const validStatus = ['ANSWERED', 'INSUFFICIENT_SOURCES', 'OUT_OF_SCOPE'].includes(response.status);
    if (!validStatus || typeof response.answer !== 'string' || !Array.isArray(response.keyPoints)) {
      return this.insufficientSources();
    }
    return {
      ...response,
      keyPoints: response.keyPoints.map((point) => ({
        ...point,
        citations: [...new Set(point.citations)].filter((id) => validIds.has(id)),
      })),
      usedSources: [...new Set(response.usedSources)].filter((id) => validIds.has(id)),
    };
  }

  private insufficientSources(): AiResponse {
    return {
      status: 'INSUFFICIENT_SOURCES',
      answer: FALLBACK_WARNING,
      keyPoints: [],
      warning: FALLBACK_WARNING,
      usedSources: [],
    };
  }

  private async recordUsage(newSession: boolean): Promise<void> {
    const data = [
      ...(newSession ? [{ action: AuditAction.CREATE_CONVERSATION, entity: 'PublicChat' }] : []),
      { action: AuditAction.SEND_MESSAGE, entity: 'PublicChat' },
    ];
    try {
      // Store aggregate activity only. Public message text and session identifiers are never persisted.
      await this.prisma.auditLog.createMany({ data });
    } catch {
      this.logger.warn('Public chat usage metrics could not be recorded');
    }
  }

  private formatAssistantContent(response: AiResponse): string {
    const points = response.keyPoints.length
      ? `\n\nPoints importants\n${response.keyPoints.map((point) => `- ${point.text}${point.citations.length ? ` ${point.citations.map((id) => `[${id}]`).join(' ')}` : ''}`).join('\n')}`
      : '';
    const warning = response.warning ? `\n\nAttention\n${response.warning}` : '';
    return `${response.answer}${points}${warning}`.trim();
  }
}
