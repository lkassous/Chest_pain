import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ChatResponse, PublicChatRequest, PublicChatResponse } from '../models/conversation.models';

export interface SendMessageRequest {
  conversationId: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ChatService {
  constructor(private readonly http: HttpClient) {}

  send(payload: SendMessageRequest): Observable<ChatResponse> {
    return this.http.post<ChatResponse>(`${environment.apiUrl}/chat`, payload);
  }

  sendPublic(payload: PublicChatRequest): Observable<PublicChatResponse> {
    return this.http.post<PublicChatResponse>(`${environment.apiUrl}/chat/public`, payload);
  }
}
