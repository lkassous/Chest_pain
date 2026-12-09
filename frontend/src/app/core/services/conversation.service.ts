import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Conversation, ConversationDetails } from '../models/conversation.models';

@Injectable({ providedIn: 'root' })
export class ConversationService {
  private readonly endpoint = `${environment.apiUrl}/conversations`;

  constructor(private readonly http: HttpClient) {}

  create(title?: string): Observable<Conversation> {
    return this.http.post<Conversation>(this.endpoint, title ? { title } : {});
  }

  list(): Observable<Conversation[]> {
    return this.http.get<Conversation[]>(this.endpoint);
  }

  getById(conversationId: string): Observable<ConversationDetails> {
    return this.http.get<ConversationDetails>(`${this.endpoint}/${conversationId}`);
  }

  delete(conversationId: string): Observable<void> {
    return this.http.delete<void>(`${this.endpoint}/${conversationId}`);
  }
}
