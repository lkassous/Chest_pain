import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContentExtractorService } from './content-extractor.service.js';
import { SearchService } from './search.service.js';
import { MockSearchService } from './mock-search.service.js';
import { SEARCH_PROVIDER } from './search-provider.interface.js';
import { EuropePmcSearchService } from './europe-pmc-search.service.js';
import { MultiSourceSearchService } from './multi-source-search.service.js';
import { PubmedSearchService } from './pubmed-search.service.js';

@Module({
  providers: [
    SearchService,
    MockSearchService,
    EuropePmcSearchService,
    PubmedSearchService,
    MultiSourceSearchService,
    ContentExtractorService,
    {
      provide: SEARCH_PROVIDER,
      inject: [ConfigService, MultiSourceSearchService, MockSearchService],
      useFactory: (config: ConfigService, online: MultiSourceSearchService, local: MockSearchService) =>
        ['hybrid', 'production'].includes(config.get('APP_MODE') ?? '') ? online : local,
    },
  ],
  exports: [SEARCH_PROVIDER],
})
export class SearchModule {}
