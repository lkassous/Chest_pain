import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '../src/generated/prisma/mock/client.js';

if (process.env.APP_MODE !== 'offline') {
  console.error('Refusing to run: APP_MODE must be offline.');
  process.exit(1);
}

const port = Number(process.env.PORT ?? 3000);
const baseUrl = `http://localhost:${port}`;
const email = `offline-e2e-${randomUUID()}@demo.local`;
const password = `LocalE2E${randomBytes(16).toString('hex')}!`;
const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.MOCK_DATABASE_URL ?? 'file:./prisma/dev.mock.db' }),
});

let userId;
let stage = 'health check';
let resultSummary;

async function request(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${method} ${path}`);
  }

  if (response.status === 204) return undefined;
  return response.json();
}

try {
  const health = await request('/health');
  assert.equal(health.status, 'ok');
  assert.equal(health.mode, 'offline');

  stage = 'temporary test account registration';
  const auth = await request('/auth/register', {
    method: 'POST',
    body: { firstName: 'Offline', lastName: 'Evaluation', email, password },
  });
  userId = auth.user?.id;
  assert.ok(userId);
  assert.ok(auth.accessToken);
  assert.equal(auth.user.role, 'USER');
  assert.equal(Object.hasOwn(auth.user, 'passwordHash'), false);

  stage = 'authenticated profile';
  const currentUser = await request('/auth/me', { token: auth.accessToken });
  assert.equal(currentUser.id, userId);
  assert.equal(currentUser.email, email);
  assert.equal(Object.hasOwn(currentUser, 'passwordHash'), false);

  stage = 'conversation creation';
  const conversation = await request('/conversations', {
    method: 'POST',
    token: auth.accessToken,
    body: { title: 'Vérification E2E — douleur thoracique' },
  });
  assert.ok(conversation.id);

  stage = 'local LLM chat request';
  const chat = await request('/chat', {
    method: 'POST',
    token: auth.accessToken,
    body: {
      conversationId: conversation.id,
      message: 'Quels sont les principaux signes d’alerte associés à une douleur thoracique ?',
    },
  });
  assert.equal(chat.userMessage?.role, 'USER');
  assert.equal(chat.assistantMessage?.role, 'ASSISTANT');
  assert.equal(chat.response?.status, 'ANSWERED');
  assert.ok(chat.response.answer.length > 0);
  assert.ok(Array.isArray(chat.citations));
  assert.ok(chat.citations.length > 0);
  assert.equal(Object.hasOwn(chat, 'accessToken'), false);

  stage = 'persisted search results and citations';
  const searchResults = await prisma.searchResult.findMany({
    where: { messageId: chat.userMessage.id },
    select: { id: true, title: true, url: true, sourceName: true },
  });
  const storedCitations = await prisma.citation.findMany({
    where: { messageId: chat.assistantMessage.id },
    select: { searchResultId: true, title: true, url: true, sourceName: true },
  });
  const searchResultsById = new Map(searchResults.map((item) => [item.id, item]));
  assert.ok(searchResults.length > 0);
  assert.ok(storedCitations.length > 0);
  assert.equal(storedCitations.length, chat.citations.length);
  for (const citation of storedCitations) {
    assert.ok(citation.searchResultId);
    const source = searchResultsById.get(citation.searchResultId);
    assert.ok(source, 'citation must link to a SearchResult from the user message');
    assert.equal(citation.title, source.title);
    assert.equal(citation.url, source.url);
    assert.equal(citation.sourceName, source.sourceName);
    assert.match(citation.url, /^https:\/\//);
  }
  for (const citation of chat.citations) {
    assert.ok(citation.sourceRef);
    assert.ok(citation.title);
    assert.ok(citation.url);
  }

  stage = 'conversation history';
  const history = await request(`/conversations/${conversation.id}`, { token: auth.accessToken });
  const userMessage = history.messages.find((message) => message.id === chat.userMessage.id);
  const assistantMessage = history.messages.find((message) => message.id === chat.assistantMessage.id);
  assert.ok(userMessage);
  assert.ok(assistantMessage);
  assert.ok(assistantMessage.citations.length > 0);
  assert.equal(Object.hasOwn(assistantMessage, 'passwordHash'), false);

  stage = 'audit trail';
  const auditLogs = await prisma.auditLog.findMany({
    where: { userId, action: { in: ['CREATE_CONVERSATION', 'SEND_MESSAGE'] } },
    select: { action: true },
  });
  const actions = new Set(auditLogs.map((entry) => entry.action));
  assert.ok(actions.has('CREATE_CONVERSATION'));
  assert.ok(actions.has('SEND_MESSAGE'));

  resultSummary = {
    mode: health.mode,
    registration: 'passed',
    authMe: 'passed',
    conversation: 'passed',
    chatStatus: chat.response.status,
    searchResultCount: searchResults.length,
    citationCount: storedCitations.length,
    citationSearchResultLinks: 'valid',
    history: 'passed',
    auditActions: [...actions],
  };
} catch (error) {
  const detail = error instanceof Error && /^HTTP \d+ for /.test(error.message) ? ` (${error.message})` : '';
  console.error(`Offline chat E2E failed at ${stage}${detail}.`);
  process.exitCode = 1;
} finally {
  if (userId) {
    try {
      await prisma.auditLog.deleteMany({ where: { userId } });
      await prisma.user.delete({ where: { id: userId } });
      if (resultSummary) resultSummary.cleanup = 'temporary account and related data removed';
    } catch {
      console.error('Cleanup failed: check the local SQLite database for the temporary E2E account.');
      process.exitCode = 1;
    }
  }
  await prisma.$disconnect();
}

if (resultSummary && process.exitCode !== 1) {
  console.log(JSON.stringify(resultSummary));
}
