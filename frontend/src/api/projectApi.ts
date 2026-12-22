import { Project } from '../types';
import { jsonRequest, records, save } from './client';

function project(row: Record<string, any>): Project {
  return { id: row.id, name: row.name, description: row.description, createdAt: row.created_at, chats: [], documents: [] };
}

export async function fetchProjects() {
  return records((await jsonRequest('/projects')).projects).map(row => {
    const item = project(row);
    if (Array.isArray(row.pm_chats)) {
      item.chats = records(row.pm_chats).map(chat => ({
        id: chat.id, title: chat.title, createdAt: chat.created_at, messages: [],
      })).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    }
    return { ...item, includesChats: Array.isArray(row.pm_chats) };
  });
}

export async function createProject(name: string, description: string) {
  return project(await save('/projects', 'project', { id: crypto.randomUUID(), name, description }));
}

export async function editProject(id: string, name: string, description: string) {
  return project(await save(`/projects/${id}`, 'project', { name, description }, 'PATCH'));
}

export async function removeItem(kind: 'projects' | 'chats', id: string) {
  const data = await jsonRequest(`/${kind}/${id}`, { method: 'DELETE' });
  if (data.deleted !== id) throw new Error('The server did not confirm deletion.');
}
