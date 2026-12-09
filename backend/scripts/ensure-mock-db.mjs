import { mkdir, open } from 'node:fs/promises';
import { dirname } from 'node:path';
import { resolveMockDatabasePath } from './mock-database-path.mjs';

const databasePath = resolveMockDatabasePath(process.env.MOCK_DATABASE_URL);
await mkdir(dirname(databasePath), { recursive: true });
const handle = await open(databasePath, 'a');
await handle.close();
