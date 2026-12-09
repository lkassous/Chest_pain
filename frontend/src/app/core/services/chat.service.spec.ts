import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChatService } from './chat.service';

describe('ChatService', () => {
  let service: ChatService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ChatService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ChatService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('sends only conversationId and message to NestJS', () => {
    service.send({ conversationId: 'conversation-id', message: 'Question documentaire' }).subscribe((response) => {
      expect(response.response.status).toBe('ANSWERED');
    });
    const request = httpMock.expectOne('http://localhost:3000/chat');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ conversationId: 'conversation-id', message: 'Question documentaire' });
    request.flush({
      userMessage: { id: 'user-message', conversationId: 'conversation-id', role: 'USER', content: 'Question documentaire', createdAt: '2026-01-01T00:00:00.000Z' },
      assistantMessage: { id: 'assistant-message', role: 'ASSISTANT', content: 'Réponse', createdAt: '2026-01-01T00:00:00.000Z' },
      response: { status: 'ANSWERED', answer: 'Réponse', keyPoints: [], warning: null },
      citations: [],
    });
  });
});
