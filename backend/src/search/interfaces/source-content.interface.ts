export interface AiSource {
  title: string;
  url: string;
  sourceName: string | null;
  content: string;
}

export interface SourceContent extends AiSource {
  extracted: boolean;
  error?: 'unsafe_url' | 'unsupported_content_type' | 'content_too_large' | 'timeout' | 'fetch_failed';
}
