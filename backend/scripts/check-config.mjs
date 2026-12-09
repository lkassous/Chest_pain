const variables = [
  'APP_MODE',
  'DATABASE_URL',
  'MOCK_DATABASE_URL',
  'JWT_SECRET',
  'BRAVE_SEARCH_API_KEY',
  'OPENAI_API_KEY',
  'OPENAI_MODEL',
  'OLLAMA_URL',
  'OLLAMA_MODEL',
];

for (const variable of variables) {
  const value = process.env[variable];
  console.log(`${variable}: ${value?.trim() ? 'configured' : 'missing'}`);
}
