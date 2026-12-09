export type MessageRole = 'USER' | 'ASSISTANT';
export type ChatResponseStatus = 'ANSWERED' | 'INSUFFICIENT_SOURCES' | 'OUT_OF_SCOPE';

export interface Citation {
  id: string;
  title: string;
  url: string;
  sourceName: string | null;
  sourceRef?: string;
}

export interface Conversation {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  citations: Citation[];
}

export interface ConversationDetails extends Conversation {
  messages: Message[];
}

export interface KeyPoint {
  text: string;
  citations: string[];
}

export interface StructuredChatResponse {
  status: ChatResponseStatus;
  answer: string;
  keyPoints: KeyPoint[];
  warning: string | null;
  usedSources?: string[];
}

export interface ChatResponse {
  userMessage: Omit<Message, 'citations'>;
  assistantMessage: Omit<Message, 'conversationId' | 'citations'>;
  response: StructuredChatResponse;
  citations: Citation[];
}

export interface PublicChatRequest {
  message: string;
  newSession: boolean;
  history: Array<Pick<Message, 'role' | 'content'>>;
}

export interface PublicChatResponse {
  userMessage: Omit<Message, 'conversationId' | 'citations'>;
  assistantMessage: Omit<Message, 'conversationId' | 'citations'>;
  response: StructuredChatResponse;
  citations: Citation[];
}

export interface ChatDisplayMessage extends Message {
  structuredResponse?: StructuredChatResponse;
  isLoading?: boolean;
  errorMessage?: string;
}
