import { describe, expect, it } from 'vitest';
import { MockAiService } from '../ai/mock-ai.service.js';
import { MockSearchService } from './mock-search.service.js';
import { OFFLINE_KNOWLEDGE_BASE } from './offline-knowledge-base.js';
import { OFFLINE_CHAT_EVALUATION_CASES } from '../../test/offline-chat-evaluation.cases.js';

describe('MockSearchService', () => {
  it('contains a broad set of attributed offline medical-learning cards', () => {
    expect(OFFLINE_KNOWLEDGE_BASE.length).toBeGreaterThanOrEqual(45);
    expect(OFFLINE_KNOWLEDGE_BASE.every((card) => card.url.startsWith('https://'))).toBe(true);
    expect(OFFLINE_KNOWLEDGE_BASE.every((card) => card.sourceName && card.content.length > 40)).toBe(true);
  });

  it('ranks relevant attributed local notes and returns their content without network extraction', async () => {
    const result = await new MockSearchService({} as never).search('douleur thoracique');
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results.length).toBeLessThanOrEqual(6);
    expect(result.results.some((item) => item.sourceName?.includes('NICE'))).toBe(true);
    expect(result.sourceContents.every((item) => item.extracted && item.content.length > 0)).toBe(true);
  });

  it('returns topic-specific sources for ECG and troponin questions', async () => {
    const ecg = await new MockSearchService({} as never).search('Que signifie ECG et quel est son rôle dans le SCA ?');
    const troponin = await new MockSearchService({} as never).search('Comment interpréter la troponine ?');
    expect(ecg.results[0].title).toContain('ECG');
    expect(troponin.results[0].title.toLowerCase()).toContain('troponine');
  });

  it('retrieves focused cards for red flags, differential causes, sex differences, and stable pain', async () => {
    const search = new MockSearchService({} as never);
    const cases = [
      ['Quels signes nécessitent une évaluation urgente ?', 'Signes nécessitant une aide urgente'],
      ['Quelles causes non cardiaques peuvent provoquer une douleur thoracique ?', 'Causes non coronariennes à considérer'],
      ['Comment éviter les biais selon le sexe ?', 'Éviter les différences de tri selon le sexe'],
      ['Quels éléments décrire pour un angor stable récurrent ?', 'Douleur stable et angor : éléments descriptifs'],
    ] as const;

    for (const [question, expectedTitle] of cases) {
      const result = await search.search(question);
      expect(result.results.slice(0, 3).some((item) => item.title === expectedTitle)).toBe(true);
    }
  });

  it('retrieves focused notes for pulmonary, vascular, ECG, troponin, and nursing handover topics', async () => {
    const search = new MockSearchService({} as never);
    const cases = [
      ['Que savoir sur une embolie pulmonaire et la douleur thoracique ?', 'Embolie pulmonaire dans le diagnostic différentiel'],
      ['Quels symptômes peuvent évoquer un pneumothorax ou une pneumonie ?', 'Causes pulmonaires : pneumonie, pneumothorax et pleurésie'],
      ['Un ECG normal permet-il d’exclure un SCA ?', 'Un ECG normal n’exclut pas toujours un SCA'],
      ['Une troponine élevée suffit-elle à diagnostiquer un infarctus ?', 'Limites d’une mesure isolée de troponine'],
      ['Que transmettre lors de la relève infirmière ?', 'Transmission infirmière structurée'],
      ['Quels sont les signes d’un syndrome aortique aigu ?', 'Syndrome aortique aigu'],
    ] as const;

    for (const [question, expectedTitle] of cases) {
      const result = await search.search(question);
      expect(result.results.slice(0, 3).some((item) => item.title === expectedTitle)).toBe(true);
      expect(result.sourceContents.some((item) => item.title === expectedTitle)).toBe(true);
    }
  });

  it('supports the explicit insufficient-source test case', async () => {
    const result = await new MockSearchService({} as never).search('question sans source');
    expect(result.results).toEqual([]);
    expect(result.sourceContents).toEqual([]);
  });

  it.each(OFFLINE_CHAT_EVALUATION_CASES.filter((testCase) => testCase.expectedOutcome === 'ANSWERED'))(
    'evaluation $id retrieves at least one expected source in the top three',
    async (testCase) => {
      const search = await new MockSearchService({} as never).search(testCase.question);
      const expectedTitles = testCase.expectedCardIds.map((id) => {
        const card = OFFLINE_KNOWLEDGE_BASE.find((candidate) => candidate.id === id);
        expect(card, `unknown expected card ${id} in evaluation case ${testCase.id}`).toBeDefined();
        return card!.title;
      });

      expect(
        search.results.slice(0, 3).some((result) => expectedTitles.includes(result.title)),
        `top results for ${testCase.id}: ${search.results.slice(0, 3).map((result) => result.title).join(' | ')}`,
      ).toBe(true);
    },
  );

  it('evaluation set routes out-of-domain and insufficient-source cases safely in mock AI', async () => {
    const searchService = new MockSearchService({} as never);
    const aiService = new MockAiService();
    const cases = OFFLINE_CHAT_EVALUATION_CASES.filter((testCase) => testCase.expectedOutcome !== 'ANSWERED');

    for (const testCase of cases) {
      const search = await searchService.search(testCase.question);
      const sources = search.sourceContents.map((source, index) => ({
        id: `S${index + 1}`,
        searchResultId: `evaluation-${testCase.id}-${index + 1}`,
        title: source.title,
        url: source.url,
        sourceName: source.sourceName,
        content: source.content,
      }));
      const response = await aiService.generate(testCase.question, [], sources);

      expect(response.status).toBe(testCase.expectedOutcome);
      if (testCase.expectedOutcome !== 'ANSWERED') {
        expect(response.usedSources).toEqual([]);
        expect(response.keyPoints).toEqual([]);
      }
    }
  });

  it('evaluation cases have unique IDs and explicit answer review criteria', () => {
    const ids = OFFLINE_CHAT_EVALUATION_CASES.map((testCase) => testCase.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(OFFLINE_CHAT_EVALUATION_CASES.every((testCase) => testCase.answerChecks.length > 0)).toBe(true);
  });
});
