import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';
import { PublicChatController } from './public-chat.controller.js';
import { PublicChatService } from './public-chat.service.js';
import { SearchModule } from '../search/search.module.js';
import { AiModule } from '../ai/ai.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';

@Module({
  imports: [SearchModule, AiModule, AuthModule, PrismaModule],
  controllers: [ChatController, PublicChatController],
  providers: [ChatService, PublicChatService],
})
export class ChatModule {}
