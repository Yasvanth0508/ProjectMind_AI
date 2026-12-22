import { DocFile } from '../types';
import { jsonRequest, request, records } from './client';

export async function uploadProjectFile(projectId: string, file: File): Promise<DocFile> {
  const body = new FormData();
  body.append('project_id', projectId);
  body.append('file', file);
  const result = await jsonRequest('/upload', { method: 'POST', body });
  if (!result.document_id || result.project_id !== projectId || result.status !== 'pending') {
    throw new Error('Indexing was not confirmed.');
  }
  return {
    id: result.document_id, name: file.name, type: file.type,
    size: `${Math.ceil(file.size / 1024)} KB`, uploadedAt: new Date().toLocaleDateString(),
  };
}

export interface LibraryItem {
  id: string;
  filename: string;
  byte_size: number | null;
  status: 'ready' | 'failed' | 'pending';
  created_at: string;
  stored_chunks: number;
  total_chunks: number;
  lease_until: string | null;
  index_error: string | null;
}

export async function listDocuments(projectId: string): Promise<LibraryItem[]> {
  const response = await jsonRequest(`/projects/${projectId}/documents`);
  return records(response.documents) as LibraryItem[];
}

export async function originalPDF(id: string) {
  const result = await request(`/documents/${id}/file`);
  if (!result.headers.get('content-type')?.startsWith('application/pdf')) throw new Error('Expected a PDF.');
  return URL.createObjectURL(await result.blob());
}

export async function deletePDF(id: string) {
  const result = await jsonRequest(`/documents/${id}`, { method: 'DELETE' });
  if (result.deleted !== id) throw new Error('Could not confirm deletion.');
}

export async function retryPDF(id: string) {
  const result = await jsonRequest(`/documents/${id}/retry`, { method: 'POST' });
  if (result.document_id !== id) throw new Error('Retry not confirmed.');
}
