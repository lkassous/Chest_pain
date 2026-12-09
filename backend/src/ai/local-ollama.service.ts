import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiResponse, AiResponseStatus } from './interfaces/ai-response.interface.js';
import { AiSource } from './interfaces/ai-source.interface.js';
import { MEDICAL_SYSTEM_PROMPT } from './prompts/medical-system.prompt.js';

const REQUEST_TIMEOUT_MS = 90_000;
const MAX_LOCAL_INPUT_CHARACTERS = 8_000;
const MAX_LOCAL_HISTORY_MESSAGES = 4;
const MAX_LOCAL_HISTORY_CHARACTERS = 1_000;
const MAX_LOCAL_SOURCES = 4;
const MAX_LOCAL_SOURCE_CHARACTERS = 1_800;
const MAX_LOCAL_GENERATION_TOKENS = 1_000;
const RESPONSE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['status', 'answer', 'keyPoints', 'warning', 'usedSources'],
  properties: {
    status: { type: 'string', enum: ['ANSWERED', 'INSUFFICIENT_SOURCES', 'OUT_OF_SCOPE'] },
    answer: { type: 'string' },
    keyPoints: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'citations'], properties: { text: { type: 'string' }, citations: { type: 'array', items: { type: 'string' } } } } },
    warning: { type: ['string', 'null'] },
    usedSources: { type: 'array', items: { type: 'string' } },
  },
} as const;

function truncateAtWordBoundary(value: string, maximumCharacters: number): string {
  const normalized = value.trim();
  if (normalized.length <= maximumCharacters) return normalized;
  const candidate = normalized.slice(0, maximumCharacters - 1);
  const lastSpace = candidate.lastIndexOf(' ');
  const end = lastSpace >= maximumCharacters * 0.8 ? lastSpace : candidate.length;
  return `${candidate.slice(0, end).trim()}…`;
}

function prepareHistory(
  history: Array<{ role: string; content: string }>,
  question: string,
  maximumCharacters: number,
): Array<{ role: string; content: string }> {
  const availableHistory = history.filter((message, index) =>
    !(index === history.length - 1 && message.role === 'USER' && message.content.trim() === question.trim()),
  );
  const selected: Array<{ role: string; content: string }> = [];
  let remainingCharacters = maximumCharacters;

  for (let index = availableHistory.length - 1; index >= 0; index -= 1) {
    if (selected.length >= MAX_LOCAL_HISTORY_MESSAGES || remainingCharacters <= 0) break;
    const message = availableHistory[index];
    const content = truncateAtWordBoundary(message.content, remainingCharacters);
    if (!content) continue;
    selected.unshift({ role: message.role, content });
    remainingCharacters -= content.length;
  }

  return selected;
}

function prepareSources(
  sources: AiSource[],
  maximumCharacters: number,
): Array<Pick<AiSource, 'id' | 'title' | 'sourceName' | 'content'> & { domain: string | null }> {
  const selected: Array<Pick<AiSource, 'id' | 'title' | 'sourceName' | 'content'> & { domain: string | null }> = [];
  let remainingCharacters = maximumCharacters;

  for (const source of sources.slice(0, MAX_LOCAL_SOURCES)) {
    if (remainingCharacters <= 0) break;
    const content = truncateAtWordBoundary(
      source.content,
      Math.min(MAX_LOCAL_SOURCE_CHARACTERS, remainingCharacters),
    );
    if (!content) continue;
    let domain: string | null = null;
    try {
      domain = new URL(source.url).hostname.toLowerCase();
    } catch {
      // Keep valid source content, but do not send an invalid hostname to the model.
    }

    selected.push({
      id: source.id,
      title: truncateAtWordBoundary(source.title, 240),
      sourceName: source.sourceName ? truncateAtWordBoundary(source.sourceName, 120) : null,
      domain,
      content,
    });
    remainingCharacters -= content.length;
  }

  return selected;
}

@Injectable()
export class LocalOllamaService {
  private readonly logger = new Logger(LocalOllamaService.name);

  constructor(private readonly configService: ConfigService) {}

