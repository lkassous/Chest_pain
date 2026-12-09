import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, UserRole } from '../dist/generated/prisma/postgres/client.js';

const required = ['ADMIN_EMAIL', 'ADMIN_FIRST_NAME', 'ADMIN_LAST_NAME', 'ADMIN_PASSWORD'];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  console.error(`Missing required bootstrap variables: ${missing.join(', ')}`);
  process.exit(1);
}

if (!['hybrid', 'production'].includes(process.env.APP_MODE ?? '')) {
  console.error('Admin bootstrap is allowed only in APP_MODE=hybrid or APP_MODE=production.');
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
try {
  const protocol = new URL(databaseUrl ?? '').protocol;
  if (protocol !== 'postgresql:' && protocol !== 'postgres:') {
    throw new Error('unsupported database');
  }
} catch {
  console.error('Admin bootstrap requires a valid PostgreSQL DATABASE_URL.');
  process.exit(1);
}

const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
const firstName = process.env.ADMIN_FIRST_NAME.trim();
const lastName = process.env.ADMIN_LAST_NAME.trim();
const password = process.env.ADMIN_PASSWORD;

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('ADMIN_EMAIL must be a valid email address.');
  process.exit(1);
}
if (password.length < 14) {
  console.error('ADMIN_PASSWORD must contain at least 14 characters.');
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
try {
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    console.error('An account already uses ADMIN_EMAIL; no account was changed.');
    process.exitCode = 1;
  } else {
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.create({
      data: {
        firstName,
        lastName,
        email,
        passwordHash,
        role: UserRole.ADMIN,
        isActive: true,
      },
    });
    console.log('Initial administrator created. Remove the temporary bootstrap credentials now.');
  }
} catch {
  console.error('Admin bootstrap failed. Check database connectivity and the PostgreSQL Prisma client.');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
