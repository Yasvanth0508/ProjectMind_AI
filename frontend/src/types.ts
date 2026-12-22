export interface DocFile {
  id: string;
  name: string;
  size: string;
  type: string;
  uploadedAt: string;
}

export interface Source {
  document_id: string;
  filename: string;
  page: number;
  citation: number;
  aliases?: number[];
  excerpt?: string;
  chunk_id: string;
}

export interface Message {
  sources?: Source[];
  turnId?: string;
  status?: 'complete' | 'interrupted';
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  attachments?: DocFile[];
}

export interface Chat {
  id: string;
  title: string;
  createdAt: string;
  messages: Message[];
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  chats: Chat[];
  documents: DocFile[];
}
