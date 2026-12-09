import { NormalizedSearchResult, SearchExecution } from './interfaces/search-result.interface.js';

export const SEARCH_PROVIDER = Symbol('SEARCH_PROVIDER');

export interface SearchProvider {
  search(question: string): Promise<SearchExecution>;
  saveResults(messageId: string, query: string, results: NormalizedSearchResult[]): ReturnType<import('./search.service.js').SearchService['saveResults']>;
}
