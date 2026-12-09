import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const backendRoot = resolve(fileURLToPath(new URL('../', import.meta.url)));

export function resolveMockDatabasePath(databaseUrl) {
  if (typeof databaseUrl !== 'string' || !databaseUrl.startsWith('file:')) {
    throw new Error('MOCK_DATABASE_URL must be a SQLite file URL');
  }

  const relativePath = databaseUrl.slice('file:'.length);
  const databasePath = resolve(backendRoot, relativePath);
  const pathFromBackendRoot = relative(backendRoot, databasePath);

  if (
    !relativePath ||
    isAbsolute(relativePath) ||
    !pathFromBackendRoot ||
    pathFromBackendRoot === '..' ||
    pathFromBackendRoot.startsWith(`..${sep}`) ||
    isAbsolute(pathFromBackendRoot)
  ) {
    throw new Error('MOCK_DATABASE_URL must point to a file inside the backend directory');
  }

  return databasePath;
}
