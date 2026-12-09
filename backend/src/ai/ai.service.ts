import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { AiResponse, AiResponseStatus } from './interfaces/ai-response.interface.js';
import { AiSource } from './interfaces/ai-source.interface.js';
import { MEDICAL_SYSTEM_PROMPT } from './prompts/medical-system.prompt.js';

const AI_TIMEOUT_MS = 15_000;

const responseSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'answer', 'keyPoints', 'warning', 'usedSources'],
  properties: {
    status: { type: 'string', enum: ['ANSWERED', 'INSUFFICIENT_SOURCES', 'OUT_OF_SCOPE'] },
    answer: { type: 'string' },
    keyPoints: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['text', 'citations'],
        properties: {
          text: { type: 'string' },
          citations: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    warning: { type: ['string', 'null'] },
    usedSources: { type: 'array', items: { type: 'string' } },
  },
} as const;

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly configService: ConfigService) {}

  async generate(question: string, history: Array<{ role: string; content: string }>, sources: AiSource[]): Promise<AiResponse> {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    const model = this.configService.get<string>('OPENAI_MODEL');
    if (!apiKey || !model) throw new ServiceUnavailableException('AI service is not configured');

    const startedAt = Date.now();
    try {
      const client = new OpenAI({ apiKey, timeout: AI_TIMEOUT_MS });
      const response = await client.responses.create({
        model,
        store: false,
        instructions: MEDICAL_SYSTEM_PROMPT,
        input: this.buildInput(question, history, sources),
        text: { format: { type: 'json_schema', name: 'medical_answer', strict: true, schema: responseSchema } },
      });
      const parsed = JSON.parse(response.output_text) as unknown;
      const validated = this.validateResponse(parsed, new Set(sources.map((source) => source.id)));
      this.logger.log(`AI generation completed in ${Date.now() - startedAt}ms using ${model} with ${sources.length} source(s)`);
      return validated;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      this.logger.warn(`AI generation failed after ${Date.now() - startedAt}ms`);
      throw new ServiceUnavailableException('AI service is temporarily unavailable');
    }
  }

  private buildInput(question: string, history: Array<{ role: string; content: string }>, sources: AiSource[]): string {
    const promptSources = sources.map((source) => {
      let domain: string | null = null;
      try {
        domain = new URL(source.url).hostname.toLowerCase();
      } catch {
        // The source ID and content remain usable; an invalid host is never sent as trusted metadata.
      }

      return {
        id: source.id,
        title: source.title,
        sourceName: source.sourceName,
        domain,
        content: source.content,
      };
    });

    return JSON.stringify({ question, recentConversation: history, sources: promptSources });
  }

  private validateResponse(value: unknown, sourceIds: Set<string>): AiResponse {
    if (!value || typeof value !== 'object') throw new ServiceUnavailableException('AI returned an invalid response');
    const response = value as Record<string, unknown>;
    const status = response.status;
    if (!['ANSWERED', 'INSUFFICIENT_SOURCES', 'OUT_OF_SCOPE'].includes(String(status)) || typeof response.answer !== 'string' || !Array.isArray(response.keyPoints) || !Array.isArray(response.usedSources) || (response.warning !== null && typeof response.warning !== 'string')) {
      throw new ServiceUnavailableException('AI returned an invalid response');
    }
    const validIds = (items: unknown[]): string[] => [...new Set(items.filter((item): item is string => typeof item === 'string' && sourceIds.has(item)))];
    const keyPoints = response.keyPoints.map((point) => {
      if (!point || typeof point !== 'object') throw new ServiceUnavailableException('AI returned an invalid response');
      const candidate = point as Record<string, unknown>;
      if (typeof candidate.text !== 'string' || !Array.isArray(candidate.citations)) throw new ServiceUnavailableException('AI returned an invalid response');
      return { text: candidate.text, citations: validIds(candidate.citations) };
    });
    return { status: status as AiResponseStatus, answer: response.answer, keyPoints, warning: response.warning as string | null, usedSources: validIds(response.usedSources) };
  }
}
