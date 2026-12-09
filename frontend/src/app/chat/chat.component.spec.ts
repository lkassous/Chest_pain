import { ComponentFixture, TestBed } from '@angular/core/testing';
import { convertToParamMap, ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { ChatComponent } from './chat.component';
import { AuthService } from '../core/auth/auth.service';
import { ChatService } from '../core/services/chat.service';
import { ConversationService } from '../core/services/conversation.service';
import { HealthService } from '../core/services/health.service';
import { ChatResponse, Conversation } from '../core/models/conversation.models';

describe('ChatComponent', () => {
  let fixture: ComponentFixture<ChatComponent>;
  let component: ChatComponent;
  let conversationService: jasmine.SpyObj<ConversationService>;
  let chatService: jasmine.SpyObj<ChatService>;
  let router: Router;
  let navigateSpy: jasmine.Spy;
  let routeParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const conversation: Conversation = { id: 'conversation-id', title: 'Nouvelle conversation', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
  const response: ChatResponse = {
    userMessage: { id: 'user-message', conversationId: conversation.id, role: 'USER', content: 'Question', createdAt: '2026-01-01T00:00:00.000Z' },
    assistantMessage: { id: 'assistant-message', role: 'ASSISTANT', content: 'Réponse', createdAt: '2026-01-01T00:00:01.000Z' },
    response: { status: 'ANSWERED', answer: 'Réponse documentée', keyPoints: [{ text: 'Point important', citations: ['S1'] }], warning: 'Rester dans le cadre des protocoles.', },
    citations: [{ id: 'citation-id', sourceRef: 'S1', title: 'Source de démonstration', url: 'https://example.com/mock/source-1', sourceName: 'Source de démonstration' }],
  };

  beforeEach(async () => {
    conversationService = jasmine.createSpyObj<ConversationService>('ConversationService', ['list', 'create', 'getById', 'delete']);
    chatService = jasmine.createSpyObj<ChatService>('ChatService', ['send']);
    conversationService.list.and.returnValue(of([]));
    conversationService.create.and.returnValue(of(conversation));
    conversationService.getById.and.returnValue(of({ ...conversation, messages: [] }));
    conversationService.delete.and.returnValue(of(void 0));
    chatService.send.and.returnValue(of(response));
    routeParams = new BehaviorSubject(convertToParamMap({}));

    await TestBed.configureTestingModule({
      imports: [ChatComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: routeParams.asObservable() } },
        { provide: ConversationService, useValue: conversationService },
        { provide: ChatService, useValue: chatService },
        { provide: HealthService, useValue: { getHealth: () => of({ status: 'ok', mode: 'mock' }) } },
        { provide: AuthService, useValue: { currentUser: of({ firstName: 'Nurse', lastName: 'Demo' }), logout: () => undefined } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    navigateSpy = spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ChatComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('displays the empty state and mock banner', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Assistant documentaire spécialisé');
    expect(text).toContain('Mode démonstration');
  });

  it('shows a distinct banner for local LLM offline mode', () => {
    component.isOfflineMode = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent as string).toContain('Mode hors ligne');
    expect(fixture.nativeElement.textContent as string).toContain('modèle local');
  });

  it('waits for the first chat response before navigating, then renders the ANSWERED response with citations', () => {
    const chatResponse = new Subject<ChatResponse>();
    chatService.send.and.returnValue(chatResponse);
    component.draft = 'Question';
    component.send();
    fixture.detectChanges();
    expect(conversationService.create).toHaveBeenCalled();
    expect(chatService.send).toHaveBeenCalledWith({ conversationId: conversation.id, message: 'Question' });
    expect(navigateSpy).not.toHaveBeenCalled();

    chatResponse.next(response);
    fixture.detectChanges();
    expect(component.sending).toBeFalse();
    expect(navigateSpy).toHaveBeenCalledOnceWith(['/chat', conversation.id]);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Réponse documentée');
    expect(text).toContain('Points importants');
    expect(fixture.nativeElement.querySelectorAll('.citation-link').length).toBe(1);
  });

  it('sends exactly one chat request in an existing conversation and keeps the assistant response visible', () => {
    routeParams.next(convertToParamMap({ conversationId: conversation.id }));
    fixture.detectChanges();
    chatService.send.calls.reset();
    conversationService.create.calls.reset();

    component.draft = 'Question de suivi';
    component.send();
    fixture.detectChanges();

    expect(conversationService.create).not.toHaveBeenCalled();
    expect(chatService.send).toHaveBeenCalledTimes(1);
    expect(chatService.send).toHaveBeenCalledWith({ conversationId: conversation.id, message: 'Question de suivi' });
    expect(component.sending).toBeFalse();
    expect((fixture.nativeElement.textContent as string)).toContain('Point important');
  });

  it('renders OUT_OF_SCOPE and INSUFFICIENT_SOURCES as informative states', () => {
    component.messages = [{ id: 'out', conversationId: conversation.id, role: 'ASSISTANT', content: '', createdAt: '', citations: [], structuredResponse: { ...response.response, status: 'OUT_OF_SCOPE' } }];
    fixture.detectChanges();
    expect((fixture.nativeElement.textContent as string)).toContain('Question hors domaine');

    component.messages = [{ id: 'insufficient', conversationId: conversation.id, role: 'ASSISTANT', content: '', createdAt: '', citations: [], structuredResponse: { ...response.response, status: 'INSUFFICIENT_SOURCES' } }];
    fixture.detectChanges();
    expect((fixture.nativeElement.textContent as string)).toContain('Sources insuffisantes');
  });

  it('deletes a conversation after confirmation', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    component.conversations = [conversation];
    component.deleteConversation(conversation, new Event('click'));
    expect(conversationService.delete).toHaveBeenCalledWith(conversation.id);
    expect(component.conversations).toEqual([]);
  });
});
