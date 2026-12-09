import { AiResponse } from './interfaces/ai-response.interface.js';
import { AiSource } from './interfaces/ai-source.interface.js';

export const AI_PROVIDER = Symbol('AI_PROVIDER');
export interface AiProvider { generate(question: string, history: Array<{ role: string; content: string }>, sources: AiSource[]): Promise<AiResponse>; }
