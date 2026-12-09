export interface NormalizedSearchResult {
  title: string;
  url: string;
  snippet: string | null;
  sourceName: string | null;
  publishedAt: Date | null;
  relevanceScore: number;
}

export interface SearchExecution {
  query: string;
  results: NormalizedSearchResult[];
  sourceContents: SourceContent[];
}

export interface BraveWebResult {
  title?: unknown;
  url?: unknown;
  description?: unknown;
  published_at?: unknown;
  profile?: {
    long_name?: unknown;
    name?: unknown;
  };
}

export interface BraveSearchResponse {
  web?: {
    results?: BraveWebResult[];
  };
}
import { SourceContent } from './source-content.interface.js';
