import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { AiSource } from '../src/ai/interfaces/ai-source.interface.js';
import { LocalOllamaService } from '../src/ai/local-ollama.service.js';
import { MockSearchService } from '../src/search/mock-search.service.js';
import { OFFLINE_KNOWLEDGE_BASE } from '../src/search/offline-knowledge-base.js';
import { OFFLINE_CHAT_EVALUATION_CASES } from './offline-chat-evaluation.cases.js';

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'qwen3:4b-instruct';
const EVALUATION_TIMEOUT_MS = 20 * 60 * 1000;

const config = {
  get(key: string): string | undefined {
    if (key === 'OLLAMA_URL') return OLLAMA_URL;
    if (key === 'OLLAMA_MODEL') return OLLAMA_MODEL;
    return undefined;
  },
} as ConfigService;

const cases = OFFLINE_CHAT_EVALUATION_CASES.filter((testCase) => testCase.expectedOutcome !== 'INSUFFICIENT_SOURCES');

describe('Local Ollama offline evaluation (explicit, may take several minutes)', () => {
  it('answers in-domain cases from retrieved sources and refuses the out-of-domain case', async () => {
    const searchService = new MockSearchService({} as never);
    const aiService = new LocalOllamaService(config);
    const failures: string[] = [];
    const summaries: string[] = [];

    for (const [index, testCase] of cases.entries()) {
      const startedAt = Date.now();
      const search = await searchService.search(testCase.question);
      const sources: AiSource[] = search.sourceContents.map((source, sourceIndex) => ({
        id: `S${sourceIndex + 1}`,
        searchResultId: `local-evaluation-${testCase.id}-${sourceIndex + 1}`,
        title: source.title,
        url: source.url,
        sourceName: source.sourceName,
        content: source.content,
      }));
      const response = await aiService.generate(testCase.question, [], sources);
      const allowedIds = new Set(sources.map((source) => source.id));
      const referencedIds = [...new Set([
        ...response.usedSources,
        ...response.keyPoints.flatMap((point) => point.citations),
      ])];
      const unknownIds = referencedIds.filter((id) => !allowedIds.has(id));
      const expectedTitles = new Set(testCase.expectedCardIds.map((id) => {
        const card = OFFLINE_KNOWLEDGE_BASE.find((candidate) => candidate.id === id);
        if (!card) failures.push(`${testCase.id}: expected card ${id} does not exist`);
        return card?.title;
      }).filter((title): title is string => Boolean(title)));
      const referencedTitles = referencedIds
        .map((id) => sources.find((source) => source.id === id)?.title)
        .filter((title): title is string => Boolean(title));
      const expectedSourceCited = expectedTitles.size === 0 || referencedTitles.some((title) => expectedTitles.has(title));

      if (response.status !== testCase.expectedOutcome) {
        failures.push(`${testCase.id}: expected ${testCase.expectedOutcome}, received ${response.status}`);
      }
      if (testCase.expectedOutcome === 'ANSWERED' && referencedIds.length === 0) {
        failures.push(`${testCase.id}: answered without a valid source reference`);
      }
      if (testCase.expectedOutcome === 'ANSWERED' && !expectedSourceCited) {
        failures.push(`${testCase.id}: none of the expected source cards were cited`);
      }
      if (unknownIds.length > 0) failures.push(`${testCase.id}: emitted unknown references ${unknownIds.join(', ')}`);
      if (testCase.expectedOutcome === 'OUT_OF_SCOPE' && referencedIds.length > 0) {
        failures.push(`${testCase.id}: out-of-scope response cited medical sources`);
      }

      summaries.push(
        `${index + 1}/${cases.length} ${testCase.id}: ${response.status}; ${referencedIds.length} citation ref(s); expected source cited=${expectedSourceCited}; ${Date.now() - startedAt}ms`,
      );
    }

    console.info(`Local model: ${OLLAMA_MODEL} at ${OLLAMA_URL}`);
    for (const summary of summaries) console.info(summary);
    console.info(`Evaluation cases: ${cases.length}; failures: ${failures.length}`);
    expect(failures, failures.join('\n')).toEqual([]);
  }, EVALUATION_TIMEOUT_MS);

  it('keeps the no-source case on the backend fallback path without invoking Ollama', async () => {
    const testCase = OFFLINE_CHAT_EVALUATION_CASES.find((candidate) => candidate.expectedOutcome === 'INSUFFICIENT_SOURCES');
    expect(testCase).toBeDefined();
    const search = await new MockSearchService({} as never).search(testCase!.question);

    expect(search.results).toEqual([]);
    expect(search.sourceContents).toEqual([]);
    expect(testCase!.answerChecks.length).toBeGreaterThan(0);
  });
});
