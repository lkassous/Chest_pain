import { Module } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { ConfigService } from '@nestjs/config';
import { MockAiService } from './mock-ai.service.js';
import { LocalOllamaService } from './local-ollama.service.js';
import { AI_PROVIDER } from './ai-provider.interface.js';

@Module({ providers: [AiService, MockAiService, LocalOllamaService, { provide: AI_PROVIDER, inject: [ConfigService, AiService, MockAiService, LocalOllamaService], useFactory: (config: ConfigService, real: AiService, mock: MockAiService, local: LocalOllamaService) => config.get('APP_MODE') === 'mock' ? mock : ['offline', 'hybrid'].includes(config.get('APP_MODE') ?? '') ? local : real }], exports: [AI_PROVIDER] })
export class AiModule {}
