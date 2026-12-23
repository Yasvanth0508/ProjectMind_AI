import { DocFile } from '../types';
import { jsonRequest, request, records } from './client';

export const sourceAccept = '.pdf,.png,.jpg,.jpeg,.webp';
export function sourceError(file: File) {
  const pdf = file.type === 'application/pdf';
  if (!pdf && !['image/png','image/jpeg','image/webp'].includes(file.type)) return 'Choose a PDF, PNG, JPEG or WebP.';
  const limit = pdf ? 10 : 4;
  return file.size > limit * 1024 * 1024 ? `Choose a file up to ${limit} MB.` : '';
}

export async function uploadProjectFile(projectId: string, file: File | string): Promise<DocFile> {
  const body = new FormData();
  body.append('project_id', projectId);
  if (typeof file === 'string') body.append('url', file);
  else {
    const error = sourceError(file);
    if (error) throw new Error(error);
    body.append('file', file);
  }
  const result = await jsonRequest('/upload', { method: 'POST', body });
  if (!result.document_id || result.project_id !== projectId || result.status !== 'pending') {
    throw new Error('Indexing was not confirmed.');
  }
  return {
    id: result.document_id, name: result.filename || (typeof file === 'string' ? 'Web snapshot' : file.name), type: 'application/pdf',
    size: `${Math.ceil((result.byte_size ?? (typeof file === 'string' ? 0 : file.size)) / 1024)} KB`, uploadedAt: new Date().toLocaleDateString(),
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
