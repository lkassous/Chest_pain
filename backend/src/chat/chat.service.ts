import { Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AuditAction, MessageRole } from '../generated/prisma/postgres/client.js';
import { AI_PROVIDER } from '../ai/ai-provider.interface.js';
import type { AiProvider } from '../ai/ai-provider.interface.js';
import { AiResponse } from '../ai/interfaces/ai-response.interface.js';
import { AiSource } from '../ai/interfaces/ai-source.interface.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SEARCH_PROVIDER } from '../search/search-provider.interface.js';
import type { SearchProvider } from '../search/search-provider.interface.js';
import { SendMessageDto } from './dto/send-message.dto.js';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(SEARCH_PROVIDER) private readonly searchService: SearchProvider,
    @Inject(AI_PROVIDER) private readonly aiService: AiProvider,
  ) {}

  async createUserMessage(userId: string, dto: SendMessageDto) {
    const message = await this.prisma.$transaction(async (tx) => {
      const conversation = await tx.conversation.findFirst({
        where: { id: dto.conversationId, userId },
        select: { id: true },
      });

      if (!conversation) {
        throw new NotFoundException('Conversation not found');
      }

      const message = await tx.message.create({
        data: {
          conversationId: conversation.id,
          role: MessageRole.USER,
          content: dto.message,
        },
        select: {
          id: true,
          conversationId: true,
          role: true,
          content: true,
          createdAt: true,
        },
      });

      await tx.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          action: AuditAction.SEND_MESSAGE,
          userId,
          entity: 'Message',
          entityId: message.id,
        },
      });

      return message;
    });

    try {
      const searchExecution = await this.searchService.search(dto.message);
      const searchResults = await this.searchService.saveResults(
        message.id,
        searchExecution.query,
        searchExecution.results,
      );
      const sources = this.toAiSources(searchExecution.sourceContents, searchResults);
      if (sources.length === 0) return this.createFallback(message, 'No sufficiently usable sources were found for a documented response.');

      const history = await this.prisma.message.findMany({
        where: { conversationId: message.conversationId },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { role: true, content: true },
      });
      try {
        const response = await this.aiService.generate(dto.message, history.reverse(), sources);
        return this.createAssistantResponse(message, response, sources);
      } catch (error) {
        if (error instanceof ServiceUnavailableException) return this.createFallback(message, 'The documented source synthesis is temporarily unavailable.');
        throw error;
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        return this.createFallback(message, 'Web sources are temporarily unavailable.');
      }
      throw error;
    }
  }

  private toAiSources(sourceContents: Array<{ title: string; url: string; sourceName: string | null; content: string; extracted: boolean }>, searchResults: Array<{ id: string; title: string; url: string; sourceName: string | null }>): AiSource[] {
    return sourceContents.filter((source) => source.extracted && source.content).flatMap((source) => {
      const result = searchResults.find((item) => item.url === source.url && item.title === source.title);
      return result ? [{ id: `S${searchResults.indexOf(result) + 1}`, searchResultId: result.id, title: result.title, url: result.url, sourceName: result.sourceName, content: source.content }] : [];
    });
  }

  private async createFallback(message: { id: string; conversationId: string; role: MessageRole; content: string; createdAt: Date }, warning: string) {
    const response: AiResponse = { status: 'INSUFFICIENT_SOURCES', answer: warning, keyPoints: [], warning, usedSources: [] };
    return this.createAssistantResponse(message, response, []);
  }

  private async createAssistantResponse(userMessage: { conversationId: string }, response: AiResponse, sources: AiSource[]) {
    const content = this.formatAssistantContent(response);
    const sourceMap = new Map(sources.map((source) => [source.id, source]));
    const usedIds = [...new Set([...response.usedSources, ...response.keyPoints.flatMap((point) => point.citations)])].filter((id) => sourceMap.has(id));
    const result = await this.prisma.$transaction(async (tx) => {
      const assistantMessage = await tx.message.create({ data: { conversationId: userMessage.conversationId, role: MessageRole.ASSISTANT, content }, select: { id: true, role: true, content: true, createdAt: true } });
      await tx.conversation.update({ where: { id: userMessage.conversationId }, data: { updatedAt: new Date() } });
      const citations = await Promise.all(usedIds.map((sourceRef) => {
        const source = sourceMap.get(sourceRef)!;
        return tx.citation.create({ data: { messageId: assistantMessage.id, searchResultId: source.searchResultId, title: source.title, url: source.url, sourceName: source.sourceName }, select: { id: true, title: true, url: true, sourceName: true } });
      }));
      return { assistantMessage, citations };
    });
    return { userMessage, assistantMessage: result.assistantMessage, response, citations: result.citations.map((citation, index) => ({ ...citation, sourceRef: usedIds[index] })) };
  }

  private formatAssistantContent(response: AiResponse): string {
    const points = response.keyPoints.length ? `\n\nPoints importants\n${response.keyPoints.map((point) => `- ${point.text}${point.citations.length ? ` ${point.citations.map((id) => `[${id}]`).join(' ')}` : ''}`).join('\n')}` : '';
    const warning = response.warning ? `\n\nAttention\n${response.warning}` : '';
    return `${response.answer}${points}${warning}`.trim();
  }
}
