import { describe, expect, it } from 'vitest';
import { MockAiService } from './mock-ai.service.js';

const sources = [{ id: 'S1', searchResultId: 'result-1', title: 'Demo', url: 'https://example.com/mock/source-1', sourceName: 'Source de démonstration', content: 'MOCK' }];

describe('MockAiService', () => {
  it('returns the same answer contract without external calls', async () => {
    const response = await new MockAiService().generate('douleur thoracique', [], sources);
    expect(response.status).toBe('ANSWERED');
    expect(response.usedSources).toEqual(['S1']);
  });
  it('returns OUT_OF_SCOPE for deterministic unrelated questions', async () => {
    await expect(new MockAiService().generate('météo demain', [], sources)).resolves.toMatchObject({ status: 'OUT_OF_SCOPE' });
  });
  it('returns INSUFFICIENT_SOURCES without citations', async () => {
    await expect(new MockAiService().generate('douleur thoracique', [], [])).resolves.toMatchObject({ status: 'INSUFFICIENT_SOURCES', usedSources: [] });
  });
});
