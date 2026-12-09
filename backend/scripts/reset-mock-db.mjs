import { rm } from 'node:fs/promises';
import { resolveMockDatabasePath } from './mock-database-path.mjs';

if (process.env.APP_MODE !== 'mock') {
  throw new Error('mock:reset is restricted to APP_MODE=mock');
}

const databasePath = resolveMockDatabasePath(process.env.MOCK_DATABASE_URL);
await rm(databasePath, { force: true });
await rm(`${databasePath}-journal`, { force: true });
console.log('Mock SQLite database removed. Run prisma:mock:push and prisma:mock:seed to recreate it.');
