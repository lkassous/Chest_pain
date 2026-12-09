import { Injectable } from '@nestjs/common';
import { AiResponse } from './interfaces/ai-response.interface.js';
import { AiSource } from './interfaces/ai-source.interface.js';

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

@Injectable()
export class MockAiService {
  async generate(question: string, _history: Array<{ role: string; content: string }>, sources: AiSource[]): Promise<AiResponse> {
    if (/programm|football|meteo|windows|capitale/.test(normalize(question))) {
      return { status: 'OUT_OF_SCOPE', answer: '[MODE DÉMONSTRATION] Cette question ne concerne pas la douleur thoracique et son évaluation.', keyPoints: [], warning: null, usedSources: [] };
    }
    if (sources.length === 0) {
      return { status: 'INSUFFICIENT_SOURCES', answer: '[MODE DÉMONSTRATION] Les sources de la base locale ne suffisent pas pour cette question.', keyPoints: [], warning: 'Réponse simulée, à ne pas utiliser pour une décision clinique.', usedSources: [] };
    }

    const relevantSources = sources.slice(0, 3);
    const ids = relevantSources.map((source) => source.id);
    const answer = `[MODE DÉMONSTRATION — base documentaire locale] Voici les éléments documentaires retrouvés pour votre question. Cette synthèse est produite par le mode de test, pas par un modèle médical.`;
    const keyPoints = relevantSources.slice(0, 2).map((source) => ({
      text: source.content,
      citations: [source.id],
    }));
    return {
      status: 'ANSWERED',
      answer,
      keyPoints,
      warning: 'Contenu éducatif de démonstration. Il ne fournit ni diagnostic ni conduite individuelle ; appliquez les protocoles locaux.',
      usedSources: ids,
    };
  }
}
