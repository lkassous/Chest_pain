const mode = process.env.APP_MODE;
const databaseUrl = process.env.DATABASE_URL;
let postgresUrlIsValid = false;
try {
  const parsedUrl = new URL(databaseUrl ?? '');
  postgresUrlIsValid = ['postgres:', 'postgresql:'].includes(parsedUrl.protocol);
} catch {
  postgresUrlIsValid = false;
}
const composeDatabaseIsConfigured = Boolean(
  process.env.POSTGRES_DB?.trim()
  && process.env.POSTGRES_USER?.trim()
  && process.env.POSTGRES_PASSWORD?.trim(),
);
const composePasswordIsStrong = /^[a-f0-9]{64,}$/i.test(process.env.POSTGRES_PASSWORD?.trim() ?? '');
const jwtSecret = process.env.JWT_SECRET?.trim() ?? '';
const jwtSecretIsStrong = /^[a-f0-9]{64,}$/i.test(jwtSecret);
const frontendOrigins = (process.env.FRONTEND_URL ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const frontendOriginsAreHttps = frontendOrigins.length > 0 && frontendOrigins.every((origin) => {
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' && parsed.pathname === '/' && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
});
const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? '');
const checks = [
  ['APP_MODE', mode === 'hybrid'],
  ['DATABASE_URL', postgresUrlIsValid || (composeDatabaseIsConfigured && composePasswordIsStrong)],
  ['JWT_SECRET', jwtSecretIsStrong],
  ['FRONTEND_URL', frontendOriginsAreHttps],
  ['TRUST_PROXY_HOPS', Number.isInteger(proxyHops) && proxyHops >= 1 && proxyHops <= 5],
];

if (mode === 'hybrid') {
  let ollamaUrlIsValid = false;
  try {
    const ollamaUrl = new URL(process.env.OLLAMA_URL ?? '');
    ollamaUrlIsValid = ['http:', 'https:'].includes(ollamaUrl.protocol);
  } catch {
    ollamaUrlIsValid = false;
  }
  checks.push(['OLLAMA_URL', ollamaUrlIsValid]);
  checks.push(['OLLAMA_MODEL', Boolean(process.env.OLLAMA_MODEL?.trim())]);
  checks.push(['OLLAMA_IMAGE', Boolean(process.env.OLLAMA_IMAGE?.trim()) && !process.env.OLLAMA_IMAGE.trim().endsWith(':latest')]);
}

for (const [name, configured] of checks) {
  console.log(`${name}: ${configured ? 'configured' : 'missing or invalid'}`);
}

if (mode === 'hybrid') {
  console.log(`BRAVE_SEARCH_API_KEY: ${process.env.BRAVE_SEARCH_API_KEY?.trim() ? 'configured' : 'optional / missing'}`);
}

if (checks.some(([, configured]) => !configured)) {
  process.exitCode = 1;
}
