import bcrypt from 'bcrypt';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient, UserRole } from '../src/generated/prisma/mock/client.js';

if (process.env.APP_MODE !== 'mock') throw new Error('Mock seed is restricted to APP_MODE=mock');
const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.MOCK_DATABASE_URL ?? 'file:./prisma/dev.mock.db' }),
});
const adminHash = await bcrypt.hash('DemoAdmin123!', 12);
await prisma.user.upsert({ where: { email: 'admin@demo.local' }, update: {}, create: { firstName: 'Admin', lastName: 'Demo', email: 'admin@demo.local', passwordHash: adminHash, role: UserRole.ADMIN } });
await prisma.$disconnect();
