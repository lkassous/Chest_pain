import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { HealthController } from './health.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { AiModule } from './ai/ai.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ChatModule } from './chat/chat.module.js';
import { ConversationsModule } from './conversations/conversations.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: '.env',
      validate: (environment) => {
        if (!['mock', 'offline', 'hybrid', 'production'].includes(environment.APP_MODE ?? 'production')) throw new Error('APP_MODE must be mock, offline, hybrid or production');
        const jwtSecret = environment.JWT_SECRET;
        if (typeof jwtSecret !== 'string' || jwtSecret.trim().length < 32) {
          throw new Error('JWT_SECRET must be set and contain at least 32 characters');
        }
        return environment;
      },
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 60 }],
      errorMessage: 'Too many requests. Please try again shortly.',
    }),
    PrismaModule,
    AuthModule,
    AdminModule,
    AiModule,
    ConversationsModule,
    ChatModule,
  ],
  controllers: [AppController, HealthController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