  async generate(question: string, history: Array<{ role: string; content: string }>, sources: AiSource[]): Promise<AiResponse> {
    const model = this.configService.get<string>('OLLAMA_MODEL') ?? 'qwen3:4b-instruct';
    const baseUrl = (this.configService.get<string>('OLLAMA_URL') ?? 'http://localhost:11434').replace(/\/$/, '');
    const startedAt = Date.now();
    const promptQuestion = truncateAtWordBoundary(question, MAX_LOCAL_INPUT_CHARACTERS);
    const availableHistoryCharacters = Math.min(
      MAX_LOCAL_HISTORY_CHARACTERS,
      Math.max(0, MAX_LOCAL_INPUT_CHARACTERS - promptQuestion.length - 2_000),
    );
    const recentConversation = prepareHistory(history, promptQuestion, availableHistoryCharacters);
    const historyCharacters = recentConversation.reduce((total, message) => total + message.content.length, 0);
    const sourceCharacterBudget = Math.max(
      0,
      MAX_LOCAL_INPUT_CHARACTERS - promptQuestion.length - historyCharacters,
    );
    const promptSources = prepareSources(sources, sourceCharacterBudget);
    const promptSourceDomainCount = new Set(
      promptSources.map((source) => source.domain).filter((domain): domain is string => Boolean(domain)),
    ).size;
    let failureReason = 'request_failed';

    try {
      const response = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          format: RESPONSE_SCHEMA,
          think: false,
          options: { temperature: 0, num_predict: MAX_LOCAL_GENERATION_TOKENS },
          messages: [
            { role: 'system', content: `${MEDICAL_SYSTEM_PROMPT}\n\nAnswer in the language used by the user, preferably French. If you provide factual key points with source citations, set status to ANSWERED. Use INSUFFICIENT_SOURCES only when the supplied material cannot support a useful answer, and then return no key points and no used sources. Return one complete JSON object matching this schema exactly, with no text before or after it:\n${JSON.stringify(RESPONSE_SCHEMA)}` },
            { role: 'user', content: JSON.stringify({ question: promptQuestion, recentConversation, sources: promptSources }) },
          ],
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        failureReason = `http_${response.status}`;
        throw new Error('Local model request failed');
      }
      const payload = await response.json() as { message?: { content?: unknown }; done_reason?: unknown; eval_count?: unknown };
      if (typeof payload.message?.content !== 'string') {
        failureReason = 'invalid_payload';
        throw new Error('Local model response is invalid');
      }
      let parsedResponse: unknown;
      try {
        parsedResponse = JSON.parse(payload.message.content) as unknown;
      } catch {
        failureReason = payload.done_reason === 'length' ? 'generation_truncated' : 'invalid_json';
        throw new Error('Local model response is invalid');
      }
      let result: AiResponse;
      try {
        result = this.validateResponse(parsedResponse, new Set(promptSources.map((source) => source.id)));
      } catch {
        failureReason = 'invalid_structure';
        throw new Error('Local model response is invalid');
      }
      this.logger.log(`Local AI generation completed in ${Date.now() - startedAt}ms using ${model} with ${promptSources.length} source(s) from ${promptSourceDomainCount} domain(s)`);
      return result;
    } catch (error) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        failureReason = 'timeout';
      }
      this.logger.warn(`Local AI generation failed after ${Date.now() - startedAt}ms (${failureReason})`);
      throw new ServiceUnavailableException('Local AI service is unavailable or returned an invalid response');
    }
  }

  private validateResponse(value: unknown, sourceIds: Set<string>): AiResponse {
    if (!value || typeof value !== 'object') throw new Error('Invalid response');
    const candidate = value as Record<string, unknown>;
    if (!['ANSWERED', 'INSUFFICIENT_SOURCES', 'OUT_OF_SCOPE'].includes(String(candidate.status)) || typeof candidate.answer !== 'string' || !Array.isArray(candidate.keyPoints) || !Array.isArray(candidate.usedSources) || (candidate.warning !== null && typeof candidate.warning !== 'string')) throw new Error('Invalid response');
    const validIds = (values: unknown[]): string[] => [...new Set(values.filter((item): item is string => typeof item === 'string' && sourceIds.has(item)))];
    const keyPoints = candidate.keyPoints.map((item) => {
      if (!item || typeof item !== 'object') throw new Error('Invalid response');
      const point = item as Record<string, unknown>;
      if (typeof point.text !== 'string' || !Array.isArray(point.citations)) throw new Error('Invalid response');
      return { text: point.text, citations: validIds(point.citations) };
    });
    const usedSources = validIds(candidate.usedSources);
    const hasCitedEvidence = usedSources.length > 0 || keyPoints.some((point) => point.citations.length > 0);
    const status = candidate.status === 'INSUFFICIENT_SOURCES' && hasCitedEvidence
      ? 'ANSWERED'
      : candidate.status === 'ANSWERED' && !hasCitedEvidence
        ? 'INSUFFICIENT_SOURCES'
        : candidate.status as AiResponseStatus;
    return { status, answer: candidate.answer, keyPoints, warning: candidate.warning as string | null, usedSources };
  }
}
