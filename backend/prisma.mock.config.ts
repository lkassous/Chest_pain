import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// The Prisma 7.10 Windows schema engine can hide SQLite diagnostics unless
// its Rust logger is enabled. Keep this scoped to local mock CLI operations.
process.env.RUST_LOG ??= 'info';

export default defineConfig({
  schema: 'prisma/schema.mock.prisma',
  datasource: {
    url: process.env.MOCK_DATABASE_URL ?? 'file:./prisma/dev.mock.db',
  },
});
