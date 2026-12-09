import { describe, expect, it, vi } from 'vitest';
import { LocalOllamaService } from './local-ollama.service.js';

describe('LocalOllamaService', () => {
  it('uses local Ollama structured output and keeps only source IDs that exist', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { content: JSON.stringify({ status: 'ANSWERED', answer: 'Résumé', keyPoints: [{ text: 'Point', citations: ['S1', 'S99'] }], warning: null, usedSources: ['S1', 'S99'] }) } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const service = new LocalOllamaService({ get: (key: string) => key === 'OLLAMA_MODEL' ? 'qwen3:4b-instruct' : undefined } as never);
    const result = await service.generate('question', [], [{ id: 'S1', searchResultId: 'db-1', title: 'Source', url: 'https://source.test', sourceName: 'Source', content: 'Contenu local' }]);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:11434/api/chat');
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as {
      think: boolean;
      format: { type: string };
      messages: Array<{ content: string }>;
    };
    expect(requestBody.think).toBe(false);
    expect(requestBody.format.type).toBe('object');
    const promptInput = JSON.parse(requestBody.messages[1].content) as {
      sources: Array<Record<string, unknown>>;
    };
    expect(promptInput.sources[0]).not.toHaveProperty('url');
    expect(promptInput.sources[0]).not.toHaveProperty('searchResultId');
    expect(result.keyPoints[0].citations).toEqual(['S1']);
    expect(result.usedSources).toEqual(['S1']);
    vi.unstubAllGlobals();
  });

  it('returns a controlled service error when Ollama is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const service = new LocalOllamaService({ get: () => undefined } as never);
    await expect(service.generate('question', [], [])).rejects.toMatchObject({ status: 503 });
    vi.unstubAllGlobals();
  });

  it('normalizes an insufficient status when the model actually returns cited points', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { content: JSON.stringify({ status: 'INSUFFICIENT_SOURCES', answer: 'Résumé appuyé par une source', keyPoints: [{ text: 'Point', citations: ['S1'] }], warning: null, usedSources: ['S1'] }) } }), { status: 200 })));
    const service = new LocalOllamaService({ get: () => undefined } as never);
    const response = await service.generate('question', [], [{ id: 'S1', searchResultId: 'result-1', title: 'Source', url: 'https://source.test', sourceName: 'Source', content: 'Extrait' }]);
    expect(response.status).toBe('ANSWERED');
    vi.unstubAllGlobals();
  });

  it('does not allow ANSWERED without a validated source reference', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { content: JSON.stringify({ status: 'ANSWERED', answer: 'Réponse sans référence', keyPoints: [], warning: null, usedSources: ['S99'] }) } }), { status: 200 })));
    const service = new LocalOllamaService({ get: () => undefined } as never);
    const response = await service.generate('question', [], [{ id: 'S1', searchResultId: 'result-1', title: 'Source', url: 'https://source.test', sourceName: 'Source', content: 'Extrait' }]);
    expect(response.status).toBe('INSUFFICIENT_SOURCES');
    expect(response.usedSources).toEqual([]);
    vi.unstubAllGlobals();
  });
});
