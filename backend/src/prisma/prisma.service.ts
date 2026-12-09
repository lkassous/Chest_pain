import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as PostgresPrismaClient } from '../generated/prisma/postgres/client.js';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private client!: PostgresPrismaClient;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const mode = this.config.get<string>('APP_MODE') ?? 'production';
    if (mode === 'mock' || mode === 'offline') {
      const url = this.config.getOrThrow<string>('MOCK_DATABASE_URL');
      const [{ PrismaBetterSqlite3 }, { PrismaClient }] = await Promise.all([
        import('@prisma/adapter-better-sqlite3'),
        import('../generated/prisma/mock/client.js'),
      ]);
      this.client = new PrismaClient({
        adapter: new PrismaBetterSqlite3({ url }),
      }) as unknown as PostgresPrismaClient;
    } else {
      this.client = new PostgresPrismaClient({
        adapter: new PrismaPg({
          connectionString: this.config.getOrThrow<string>('DATABASE_URL'),
        }),
      });
    }
    await this.client.$connect();
  }

  get user(): PostgresPrismaClient['user'] { return this.client.user; }
  get conversation(): PostgresPrismaClient['conversation'] { return this.client.conversation; }
  get message(): PostgresPrismaClient['message'] { return this.client.message; }
  get searchResult(): PostgresPrismaClient['searchResult'] { return this.client.searchResult; }
  get citation(): PostgresPrismaClient['citation'] { return this.client.citation; }
  get auditLog(): PostgresPrismaClient['auditLog'] { return this.client.auditLog; }

  get $transaction(): PostgresPrismaClient['$transaction'] {
    return this.client.$transaction.bind(this.client) as PostgresPrismaClient['$transaction'];
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) await this.client.$disconnect();
  }
}
