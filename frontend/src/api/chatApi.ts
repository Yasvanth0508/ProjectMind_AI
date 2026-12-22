import { Chat, Message } from '../types';
import { jsonRequest, records, save } from './client';

function chat(row: Record<string, any>): Chat {
  return { id: row.id, title: row.title, createdAt: row.created_at, messages: [] };
}

export async function fetchChats(projectId: string) {
  return records((await jsonRequest(`/chats/${projectId}`)).chats).map(chat);
}

export async function createChat(projectId: string, title: string) {
  return chat(await save('/chats', 'chat', { project_id: projectId, title }));
}

export async function updateChatTitle(chatId: string, title: string) {
  return chat(await save('/chats', 'chat', { chat_id: chatId, title }, 'PATCH'));
}

export async function fetchMessages(chatId: string): Promise<Message[]> {
  return records((await jsonRequest(`/messages/${chatId}`)).messages).map(row => ({
    id: row.id, role: row.role, sources: Array.isArray(row.sources) ? row.sources : [], turnId: row.turn_id, status: row.status, content: String(row.content ?? ''), timestamp: row.created_at,
  }));
}
