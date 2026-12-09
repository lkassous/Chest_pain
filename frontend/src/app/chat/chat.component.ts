import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ChatDisplayMessage,
  PublicChatRequest,
  PublicChatResponse,
} from '../core/models/conversation.models';
import { ChatService } from '../core/services/chat.service';
import { HealthService } from '../core/services/health.service';
import { AppIconComponent } from '../shared/components/app-icon.component';

@Component({
  selector: 'app-chat',
  imports: [CommonModule, FormsModule, RouterLink, AppIconComponent],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.scss',
})
export class ChatComponent implements OnInit {
  @ViewChild('messageList') private messageList?: ElementRef<HTMLElement>;

  private readonly destroyRef = inject(DestroyRef);
  private readonly chatService = inject(ChatService);
  private readonly healthService = inject(HealthService);

  messages: ChatDisplayMessage[] = [];
  activeConversationId: string | null = null;
  draft = '';
  sending = false;
  sidebarOpen = false;
  isDemoMode = false;
  isOfflineMode = false;
  isInternetSearchMode = false;
  pageError = '';
  searchProgressMessage = 'Préparation de la recherche documentaire…';
  private failedMessageContent = '';
  private progressMessages: string[] = [];
  private progressIndex = 0;
  private progressTimer: number | null = null;

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.stopProgressAnimation());
    this.healthService.getHealth().pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((health) => {
      this.isDemoMode = health?.mode === 'mock';
      this.isOfflineMode = health?.mode === 'offline';
      this.isInternetSearchMode = health?.mode === 'hybrid' || health?.mode === 'production';
    });
  }

  newConversation(): void {
    this.sidebarOpen = false;
    this.pageError = '';
    this.failedMessageContent = '';
    this.activeConversationId = null;
    this.messages = [];
  }

  send(): void {
    const content = this.draft.trim();
    if (!content || this.sending) return;

    const history = this.toHistory(this.messages).slice(-8);
    this.draft = '';
    this.pageError = '';
    const newSession = !this.activeConversationId;
    this.activeConversationId ??= `session-${globalThis.crypto.randomUUID()}`;
    this.sendQuestion(content, history, true, newSession);
  }

  retryLastMessage(): void {
    if (this.sending || !this.failedMessageContent) return;
    const content = this.failedMessageContent;
    const settledMessages = this.messages.filter((message) => !message.errorMessage && !message.isLoading);
    const last = settledMessages.at(-1);
    const previousMessages = last?.role === 'USER' && last.content === content
      ? settledMessages.slice(0, -1)
      : settledMessages;
    this.messages = settledMessages;
    this.sendQuestion(content, this.toHistory(previousMessages).slice(-8), false);
  }

  onEnter(event: Event): void {
    if (event instanceof KeyboardEvent && event.shiftKey) return;
    event.preventDefault();
    this.send();
  }

  trackMessage(_index: number, message: ChatDisplayMessage): string {
    return message.id;
  }

  private sendQuestion(
    content: string,
    history: PublicChatRequest['history'],
    addUserMessage: boolean,
    newSession = false,
  ): void {
    const conversationId = this.activeConversationId ?? `session-${globalThis.crypto.randomUUID()}`;
    this.activeConversationId = conversationId;
    this.sending = true;
    this.startProgressAnimation();
    this.failedMessageContent = content;
    const userPendingId = `user-pending-${globalThis.crypto.randomUUID()}`;
    const assistantPendingId = `assistant-pending-${globalThis.crypto.randomUUID()}`;

    if (addUserMessage) {
      this.messages = [...this.messages, {
        id: userPendingId,
        conversationId,
        role: 'USER',
        content,
        createdAt: new Date().toISOString(),
        citations: [],
      }];
    }
    this.messages = [...this.messages, {
      id: assistantPendingId,
      conversationId,
      role: 'ASSISTANT',
      content: '',
      createdAt: new Date().toISOString(),
      citations: [],
      isLoading: true,
    }];
    this.scrollToBottom();

    this.chatService.sendPublic({ message: content, history, newSession }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: (response) => {
        const user = this.toUserDisplayMessage(response, conversationId);
        const assistant = this.toAssistantDisplayMessage(response, conversationId);
        this.messages = this.messages.flatMap((message) => {
          if (message.id === assistantPendingId) return [assistant];
          if (message.id === userPendingId) return [user];
          return [message];
        });
        this.sending = false;
        this.stopProgressAnimation();
        this.failedMessageContent = '';
        this.scrollToBottom();
      },
      error: () => {
        this.sending = false;
        this.stopProgressAnimation();
        this.messages = this.messages.map((message) => message.id === assistantPendingId
          ? { ...message, isLoading: false, errorMessage: 'Une erreur est survenue. Vérifiez la connexion au serveur puis réessayez.' }
          : message);
        this.scrollToBottom();
      },
    });
  }

  private startProgressAnimation(): void {
    this.stopProgressAnimation();
    this.progressMessages = this.isInternetSearchMode
      ? [
          'Préparation de la recherche documentaire…',
          'Recherche de sources médicales pertinentes…',
          'Sélection des contenus accessibles…',
          'Préparation de la synthèse…',
        ]
      : this.isOfflineMode
        ? [
            'Recherche dans le corpus documentaire local…',
            'Sélection des passages pertinents…',
            'Préparation de la synthèse locale…',
          ]
        : this.isDemoMode
          ? ['Préparation de la réponse de démonstration…', 'Finalisation de la réponse simulée…']
          : [
              'Recherche des ressources documentaires…',
              'Analyse des éléments disponibles…',
              'Préparation de la réponse…',
            ];

    this.progressIndex = 0;
    this.searchProgressMessage = this.progressMessages[0];
    this.progressTimer = window.setInterval(() => {
      this.progressIndex = (this.progressIndex + 1) % this.progressMessages.length;
      this.searchProgressMessage = this.progressMessages[this.progressIndex];
    }, 2200);
  }

  private stopProgressAnimation(): void {
    if (this.progressTimer !== null) {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private toHistory(messages: ChatDisplayMessage[]): PublicChatRequest['history'] {
    return messages
      .filter((message) => !message.isLoading && !message.errorMessage)
      .map(({ role, content }) => ({ role, content }));
  }

  private toUserDisplayMessage(response: PublicChatResponse, conversationId: string): ChatDisplayMessage {
    return {
      ...response.userMessage,
      conversationId,
      citations: [],
    };
  }

  private toAssistantDisplayMessage(response: PublicChatResponse, conversationId: string): ChatDisplayMessage {
    return {
      ...response.assistantMessage,
      conversationId,
      citations: response.citations,
      structuredResponse: response.response,
    };
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const container = this.messageList?.nativeElement;
      if (container) container.scrollTop = container.scrollHeight;
    });
  }
}
