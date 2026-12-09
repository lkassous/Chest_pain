import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // Generate/validate can run before deployment secrets are available.
    // Database commands still require the real DATABASE_URL at runtime.
    url: process.env.DATABASE_URL ?? 'postgresql://local:local@localhost:5432/chest_pain_assistant',
  },
});
