import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ConversationService } from './conversation.service';

describe('ConversationService', () => {
  let service: ConversationService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ConversationService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ConversationService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('lists conversations from NestJS', () => {
    service.list().subscribe((conversations) => expect(conversations.length).toBe(1));
    const request = httpMock.expectOne('http://localhost:3000/conversations');
    expect(request.request.method).toBe('GET');
    request.flush([{ id: 'conversation-id', title: 'Nouvelle conversation', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }]);
  });

  it('creates and deletes a conversation with the expected API contract', () => {
    service.create().subscribe();
    const createRequest = httpMock.expectOne('http://localhost:3000/conversations');
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({});
    createRequest.flush({ id: 'conversation-id', title: 'Nouvelle conversation', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' });

    service.delete('conversation-id').subscribe();
    const deleteRequest = httpMock.expectOne('http://localhost:3000/conversations/conversation-id');
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush(null, { status: 204, statusText: 'No Content' });
  });
});
