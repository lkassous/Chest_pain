export type AiResponseStatus = 'ANSWERED' | 'INSUFFICIENT_SOURCES' | 'OUT_OF_SCOPE';

export interface AiKeyPoint {
  text: string;
  citations: string[];
}

export interface AiResponse {
  status: AiResponseStatus;
  answer: string;
  keyPoints: AiKeyPoint[];
  warning: string | null;
  usedSources: string[];
}
